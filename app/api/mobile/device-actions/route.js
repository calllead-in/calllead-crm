import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";

export const dynamic = "force-dynamic";

const json = (body, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NEXT_STATUS = new Set(["acknowledged", "completed", "failed"]);

// GET /api/mobile/device-actions
// The agent's Android app asks "did my laptop send me anything?". Returns this user's own pending,
// not-yet-expired actions (oldest first) and marks them delivered. The phone gets the real number
// because it needs it to dial; the laptop never does for campaigns that hide numbers.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const c = await getMobileCaller(req, supabase);
    if (c?.error || !c?.user) return json({ error: c?.error || "Unauthorized" }, c?.status || 401);
    const uid = String(c.user.id);
    const nowIso = new Date().toISOString();

    // Only the open app polls this, so the poll itself proves the app is open (at most one write per 45 s).
    await supabase.from("user_session_logs").update({ last_seen_at: nowIso })
      .eq("user_id", uid).eq("device_type", "mobile").eq("status", "active")
      .lt("last_seen_at", new Date(Date.now() - 45_000).toISOString());

    await supabase.from("device_actions").update({ status: "expired" })
      .eq("user_id", uid).eq("status", "pending").lte("expires_at", nowIso);

    const { data: rows, error } = await supabase
      .from("device_actions")
      .select("id,action_type,lead_id,project_id,phone,payload,created_at,expires_at")
      .eq("user_id", uid).eq("status", "pending").gt("expires_at", nowIso)
      .order("created_at", { ascending: true }).limit(10);
    if (error) return json({ error: safeMsg(error) }, 400);
    if (!rows?.length) return json({ ok: true, actions: [] });

    // Customer / campaign name for the card (same tenant as the user, looked up by the server).
    const leadIds = [...new Set(rows.map((r) => r.lead_id).filter((x) => UUID_RE.test(String(x || ""))))];
    const names = new Map();
    if (leadIds.length) {
      let q = supabase.from("leads").select("id,name,full_name,project_id").in("id", leadIds);
      if (c.profile?.tenant_id) q = q.eq("tenant_id", c.profile.tenant_id);
      const { data: leads } = await q;
      const pids = [...new Set((leads || []).map((l) => l.project_id).filter(Boolean))];
      const projects = new Map();
      if (pids.length) {
        const { data: ps } = await supabase.from("projects").select("id,name").in("id", pids);
        (ps || []).forEach((p) => projects.set(String(p.id), p.name));
      }
      (leads || []).forEach((l) =>
        names.set(String(l.id), { name: l.full_name || l.name || "", campaign: projects.get(String(l.project_id)) || "" })
      );
    }

    await supabase.from("device_actions").update({ status: "delivered", delivered_at: nowIso })
      .in("id", rows.map((r) => r.id)).eq("user_id", uid).eq("status", "pending");

    const actions = rows.map((r) => {
      const info = names.get(String(r.lead_id)) || {};
      return {
        id: r.id, action_type: r.action_type, lead_id: r.lead_id, project_id: r.project_id,
        phone: r.phone, payload: r.payload || {}, customer_name: info.name || "", campaign_name: info.campaign || "",
        created_at: r.created_at, expires_at: r.expires_at,
      };
    });
    return json({ ok: true, actions });
  } catch (err) {
    return json({ error: safeMsg(err, "Could not load actions.") }, 500);
  }
}

// POST /api/mobile/device-actions  { id, status: "acknowledged" | "completed" | "failed", error? }
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const c = await getMobileCaller(req, supabase);
    if (c?.error || !c?.user) return json({ error: c?.error || "Unauthorized" }, c?.status || 401);
    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "");
    const status = String(body.status || "");
    if (!UUID_RE.test(id) || !NEXT_STATUS.has(status)) return json({ error: "id and a valid status are required." }, 400);
    const { error } = await supabase.from("device_actions")
      .update({ status, acted_at: new Date().toISOString(), error: status === "failed" ? String(body.error || "").slice(0, 300) : null })
      .eq("id", id).eq("user_id", String(c.user.id));
    if (error) return json({ error: safeMsg(error) }, 400);
    return json({ ok: true });
  } catch (err) {
    return json({ error: safeMsg(err, "Could not update action.") }, 500);
  }
}
