import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";

export const dynamic = "force-dynamic";

const MAX_DELETE = 20000;
const BUCKET = "payment-proofs";

// SUPER ADMIN ONLY. Count / export / delete old closed records.
//   type "payments"      -> transactions with status paid / rejected (pending & processing are NEVER touched)
//   type "activity_logs" -> admin_activity_logs
// body: { action: "count" | "delete" | "export", type, from, to (ISO), status, tenant_id, all_tenants, delete_files, free_coupons, confirm }
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Supabase server client not configured." }, { status: 500 });
    const caller = await getCallerProfile(req, supabase);
    if (caller?.error || !caller?.profile) {
      return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
    }
    if (String(caller.profile.role || "").trim().toLowerCase() !== "super_admin") {
      return NextResponse.json({ error: "Only the Super Admin can delete records." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "count");
    const type = String(body.type || "");
    if (!["payments", "activity_logs"].includes(type)) return NextResponse.json({ error: "Unknown record type." }, { status: 400 });
    if (!["count", "delete", "export"].includes(action)) return NextResponse.json({ error: "Unknown action." }, { status: 400 });

    const from = body.from && !Number.isNaN(Date.parse(body.from)) ? new Date(body.from).toISOString() : "";
    const to = body.to && !Number.isNaN(Date.parse(body.to)) ? new Date(body.to).toISOString() : "";
    if (!from && !to) return NextResponse.json({ error: "Choose a From and/or To date first." }, { status: 400 });
    const tenantId = String(body.tenant_id || "").trim();

    const table = type === "payments" ? "transactions" : "admin_activity_logs";
    const status = String(body.status || "closed");
    const apply = (q) => {
      q = from ? q.gte("created_at", from) : q;
      q = to ? q.lte("created_at", to) : q;
      if (tenantId) q = q.eq("tenant_id", tenantId);
      if (type === "payments") {
        q = status === "paid" ? q.eq("status", "paid") : status === "rejected" ? q.eq("status", "rejected") : q.in("status", ["paid", "rejected"]);
      }
      return q;
    };

    const { count, error: cErr } = await apply(supabase.from(table).select("id", { count: "exact", head: true }));
    if (cErr) return NextResponse.json({ error: safeMsg(cErr) }, { status: 400 });
    const total = count || 0;

    if (action === "count") return NextResponse.json({ ok: true, count: total });

    if (action === "export") {
      if (total > MAX_DELETE) return NextResponse.json({ error: `Too many records (${total}) to export at once. Narrow the dates.` }, { status: 400 });
      const rows = [];
      for (let off = 0; off < total; off += 1000) {
        const { data, error } = await apply(supabase.from(table).select("*")).order("created_at", { ascending: true }).range(off, off + 999);
        if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
        rows.push(...(data || []));
      }
      return NextResponse.json({ ok: true, rows });
    }

    // ---- delete ----
    if (!tenantId && body.all_tenants !== true) {
      return NextResponse.json({ error: "Choose a tenant, or All tenants, first." }, { status: 400 });
    }
    if (total === 0) return NextResponse.json({ ok: true, deleted: 0, files_deleted: 0 });
    if (total > MAX_DELETE) return NextResponse.json({ error: `Too many records (${total}). Delete in smaller date ranges (max ${MAX_DELETE} at a time).` }, { status: 400 });
    if (String(body.confirm || "").trim() !== `DELETE ${total}`) {
      return NextResponse.json({ error: `Type DELETE ${total} to confirm.` }, { status: 400 });
    }

    let deleted = 0;
    let filesDeleted = 0;
    for (let guard = 0; guard < Math.ceil(MAX_DELETE / 500) + 2; guard += 1) {
      const { data: batch, error: bErr } = await apply(
        supabase.from(table).select(type === "payments" ? "id, proof_path, tenant_id" : "id")
      ).order("created_at", { ascending: true }).limit(500);
      if (bErr) return NextResponse.json({ error: safeMsg(bErr), deleted, files_deleted: filesDeleted }, { status: 400 });
      if (!batch?.length) break;
      const ids = batch.map((r) => r.id);

      if (type === "payments" && body.delete_files !== false) {
        const paths = batch
          .filter((r) => r.proof_path && !String(r.proof_path).includes("..") && String(r.proof_path).startsWith(`${r.tenant_id}/`))
          .map((r) => r.proof_path);
        for (let i = 0; i < paths.length; i += 100) {
          const { data: rem } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
          filesDeleted += (rem || []).length;
        }
      }
      // Before deleting: the link to the payment is cleared once the row is gone.
      if (type === "payments" && body.free_coupons === true) {
        const { error: fErr } = await supabase.from("coupon_redemptions").update({ status: "cancelled" }).in("transaction_id", ids);
        if (fErr) return NextResponse.json({ error: safeMsg(fErr), deleted, files_deleted: filesDeleted }, { status: 400 });
      }
      // safety net: re-assert the status rule on the delete itself
      let del = supabase.from(table).delete().in("id", ids);
      if (type === "payments") del = del.in("status", ["paid", "rejected"]);
      const { error: dErr } = await del;
      if (dErr) return NextResponse.json({ error: safeMsg(dErr), deleted, files_deleted: filesDeleted }, { status: 400 });
      deleted += ids.length;
    }

    await recordAdminActivity({
      supabaseClient: supabase,
      tenantId: tenantId || null,
      actor: caller.profile,
      category: "billing",
      action: type === "payments" ? "payment_records_deleted" : "activity_logs_deleted",
      entityType: table,
      entityName: `${deleted} record(s) deleted`,
      details: { deleted, files_deleted: filesDeleted, from: from || null, to: to || null, status: type === "payments" ? status : null },
    });
    return NextResponse.json({ ok: true, deleted, files_deleted: filesDeleted });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Request failed.") }, { status: 500 });
  }
}
