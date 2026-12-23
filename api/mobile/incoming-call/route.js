import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { resolveLeadScope } from "@/lib/leadScope";
import { last10, maskPhone, leadDisplayName, findLeadsByPhones, pickBestLead } from "@/lib/crmPhone";

export const dynamic = "force-dynamic";

const STATES = new Set(["ringing", "answered", "ended", "missed", "dismissed"]);
const EVENT_TTL_MS = 5 * 60e3;
const json = (body, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// POST /api/mobile/incoming-call  { android_call_id, phone, event_state?, direction?, device_id? }
// The phone reports a ringing / answered / ended call. Only CRM customers (same tenant, visible to
// this agent) create an event row; the agent's open CRM tab picks it up (Realtime) as a live pop-up.
// Unknown numbers: { matched:false } and nothing is stored.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const caller = await getMobileCaller(req, supabase);
    if (caller?.error || !caller?.profile) return json({ error: caller?.error || "Unauthorized" }, caller?.status || 401);
    const { user, profile } = caller;
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : "";
    if (!tenantId) return json({ error: "No company is linked to this account." }, 403);

    const body = await req.json().catch(() => ({}));
    const androidId = String(body.android_call_id || "").trim();
    if (!androidId || androidId.length > 128) return json({ error: "android_call_id is required." }, 400);
    const state = STATES.has(String(body.event_state || "").toLowerCase()) ? String(body.event_state).toLowerCase() : "ringing";
    const direction = ["outbound", "outgoing"].includes(String(body.direction || "").toLowerCase()) ? "outbound" : "inbound";
    const deviceId = String(body.device_id || caller.device_id || "").trim().slice(0, 100) || null;
    const nowIso = new Date().toISOString();

    // State change for an event we already created (answered / ended / missed): no new lookup needed.
    if (state !== "ringing") {
      const { data: upd } = await supabase
        .from("incoming_call_events")
        .update({ event_state: state, updated_at: nowIso })
        .eq("tenant_id", tenantId).eq("user_id", user.id).eq("android_call_id", androidId)
        .select("id");
      if (upd?.length) return json({ ok: true, matched: true, event_state: state });
    }

    const phone = last10(body.phone);
    if (phone.length < 10) return json({ ok: true, matched: false });

    const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);
    const { data: found, error } = await findLeadsByPhones(supabase, tenantId, [phone], scope, { limit: 20 });
    if (error) return json({ error: safeMsg(error) }, 400);
    const lead = pickBestLead(found, { projectId: body.project_id, agentId: user.id });
    if (!lead) return json({ ok: true, matched: false }); // not a CRM number: store nothing

    let project = null;
    if (lead.project_id) {
      const { data } = await supabase.from("projects").select("*").eq("tenant_id", tenantId).eq("id", lead.project_id).maybeSingle();
      project = data;
    }
    const hide = Boolean(project?.hide_phone_numbers);

    const { data: ev, error: evErr } = await supabase
      .from("incoming_call_events")
      .upsert(
        {
          tenant_id: tenantId, user_id: user.id, android_call_id: androidId,
          lead_id: String(lead.id), project_id: lead.project_id ? String(lead.project_id) : null,
          // the laptop can read this row, so hidden campaigns only ever get the masked number
          phone_normalized: hide ? maskPhone(phone) : phone,
          caller_name: leadDisplayName(lead) || null,
          campaign_name: project?.name || null,
          direction, event_state: state, device_id: deviceId,
          updated_at: nowIso, expires_at: new Date(Date.now() + EVENT_TTL_MS).toISOString(),
        },
        { onConflict: "user_id,android_call_id" }
      )
      .select("id")
      .single();
    if (evErr) return json({ error: safeMsg(evErr) }, 400);

    return json({
      ok: true, matched: true, event_id: ev.id, event_state: state,
      lead_id: lead.id, project_id: lead.project_id || null,
      name: leadDisplayName(lead), campaign_name: project?.name || null,
      phone_masked: hide, match_count: found.length,
    });
  } catch (err) {
    return json({ error: safeMsg(err, "Incoming call event failed.") }, 500);
  }
}
