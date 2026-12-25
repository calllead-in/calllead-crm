// Saves Android call-log rows into call_logs. CRM numbers only.
import { safeMsg } from "@/lib/apiError";
import { mapLimit } from "@/lib/batch";
import { resolveLeadScope, applyLeadScope } from "@/lib/leadScope";
import { last10, findLeadsByPhones, pickBestLead, leadPhones } from "@/lib/crmPhone";
import { normalizeCallDirection, normalizeCallStatus } from "@/lib/callClassification";

export const MISSED_DISPOSITION = "Incoming Call Missed";
export const MAX_BATCH = 200;
const OUTCOMES = new Set(["outgoing_connected", "outgoing_not_connected", "incoming_connected", "incoming_missed"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const str = (v, max) => String(v ?? "").trim().slice(0, max);

function parseCalledAt(v) {
  if (v == null || v === "") return new Date();
  const s = String(v).trim();
  let d = /^\d{9,13}$/.test(s) ? new Date(Number(s) < 1e12 ? Number(s) * 1000 : Number(s)) : new Date(s);
  if (isNaN(d.getTime()) || d.getTime() > Date.now() + 10 * 60e3) d = new Date();
  return d;
}

function normalizeCall(raw) {
  const androidId = str(raw?.android_call_id, 129);
  if (!androidId || androidId.length > 128) return { error: "invalid_android_call_id" };
  const phone = last10(raw?.phone);
  if (phone.length < 10) return { error: "non_crm_number" }; // short codes / private numbers
  const duration = Math.max(0, Math.min(86400, Math.round(Number(raw?.duration ?? raw?.duration_seconds) || 0)));
  const dirRaw = str(raw?.direction, 20).toLowerCase();
  let outcome = str(raw?.call_outcome, 40).toLowerCase();
  let direction = ["incoming", "inbound", "missed"].includes(dirRaw) ? "inbound" : "outbound";
  if (OUTCOMES.has(outcome)) direction = outcome.startsWith("incoming") ? "inbound" : "outbound";
  else if (direction === "inbound") outcome = dirRaw === "missed" || duration === 0 ? "incoming_missed" : "incoming_connected";
  else outcome = duration > 0 ? "outgoing_connected" : "outgoing_not_connected";

  const explicitDisposition = str(raw?.disposition, 200) || null;
  return {
    androidId, phone, duration, direction, outcome,
    callDirection: normalizeCallDirection({ call_direction: raw?.call_direction, call_outcome: outcome }),
    callStatus: normalizeCallStatus({ call_status: raw?.call_status, call_outcome: outcome, duration_seconds: duration }),
    calledAt: parseCalledAt(raw?.called_at),
    leadId: UUID_RE.test(str(raw?.lead_id, 40)) ? str(raw.lead_id, 40) : null,
    projectId: UUID_RE.test(str(raw?.project_id, 40)) ? str(raw.project_id, 40) : null,
    explicitDisposition,
    disposition: explicitDisposition || (outcome === "incoming_missed" ? MISSED_DISPOSITION : null),
    notes: str(raw?.notes, 2000) || null,
  };
}

const callStatus = (o) => (o === "incoming_missed" ? "missed" : o.endsWith("_not_connected") ? "not_connected" : "connected");

export async function syncAndroidCalls(supabase, { user, profile }, rawItems) {
  const tenantId = profile.tenant_id ? String(profile.tenant_id) : "";
  if (!tenantId) return { status: 403, error: "No company is linked to this account." };
  const agentId = String(user.id);
  const results = new Array(rawItems.length);

  // Parse + de-duplicate inside the batch (last copy wins).
  const byAndroid = new Map();
  rawItems.forEach((raw, i) => {
    const c = normalizeCall(raw);
    if (c.error) { results[i] = { android_call_id: str(raw?.android_call_id, 128) || null, status: "ignored", reason: c.error }; return; }
    if (byAndroid.has(c.androidId)) results[byAndroid.get(c.androidId).idx] = { android_call_id: c.androidId, status: "ignored", reason: "duplicate_in_batch" };
    byAndroid.set(c.androidId, { ...c, idx: i });
  });
  const items = [...byAndroid.values()];
  if (!items.length) return { status: 200, results };

  const scope = await resolveLeadScope(supabase, agentId, profile.role, tenantId);

  // 1) leads the app named explicitly (must be in this tenant AND visible to this agent)
  const leadsById = new Map();
  const ids = [...new Set(items.map((c) => c.leadId).filter(Boolean))];
  if (ids.length) {
    const { data } = await applyLeadScope(
      supabase.from("leads").select("*").eq("tenant_id", tenantId).in("id", ids), scope);
    for (const l of data || []) leadsById.set(String(l.id), l);
  }
  // 2) everything else: strict phone match inside the tenant
  const needPhone = [...new Set(items.filter((c) => !leadsById.has(c.leadId)).map((c) => c.phone))];
  const byPhone = new Map();
  if (needPhone.length) {
    const { data, error } = await findLeadsByPhones(supabase, tenantId, needPhone, scope);
    if (error) return { status: 400, error: safeMsg(error) };
    for (const l of data) for (const p of leadPhones(l)) {
      if (!byPhone.has(p)) byPhone.set(p, []);
      byPhone.get(p).push(l);
    }
  }

  const matched = [];
  for (const c of items) {
    const lead = leadsById.get(c.leadId) || pickBestLead(byPhone.get(c.phone), { projectId: c.projectId, agentId });
    if (!lead) { results[c.idx] = { android_call_id: c.androidId, status: "ignored", reason: "not_in_crm" }; continue; }
    matched.push({ ...c, lead });
  }
  if (!matched.length) return { status: 200, results };

  const { data: existingRows } = await supabase
    .from("call_logs").select("id,android_call_id,disposition,status")
    .eq("tenant_id", tenantId).eq("agent_id", agentId)
    .in("android_call_id", matched.map((m) => m.androidId));
  const existing = new Map((existingRows || []).map((r) => [r.android_call_id, r]));

  const inserts = [];
  const updates = [];
  for (const m of matched) {
    const ex = existing.get(m.androidId);
    const endedAt = new Date(m.calledAt.getTime() + m.duration * 1000).toISOString();
    if (ex) {
      const patch = {
        direction: m.direction, call_outcome: m.outcome,
        call_direction: m.callDirection, call_status: m.callStatus,
        // a status the agent's disposition already set wins; the phone only fills it in when there is none
        ...(ex.disposition && ex.disposition !== MISSED_DISPOSITION ? {} : { status: callStatus(m.outcome) }),
        duration_seconds: m.duration, ended_at: endedAt,
        ...(m.explicitDisposition || (!ex.disposition && m.disposition) ? { disposition: m.disposition } : {}),
        ...(m.notes ? { notes: m.notes } : {}),
      };
      updates.push({ m, ex, patch });
    } else {
      inserts.push({
        tenant_id: tenantId, agent_id: agentId, android_call_id: m.androidId,
        lead_id: m.lead.id, project_id: m.lead.project_id,
        campaign_id: m.lead.campaign_id || null,
        phone: m.phone, direction: m.direction, call_outcome: m.outcome,
        call_direction: m.callDirection, call_status: m.callStatus,
        status: callStatus(m.outcome), call_state: "ended", duration_seconds: m.duration,
        started_at: m.calledAt.toISOString(), ended_at: endedAt,
        disposition: m.disposition, notes: m.notes, source: "android_app", provider: "android",
      });
    }
  }
  await mapLimit(updates, 8, async ({ m, ex, patch }) => {
    const { error } = await supabase.from("call_logs").update(patch).eq("id", ex.id).eq("tenant_id", tenantId);
    results[m.idx] = error
      ? { android_call_id: m.androidId, status: "error", reason: safeMsg(error) }
      : { android_call_id: m.androidId, status: "updated", call_log_id: ex.id, lead_id: m.lead.id };
  });
  if (inserts.length) {
    const { data, error } = await supabase
      .from("call_logs")
      .upsert(inserts, { onConflict: "tenant_id,agent_id,android_call_id" })
      .select("id,android_call_id");
    const saved = new Map((data || []).map((r) => [r.android_call_id, r.id]));
    for (const row of inserts) {
      const m = byAndroid.get(row.android_call_id);
      results[m.idx] = error
        ? { android_call_id: row.android_call_id, status: "error", reason: safeMsg(error) }
        : { android_call_id: row.android_call_id, status: "saved", call_log_id: saved.get(row.android_call_id) || null, lead_id: row.lead_id };
    }
  }

  // Keep the lead's "last called" fresh (and apply an agent-typed disposition/notes), newest call wins.
  const latest = new Map();
  for (const m of matched) {
    if (results[m.idx]?.status === "error") continue;
    const cur = latest.get(m.lead.id);
    if (!cur || m.calledAt > cur.calledAt) latest.set(m.lead.id, m);
  }
  await mapLimit(latest.values(), 8, async (m) => {
    const prev = m.lead.last_called_at ? new Date(m.lead.last_called_at) : null;
    const patch = {
      ...(!prev || m.calledAt > prev ? { last_called_at: m.calledAt.toISOString() } : {}),
      ...(m.explicitDisposition ? { disposition: m.explicitDisposition } : {}),
      ...(m.explicitDisposition && m.notes ? { notes: m.notes } : {}),
    };
    if (Object.keys(patch).length) await supabase.from("leads").update(patch).eq("id", m.lead.id).eq("tenant_id", tenantId);
  });

  // Show new Android calls in the lead's Prospect History (custom_fields.call_history), tagged so the UI can badge them.
  try {
    const byLead = new Map();
    for (const m of matched) {
      if (!["saved", "updated"].includes(results[m.idx]?.status)) continue;
      if (!byLead.has(m.lead.id)) byLead.set(m.lead.id, { lead: m.lead, list: [] });
      byLead.get(m.lead.id).list.push(m);
    }
    await mapLimit(byLead.values(), 8, async ({ lead, list }) => {
      const cf = lead.custom_fields && typeof lead.custom_fields === "object" ? lead.custom_fields : {};
      const old = Array.isArray(cf.call_history) ? cf.call_history : [];
      const have = new Set(old.map((e) => e?.id));
      const built = list
        .map((m) => ({
          id: `android-${m.androidId}`,
          timestamp: m.calledAt.toISOString(),
          disposition: m.explicitDisposition || m.disposition || (m.outcome === "outgoing_not_connected" ? "Outgoing – Not connected" : m.direction === "inbound" ? "Incoming call" : "Outgoing call"),
          comment: m.notes || "",
          duration: `${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, "0")}`,
          source: "android_app", direction: m.direction, call_outcome: m.outcome,
          call_direction: m.callDirection, call_status: m.callStatus,
        }))
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
      const byId = new Map(built.map((e) => [e.id, e]));
      const fresh = built.filter((e) => !have.has(e.id));
      let changed = fresh.length > 0;
      // a later sync can bring the real duration / status of a call that was first stored with 0:00
      const merged = old.map((e) => {
        const n = e?.id ? byId.get(e.id) : null;
        if (n && have.has(e.id) && (e.duration !== n.duration || e.call_status !== n.call_status)) {
          changed = true;
          return { ...e, duration: n.duration, call_status: n.call_status, call_direction: n.call_direction };
        }
        return e;
      });
      if (!changed) return;
      await supabase.from("leads").update({ custom_fields: { ...cf, call_history: [...fresh, ...merged] } })
        .eq("id", lead.id).eq("tenant_id", tenantId);
    });
  } catch { /* history is a convenience; the call itself is already saved */ }

  // Close the laptop pop-up for inbound calls that are now finished.
  try {
    const inbound = matched.filter((m) => m.direction === "inbound");
    for (const [state, list] of [["missed", inbound.filter((m) => m.outcome === "incoming_missed")], ["ended", inbound.filter((m) => m.outcome !== "incoming_missed")]]) {
      if (!list.length) continue;
      await supabase.from("incoming_call_events")
        .update({ event_state: state, updated_at: new Date().toISOString() })
        .eq("tenant_id", tenantId).eq("user_id", agentId)
        .in("android_call_id", list.map((m) => m.androidId))
        .in("event_state", ["ringing", "answered"]);
    }
  } catch { /* pop-up cleanup is best effort */ }

  return { status: 200, results };
}

export function summarize(results) {
  const n = (s) => results.filter((r) => r?.status === s).length;
  return { saved: n("saved"), updated: n("updated"), ignored: n("ignored"), errors: n("error") };
}
