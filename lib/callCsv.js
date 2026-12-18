// Call-by-call CSV for one campaign: one row per call (a customer called 4 times = 4 rows).
// Only customers that were actually called appear. Data comes from /api/calls/export (role-scoped).
import { safeJsonFetch } from "@/lib/crmHelpers";
import { guardDownload } from "@/lib/downloadGuard";
import { csvCell, localDateTime } from "@/lib/campaignCsv";
import { mergeCalls, isConnectedCall } from "@/lib/callMerge";

const PAGE_SIZE = 1000;
const MAX_CALLS = 200000;
const LEAD_BASE_KEYS = new Set(["name", "phone", "email", "source", "status", "disposition", "secondary_disposition", "sub_disposition", "follow_up_at", "last_called_at", "amount", "remark", "serial_number"]);
const SKIP_CALL_KEYS = new Set(["disposition", "notes", "phone", "call_history"]);

function bucket(sec) {
  if (!sec) return "No talk time";
  if (sec < 30) return "0-30s";
  if (sec < 60) return "30-60s";
  if (sec < 180) return "1-3m";
  if (sec < 300) return "3-5m";
  if (sec < 600) return "5-10m";
  if (sec < 900) return "10-15m";
  return "15m+";
}
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const label = (k, labels) => labels[k] || k;
const flat = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

