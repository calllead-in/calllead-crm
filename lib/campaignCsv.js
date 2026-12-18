// Prospect (lead) CSV: one row per customer, with call statistics. Used by "Download Leads + Calling CSV".
// Prospects come from /api/leads (already limited to what the signed-in user may see) in pages of 1000,
// together with per-customer call statistics calculated on the server from the call records.
import { safeJsonFetch } from "@/lib/crmHelpers";
import { guardDownload } from "@/lib/downloadGuard";

export const EXPORT_MAX_ROWS = 100000;
const PAGE_SIZE = 1000;

const BASE_KEYS = new Set([
  "name", "phone", "email", "source", "status", "disposition", "secondary_disposition",
  "sub_disposition", "follow_up_at", "last_called_at", "amount", "remark", "serial_number",
]);

function customFields(lead) {
  const a = lead?.custom_fields && typeof lead.custom_fields === "object" ? lead.custom_fields : {};
  const b = lead?.custom_data && typeof lead.custom_data === "object" ? lead.custom_data : {};
  return { ...b, ...a };
}

function fieldValue(lead, key) {
  if (lead && key in lead && lead[key] !== undefined && lead[key] !== null) return lead[key];
  const cf = customFields(lead);
  return key in cf && cf[key] !== undefined && cf[key] !== null ? cf[key] : "";
}

function esc(v, isPhone) {
  let raw = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Stop spreadsheet formula injection, but keep real phone numbers/amounts such as +91 98765 or -5 intact.
  if (!isPhone && /^[=+\-@]/.test(raw) && !/^[+-]?[\d\s().,-]+$/.test(raw)) raw = `'${raw}`;
  return `"${raw.replace(/"/g, '""')}"`;
}

