import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";
import { restoreFromBin } from "@/lib/leadRecycleBin";

export const dynamic = "force-dynamic";

const ADMIN_ROLES = new Set(["tenant_admin", "admin", "super_admin"]);
const MAX_RESTORE = 200;

async function authorize(req) {
  const supabase = getServiceSupabase();
  if (!supabase) return { error: NextResponse.json({ error: "Supabase server client not configured." }, { status: 500 }) };
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  const role = String(caller.profile.role || "").trim().toLowerCase();
  if (!ADMIN_ROLES.has(role)) {
    return { error: NextResponse.json({ error: "Only an admin can use the Recycle Bin." }, { status: 403 }) };
  }
  return { supabase, profile: caller.profile, isSuper: role === "super_admin" };
}

// List deleted prospects (not yet restored), newest first.
export async function GET(req) {
  try {
    const a = await authorize(req);
    if (a.error) return a.error;
    const sp = new URL(req.url).searchParams;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const size = Math.min(100, Math.max(1, Number(sp.get("pageSize")) || 25));
    const q = String(sp.get("q") || "").replace(/[,()*%\\"']/g, " ").trim().slice(0, 60);

    let query = a.supabase
      .from("deleted_leads")
      .select("id, lead_id, project_id, lead_name, phone, deleted_by_name, deleted_at", { count: "exact" })
      .is("restored_at", null)
      .order("deleted_at", { ascending: false })
      .range((page - 1) * size, page * size - 1);
    const tenant = a.isSuper ? sp.get("tenant_id") : a.profile.tenant_id;
    if (tenant) query = query.eq("tenant_id", tenant);
    if (q) query = query.or(`lead_name.ilike.%${q}%,phone.ilike.%${q}%`);

    const { data, count, error } = await query;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
    return NextResponse.json({ ok: true, items: data || [], total: count || 0, page, pageSize: size });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load the Recycle Bin.") }, { status: 500 });
  }
}

// Restore selected bin entries: body { ids: [bin entry ids] }
export async function POST(req) {
  try {
    const a = await authorize(req);
    if (a.error) return a.error;
    const body = await req.json().catch(() => ({}));
    const ids = [...new Set((Array.isArray(body?.ids) ? body.ids : []).map((x) => String(x || "").trim()).filter(Boolean))];
    if (!ids.length) return NextResponse.json({ error: "Select at least one prospect." }, { status: 400 });
    if (ids.length > MAX_RESTORE) {
      return NextResponse.json({ error: `Restore at most ${MAX_RESTORE} at a time.` }, { status: 400 });
    }

    let query = a.supabase.from("deleted_leads").select("*").in("id", ids).is("restored_at", null);
    if (!a.isSuper) query = query.eq("tenant_id", a.profile.tenant_id);
    const { data: entries, error } = await query;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
    if (!entries?.length) return NextResponse.json({ error: "Nothing to restore (already restored?)." }, { status: 404 });

    const result = await restoreFromBin(a.supabase, entries);
    try {
      await recordAdminActivity({
        supabaseClient: a.supabase,
        tenantId: entries[0].tenant_id || a.profile.tenant_id || null,
        actor: a.profile,
        category: "leads",
        action: "leads_restored",
        entityType: "lead",
        entityId: entries[0].lead_id,
        entityName: `${result.restored} lead(s)`,
        details: { restored_count: result.restored, skipped: result.skipped.length },
      });
    } catch {}
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to restore.") }, { status: 500 });
  }
}

// Permanently remove entries from the Recycle Bin (admin only; this cannot be undone).
// body: { ids: [bin entry ids] } or { all: true } to empty the bin.
export async function DELETE(req) {
  try {
    const a = await authorize(req);
    if (a.error) return a.error;
    const body = await req.json().catch(() => ({}));
    const sp = new URL(req.url).searchParams;
    const tenant = a.isSuper ? body?.tenant_id || sp.get("tenant_id") || null : a.profile.tenant_id;
    if (!a.isSuper && !tenant) return NextResponse.json({ error: "Tenant not found." }, { status: 400 });

    let query = a.supabase.from("deleted_leads").delete({ count: "exact" }).is("restored_at", null);
    if (tenant) query = query.eq("tenant_id", tenant);
    if (body?.all === true) {
      if (a.isSuper && !tenant) return NextResponse.json({ error: "Select a tenant first." }, { status: 400 });
    } else {
      const ids = [...new Set((Array.isArray(body?.ids) ? body.ids : []).map((x) => String(x || "").trim()).filter(Boolean))];
      if (!ids.length) return NextResponse.json({ error: "Select at least one prospect." }, { status: 400 });
      if (ids.length > 500) return NextResponse.json({ error: "Delete at most 500 at a time." }, { status: 400 });
      query = query.in("id", ids);
    }
    const { count, error } = await query;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
    try {
      await recordAdminActivity({
        supabaseClient: a.supabase,
        tenantId: tenant || a.profile.tenant_id || null,
        actor: a.profile,
        category: "leads",
        action: "leads_purged",
        entityType: "lead",
        entityName: `${count || 0} lead(s) permanently deleted`,
        details: { purged_count: count || 0, emptied_bin: body?.all === true },
      });
    } catch {}
    return NextResponse.json({ ok: true, purged: count || 0 });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to delete.") }, { status: 500 });
  }
}