export async function exportCallCsv({ token, projectId, tenantId = "", from = "", to = "", agent = "", callFields = [], campaignName = "", onProgress, cancelRef }) {
  if (!guardDownload()) return { ok: false, error: "Downloading customer data is not enabled for your role." };

  const labels = {};
  const leadExtraKeys = [];
  for (const f of callFields || []) {
    const k = f?.field_key;
    if (!k) continue;
    labels[k] = f.label || f.field_label || f.name || k;
    if (!LEAD_BASE_KEYS.has(k) && !leadExtraKeys.includes(k)) leadExtraKeys.push(k);
  }

  const rows = [];
  const callKeys = [];
  const callKeySet = new Set();
  let group = [];
  let groupLead = null;
  let total = 0;
  let fetched = 0;
  const ctx = { leads: {}, people: {} };
  const leadSeen = new Set();

  const flush = () => {
    if (!group.length) return;
    leadSeen.add(groupLead);
    const merged = mergeCalls(group);
    const lead = ctx.leads[groupLead] || {};
    const owner = ctx.people[lead.assigned_to] || null;
    let prev = null;
    merged.forEach((c, i) => {
      const agentP = ctx.people[c.agent_id] || null;
      const started = c.started_at || c.created_at;
      const d = started ? new Date(started) : null;
      const talk = Math.max(0, Math.round(Number(c.talk_seconds) || 0));
      const connected = isConnectedCall(c);
      const extra = { ...(c.form_responses || {}), ...(c.custom_fields || {}), ...(c.call_custom_data || {}) };
      for (const k of Object.keys(extra)) {
        if (SKIP_CALL_KEYS.has(k) || callKeySet.has(k)) continue;
        callKeySet.add(k);
        callKeys.push(k);
      }
      const cf = lead.custom_fields || {};
      rows.push({
        totalSlot: merged.length,
        fixed: [
          campaignName,
          i + 1,
          null, // total attempts, filled below
          d ? localDateTime(started).slice(0, 10) : "",
          d ? localDateTime(started).slice(11) : "",
          d ? d.toLocaleDateString("en-IN", { weekday: "short" }) : "",
          d ? d.getHours() : "",
          c.ended_at ? localDateTime(c.ended_at) : "",
          c.direction === "inbound" || c.call_direction === "incoming" ? "Incoming" : c.call_direction === "missed" ? "Missed" : "Outgoing",
          c.source_label,
          connected ? "Yes" : "No",
          c.call_status || (connected ? "connected" : "not_connected"),
          c.call_outcome || "",
          talk,
          mmss(talk),
          bucket(talk),
          c.talk_source,
          prev && started ? Math.round(((new Date(started) - new Date(prev)) / 3600000) * 10) / 10 : "",
          agentP?.name || "",
          agentP?.user_id || "",
          agentP?.reports_to_name || "",
          c.disposition || c.disposition_name || "",
          c.follow_up_at ? localDateTime(c.follow_up_at) : "",
          c.notes || "",
          c.recording_url || "",
          c.external_call_id || c.android_call_id || c.id,
          lead.name || "",
          c.phone || lead.phone || "",
          lead.email || "",
          lead.source || "",
          lead.status || "",
          lead.disposition || "",
          owner?.name || "",
          owner?.user_id || "",
          lead.created_at ? localDateTime(lead.created_at) : "",
          flat(lead.amount),
          flat(lead.remark),
          flat(lead.serial_number),
        ],
        leadExtra: leadExtraKeys.map((k) => flat(k in lead && lead[k] != null ? lead[k] : cf[k])),
        callExtra: extra,
      });
      prev = started;
    });
    // fill "Total attempts" for this customer
    const n = merged.length;
    for (let i = rows.length - n; i < rows.length; i += 1) rows[i].fixed[2] = n;
    group = [];
  };

  for (let page = 1; ; page += 1) {
    if (cancelRef?.current) return { ok: false, cancelled: true, count: rows.length, total };
    const p = new URLSearchParams({ project_id: String(projectId), page: String(page), page_size: String(PAGE_SIZE) });
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (agent) p.set("agent", agent);
    if (tenantId) p.set("tenant_id", tenantId);
    const res = await safeJsonFetch(`/api/calls/export?${p.toString()}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return { ok: false, error: res.data?.error || `Request failed (${res.status}).`, count: rows.length, total };
    const calls = Array.isArray(res.data?.calls) ? res.data.calls : [];
    if (page === 1) total = Number(res.data?.total) || 0;
    Object.assign(ctx.leads, res.data?.leads || {});
    Object.assign(ctx.people, res.data?.people || {});
    if (!calls.length) break;
    for (const c of calls) {
      if (groupLead !== null && c.lead_id !== groupLead) flush();
      groupLead = c.lead_id;
      group.push(c);
    }
    fetched += calls.length;
    onProgress?.(fetched, total);
    if (calls.length < PAGE_SIZE || fetched >= MAX_CALLS) break;
  }
  flush();

  if (!rows.length) return { ok: false, error: "No calls found for this campaign (with these dates).", count: 0, total };

  const fixedHeaders = [
    "Campaign", "Call Attempt No", "Total Attempts (Customer)", "Call Date", "Call Time", "Call Day", "Call Hour",
    "Call Ended At", "Call Direction", "Call Source", "Connected", "Call Status", "Call Outcome",
    "Talk Time (sec)", "Talk Time (mm:ss)", "Talk Time Band", "Talk Time Source", "Hours Since Previous Attempt",
    "Agent Name", "Agent User ID", "Reporting Manager", "Disposition", "Follow Up At", "Call Notes", "Recording URL", "Call ID",
    "Customer Name", "Phone", "Email", "Lead Source", "Lead Status (Now)", "Latest Disposition (Now)",
    "Lead Owner (Now)", "Lead Owner User ID", "Lead Created At", "Amount", "Lead Remark", "Serial Number",
  ];
  const headers = [
    ...fixedHeaders,
    ...leadExtraKeys.map((k) => `Prospect - ${label(k, labels)}`),
    ...callKeys.map((k) => `Call - ${label(k, labels)}`),
  ];
  const phoneCol = fixedHeaders.indexOf("Phone");
  const parts = ["\uFEFF" + headers.map((h) => csvCell(h, true)).join(",") + "\r\n"];
  for (let i = 0; i < rows.length; i += 2000) {
    let chunk = "";
    for (const r of rows.slice(i, i + 2000)) {
      const cells = [
        ...r.fixed.map((v, idx) => csvCell(v, idx === phoneCol)),
        ...r.leadExtra.map((v) => csvCell(v)),
        ...callKeys.map((k) => csvCell(flat(r.callExtra[k]))),
      ];
      chunk += cells.join(",") + "\r\n";
    }
    parts.push(chunk);
  }

  const blob = new Blob(parts, { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safe = String(campaignName || "campaign").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "campaign";
  a.href = url;
  a.download = `${safe}-calls-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { ok: true, count: rows.length, customers: leadSeen.size, total, truncated: fetched >= MAX_CALLS };
}