// Local date-time (the viewer's own time zone), e.g. 2026-12-18 14:05:09
function dateText(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

export { esc as csvCell, dateText as localDateTime };

const mmss = (s) => (s || s === 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");
const daysBetween = (a, b) => Math.max(0, Math.floor((b - a) / 86400000));

const FIXED_HEADERS = [
  "Lead ID", "Campaign", "Customer Name", "Phone", "Email", "Lead Source",
  "Lead Stage (Status)", "Contact Status", "Disposition", "Secondary Disposition", "Last Call Disposition",
  "Agent Name", "Agent User ID", "Agent Role", "Reporting Manager",
  "Lead Created At", "Lead Age (days)", "First Call At", "Last Called At", "Days Since Last Call",
  "Follow Up At", "Follow Up Overdue",
  "Total Attempts", "Connected Calls", "Not Connected Calls",
  "Total Talk Time (sec)", "Total Talk Time (mm:ss)", "Avg Talk Time per Connected Call (sec)", "Last Call Talk Time (sec)",
  "Last Call Agent", "Last Call Agent User ID",
  "Last Call Remark", "Last Remark Date", "Lead Remark",
  "Amount", "Serial Number",
];
const PHONE_COL = FIXED_HEADERS.indexOf("Phone");

function makeBuilder({ callFields = [], userById = {}, campaignNames = {}, defaultCampaign = "", hiddenProjectIds = null }) {
  const extra = [];
  const seen = new Set();
  const labels = {};
  for (const f of callFields || []) {
    const k = f?.field_key;
    if (!k || BASE_KEYS.has(k) || seen.has(k)) continue;
    seen.add(k);
    extra.push(k);
    labels[k] = f.label || f.field_label || f.name || k;
  }
  const headers = [...FIXED_HEADERS, ...extra.map((k) => labels[k])];
  const now = Date.now();

  const line = (lead, st) => {
    const pid = String(lead.project_id || lead.campaign_id || "");
    const owner = userById[lead.assigned_to];
    const boss = owner?.reports_to ? userById[owner.reports_to] : null;
    const lastAgent = st?.last_agent_id ? userById[st.last_agent_id] : null;
    const created = lead.created_at ? new Date(lead.created_at).getTime() : null;
    const lastCalled = lead.last_called_at || st?.last_call_at || null;
    const lastCalledMs = lastCalled ? new Date(lastCalled).getTime() : null;
    const status = String(lead.status || "new");
    const fu = lead.follow_up_at ? new Date(lead.follow_up_at).getTime() : null;
    const open = !["closed", "converted"].includes(status.toLowerCase());
    const attempts = st ? st.attempts : null;
    const contact = st
      ? st.connected > 0 ? "Connected" : st.attempts > 0 ? "Called - not connected" : "Not called"
      : lastCalled ? "Called" : "Not called";
    const cells = [
      lead.id,
      campaignNames[pid] || defaultCampaign,
      lead.name || lead.full_name || lead.customer_name || "",
      hiddenProjectIds && hiddenProjectIds.has(pid) ? "Hidden" : lead.phone || "",
      lead.email || "",
      lead.source || "",
      status,
      contact,
      lead.disposition || "",
      lead.secondary_disposition || lead.sub_disposition || customFields(lead).secondary_disposition || customFields(lead).sub_disposition || "",
      st?.last_disposition || "",
      owner ? owner.full_name || owner.email || "" : "",
      owner?.user_id || "",
      owner?.role || "",
      boss ? boss.full_name || boss.email || "" : "",
      dateText(lead.created_at),
      created ? daysBetween(created, now) : "",
      dateText(st?.first_call_at),
      dateText(lastCalled),
      lastCalledMs ? daysBetween(lastCalledMs, now) : "",
      dateText(lead.follow_up_at),
      fu ? (open && fu < now ? "Yes" : "No") : "",
      attempts ?? "",
      st ? st.connected : "",
      st ? st.not_connected : "",
      st ? st.talk_total : "",
      st ? mmss(st.talk_total) : "",
      st ? st.talk_avg : "",
      st ? st.last_talk : "",
      lastAgent ? lastAgent.full_name || lastAgent.email || "" : "",
      lastAgent?.user_id || "",
      st?.last_notes || "",
      dateText(st?.last_notes_at),
      fieldValue(lead, "remark") || lead.notes || "",
      fieldValue(lead, "amount"),
      fieldValue(lead, "serial_number"),
      ...extra.map((k) => fieldValue(lead, k)),
    ];
    return cells.map((v, i) => esc(v, i === PHONE_COL)).join(",") + "\r\n";
  };
  return { headerLine: "\uFEFF" + headers.map((h) => esc(h, true)).join(",") + "\r\n", line };
}

function saveBlob(parts, campaignName) {
  const blob = new Blob(parts, { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = String(campaignName || "prospects").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "prospects";
  a.href = url;
  a.download = `${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Download prospects that are already in memory (no call statistics).
 */
export function downloadLeadRowsCsv({ rows, callFields, userById, campaignNames, defaultCampaign, hiddenProjectIds }) {
  if (!guardDownload()) return { ok: false };
  const b = makeBuilder({ callFields, userById, campaignNames, defaultCampaign, hiddenProjectIds });
  const parts = [b.headerLine];
  for (const lead of rows || []) parts.push(b.line(lead, null));
  saveBlob(parts, defaultCampaign);
  return { ok: true, count: (rows || []).length };
}

/**
 * Download every prospect matching the filters in `params`, page by page, with call statistics.
 * @returns { ok, count, total, error?, cancelled?, truncated? }
 */
export async function exportCampaignCsv({ token, params, callFields = [], userById = {}, campaignNames = {}, defaultCampaign = "", hiddenProjectIds = null, onProgress, cancelRef }) {
  if (!guardDownload()) return { ok: false, error: "Downloading customer data is not enabled for your role." };
  const b = makeBuilder({ callFields, userById, campaignNames, defaultCampaign, hiddenProjectIds });
  const parts = [b.headerLine];
  let count = 0;
  let total = 0;

  for (let page = 1; ; page += 1) {
    if (cancelRef?.current) return { ok: false, cancelled: true, count, total };
    const p = new URLSearchParams(params);
    p.set("paged", "1");
    p.set("export", "1");
    p.set("call_stats", "1");
    p.set("page_size", String(PAGE_SIZE));
    p.set("page", String(page));
    const res = await safeJsonFetch(`/api/leads?${p.toString()}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return { ok: false, error: res.data?.error || `Request failed (${res.status}).`, count, total };
    const leads = Array.isArray(res.data?.leads) ? res.data.leads : [];
    const stats = res.data?.call_stats || {};
    total = Number(res.data?.total) || total;
    if (!leads.length) break;

    let chunk = "";
    for (const lead of leads) chunk += b.line(lead, stats[lead.id] || (res.data?.call_stats ? { attempts: 0, connected: 0, not_connected: 0, talk_total: 0, talk_avg: 0, last_talk: 0 } : null));
    parts.push(chunk);
    count += leads.length;
    onProgress?.(count, total);
    if (leads.length < PAGE_SIZE || count >= EXPORT_MAX_ROWS) break;
  }

  saveBlob(parts, defaultCampaign);
  return { ok: true, count, total, truncated: count >= EXPORT_MAX_ROWS && total > count };
}
