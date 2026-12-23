import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { resolveLeadScope, applyLeadScope, teamUserIds } from "@/lib/leadScope";
import { syncAndroidCalls, summarize, MAX_BATCH } from "@/lib/androidCallSync";

export const dynamic = "force-dynamic"; 

const OWN_ONLY_ROLES = new Set(["agent", "telecaller", "caller"]);
const MANAGER_ROLES = new Set(["supervisor", "sv", "team_leader", "team_lead", "tl"]);
const GLOBAL_ROLES = new Set(["super_admin", "billing", "support", "noc", "provisioning", "platform_ops"]);
const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);
const role = (p) => String(p?.role || "").trim().toLowerCase();

async function authed(req, supabase) {
  const c = await getMobileCaller(req, supabase);
  if (c?.error || !c?.profile) {
    return { res: NextResponse.json({ error: c?.error || "Unauthorized" }, { status: c?.status || 401 }) };
  }
  return { user: c.user, profile: c.profile };
}

// ---------------------------------------------------------------------------------------------
// Link synced device calls to the CRM call_logs row (or lead) they belong to.
// The agent usually saves the disposition AFTER the call, so linking happens lazily.
//  1) same agent + same phone + a call_log saved from just before the call to 48 h after it
//  2) otherwise, after 15 min, if exactly one lead in the company has that phone number
// ---------------------------------------------------------------------------------------------
async function linkRecent(supabase, tenantId, { agentId, limit = 50 } = {}) {
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  let q = supabase
    .from("device_calls")
    .select("id,tenant_id,agent_id,lead_id,phone,started_at,duration_seconds")
    .is("call_log_id", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (agentId) q = q.eq("agent_id", agentId);
  if (tenantId) q = q.eq("tenant_id", String(tenantId));
  const { data: rows } = await q;

  for (const d of rows || []) {
    const start = new Date(d.started_at || Date.now()).getTime();
    const { data: cands } = await supabase
      .from("call_logs")
      .select("id,lead_id,project_id,phone,created_at")
      .eq("agent_id", d.agent_id)
      .gte("created_at", new Date(start - 2 * 60e3).toISOString())
      .lte("created_at", new Date(start + (d.duration_seconds || 0) * 1000 + 48 * 3600e3).toISOString())
      .order("created_at", { ascending: true })
      .limit(30);
    const matches = (cands || []).filter((c) => last10(c.phone) === last10(d.phone));
    let linked = false;
    if (matches.length) {
      const { data: taken } = await supabase
        .from("device_calls").select("call_log_id").in("call_log_id", matches.map((m) => String(m.id)));
      const used = new Set((taken || []).map((t) => t.call_log_id));
      const pick = matches.find((m) => !used.has(String(m.id)));
      if (pick) {
        await supabase
          .from("device_calls")
          .update({
            call_log_id: String(pick.id),
            // keep a lead the agent already picked in the app if the call log has none
            lead_id: pick.lead_id ? String(pick.lead_id) : d.lead_id || null,
            ...(pick.project_id ? { project_id: String(pick.project_id) } : {}),
          })
          .eq("id", d.id);
        linked = true;
      }
    }
    if (linked || d.lead_id || !d.tenant_id || Date.now() - start < 15 * 60e3 || last10(d.phone).length < 10) continue;
    const { data: leads, error } = await supabase
      .from("leads")
      .select("id,project_id")
      .eq("tenant_id", String(d.tenant_id))
      .eq("phone_normalized", last10(d.phone))
      .limit(2);
    if (!error && leads?.length === 1) {
      await supabase
        .from("device_calls")
        .update({ lead_id: String(leads[0].id), project_id: leads[0].project_id ? String(leads[0].project_id) : null })
        .eq("id", d.id);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// App -> server: save one call from the phone's call log.
// "confirm" and "status" were recording actions. Installed app versions may still send them,
// so they are acknowledged and ignored.
// ---------------------------------------------------------------------------------------------
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Server not configured." }, { status: 500 });
    const a = await authed(req, supabase);
    if (a.res) return a.res;
    const { user, profile } = a;
    const body = await req.json().catch(() => ({}));
    if (body.action === "confirm" || body.action === "status") {
      return NextResponse.json({ ok: true });
    }

    // ---- NEW: CRM-strict sync. Single call (android_call_id) or batch (calls: [...]) ----
    // Non-CRM numbers are ignored (never stored). incoming_missed is auto-saved with
    // disposition "Incoming Call Missed". Duplicates are prevented by (tenant_id, agent_id, android_call_id).
    const batch = Array.isArray(body.calls) ? body.calls : body.android_call_id ? [body] : null;
    if (batch) {
      if (!batch.length) return NextResponse.json({ ok: true, results: [], saved: 0, updated: 0, ignored: 0, errors: 0 });
      if (batch.length > MAX_BATCH) {
        return NextResponse.json({ error: `Send at most ${MAX_BATCH} calls per request.` }, { status: 413 });
      }
      const out = await syncAndroidCalls(supabase, { user, profile }, batch);
      if (out.error) return NextResponse.json({ error: out.error }, { status: out.status || 400 });
      const one = !Array.isArray(body.calls) ? out.results[0] : null;
      return NextResponse.json({ ok: true, ...summarize(out.results), results: out.results, ...(one ? { result: one } : {}) });
    }

    // ---- legacy register (older installed app versions) ----
    const deviceCallId = String(body.device_call_id || "").trim();
    const digits = String(body.phone || "").replace(/\D/g, "");
    if (!deviceCallId || deviceCallId.length > 128 || digits.length < 5) {
      return NextResponse.json({ error: "device_call_id and a valid phone are required." }, { status: 400 });
    }
    const direction = ["outgoing", "incoming", "missed"].includes(body.direction) ? body.direction : "outgoing";
    const startedAt = new Date(Number(body.started_at_ms) || Date.now()).toISOString();
    const duration = Math.max(0, Math.min(86400, Number(body.duration_seconds) || 0));
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : null;

    // Optional: the agent picked the exact lead (incoming-call picker). It must be a lead they may see.
    let leadId = null;
    let projectId = null;
    if (body.lead_id) {
      const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);
      let lq = supabase.from("leads").select("id,project_id").eq("id", String(body.lead_id));
      if (tenantId) lq = lq.eq("tenant_id", tenantId);
      const { data: lead } = await applyLeadScope(lq, scope).maybeSingle();
      if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
      leadId = String(lead.id);
      projectId = lead.project_id ? String(lead.project_id) : null;
    }

    const { data: existing } = await supabase
      .from("device_calls").select("id")
      .eq("agent_id", user.id).eq("device_call_id", deviceCallId).maybeSingle();

    let rowId = existing?.id;
    if (!rowId) {
      const { data: created, error } = await supabase
        .from("device_calls")
        .insert({
          tenant_id: tenantId, agent_id: user.id, device_call_id: deviceCallId,
          phone: digits, direction, started_at: startedAt, duration_seconds: duration,
          device_info: body.device_info && typeof body.device_info === "object" ? body.device_info : {},
          ...(leadId ? { lead_id: leadId, project_id: projectId } : {}),
        })
        .select("id").single();
      if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
      rowId = created.id;
    } else if (leadId) {
      await supabase.from("device_calls").update({ lead_id: leadId, project_id: projectId }).eq("id", rowId);
    }

    // Link this agent's recent calls to their CRM call log / lead. A failure here must not fail the sync.
    try {
      await linkRecent(supabase, tenantId, { agentId: user.id, limit: 10 });
    } catch { /* retried on the next sync */ }

    // upload: null tells installed app versions there is no file to send.
    return NextResponse.json({ ok: true, id: rowId, upload: null });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Sync failed.") }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------------------------
// CRM web -> server: list synced calls. Filters: lead_id, call_log_id
// ---------------------------------------------------------------------------------------------
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Server not configured." }, { status: 500 });
    const a = await authed(req, supabase);
    if (a.res) return a.res;
    const { user, profile } = a;

    const sp = new URL(req.url).searchParams;
    const r = role(profile);
    const requestedTenant = sp.get("tenant_id") || "";
    const tenantId = GLOBAL_ROLES.has(r) ? requestedTenant || profile.tenant_id : profile.tenant_id;
    const ownOnly = OWN_ONLY_ROLES.has(r);
    // Agents see only their own calls; supervisors / team leaders only their reporting team
    // (themselves + everyone below them); admins see the whole company.
    let agentIds = null;
    if (ownOnly) agentIds = [user.id];
    else if (MANAGER_ROLES.has(r)) agentIds = [user.id, ...(await teamUserIds(supabase, user.id, tenantId))];

    await linkRecent(supabase, tenantId);

    let q = supabase.from("device_calls").select("*").order("started_at", { ascending: false }).limit(200);
    if (tenantId) q = q.eq("tenant_id", String(tenantId));
    if (agentIds) q = q.in("agent_id", agentIds);
    if (sp.get("lead_id")) q = q.eq("lead_id", String(sp.get("lead_id")));
    if (sp.get("call_log_id")) q = q.eq("call_log_id", String(sp.get("call_log_id")));
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });

    // Keep device details and any leftover recording_* columns out of the response.
    const calls = (data || []).map((d) =>
      Object.fromEntries(
        Object.entries(d).filter(([k]) => k !== "device_info" && !k.startsWith("recording_"))
      )
    );
    return NextResponse.json({ ok: true, calls });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load calls.") }, { status: 500 });
  }
}
