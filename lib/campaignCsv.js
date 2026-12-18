// Campaign-wise CSV export. Pulls prospects from /api/leads (already limited to what the signed-in
// user may see) in pages of 1000, builds the file in pieces and downloads it. No row cap.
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

/**
 * @param token        session access token
 * @param params       URLSearchParams with the filters (project_id, st, disp, assignee, ...)
 * @param callFields   campaign custom fields [{field_key}]
 * @param userById     { [profileId]: { full_name, user_id, email } } to show the handler's name
 * @param hiddenProjectIds Set of project ids whose phone numbers are hidden on screen (masked in the file too)
 * @param campaignName shown in each row and in the file name
 * @param onProgress   (done, total) => void
 * @param cancelRef    { current: boolean } set to true to stop
 * @returns { ok, count, total, error?, cancelled? }
 */
export async function exportCampaignCsv({ token, params, callFields = [], userById = {}, campaignName = "", hiddenProjectIds = null, onProgress, cancelRef }) {
  if (!guardDownload()) return { ok: false, error: "Downloading customer data is not enabled for your role." };

  const extra = [];
  const seen = new Set();
  for (const f of callFields || []) {
    const k = f?.field_key;
    if (k && !BASE_KEYS.has(k) && !seen.has(k)) { seen.add(k); extra.push(k); }
  }
  const headers = [
    "Campaign", "Name", "Phone", "Email", "Source", "Status", "Disposition", "Secondary Disposition",
    "Assigned To", "Assigned User ID", "Created At", "Follow Up At", "Last Called At",
    "Amount", "Remark", "Serial Number", ...extra,
  ];
  const parts = ["\uFEFF" + headers.map((h) => esc(h, true)).join(",") + "\r\n"]; // BOM so Excel reads UTF-8
  let count = 0;
  let total = 0;

  for (let page = 1; ; page += 1) {
    if (cancelRef?.current) return { ok: false, cancelled: true, count, total };
    const p = new URLSearchParams(params);
    p.set("paged", "1");
    p.set("export", "1");
    p.set("page_size", String(PAGE_SIZE));
    p.set("page", String(page));
    const res = await safeJsonFetch(`/api/leads?${p.toString()}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { ok: false, error: res.data?.error || `Request failed (${res.status}).`, count, total };
    const leads = Array.isArray(res.data?.leads) ? res.data.leads : [];
    total = Number(res.data?.total) || total;
    if (!leads.length) break;

    let chunk = "";
    for (const lead of leads) {
      const u = userById[lead.assigned_to];
      const cells = [
        [campaignName], [lead.name || lead.full_name || lead.customer_name || ""],
        [hiddenProjectIds && hiddenProjectIds.has(String(lead.project_id || lead.campaign_id)) ? "Hidden" : lead.phone || "", true], [lead.email || ""], [lead.source || ""], [lead.status || "new"],
        [lead.disposition || ""],
        [lead.secondary_disposition || lead.sub_disposition || customFields(lead).secondary_disposition || customFields(lead).sub_disposition || ""],
        [u ? u.full_name || u.email || "" : ""], [u?.user_id || ""],
        [dateText(lead.created_at)], [dateText(lead.follow_up_at)], [dateText(lead.last_called_at)],
        [fieldValue(lead, "amount")], [fieldValue(lead, "remark") || lead.notes || ""],
        [fieldValue(lead, "serial_number")],
        ...extra.map((k) => [fieldValue(lead, k)]),
      ];
      chunk += cells.map(([v, ph]) => esc(v, ph)).join(",") + "\r\n";
    }
    parts.push(chunk);
    count += leads.length;
    onProgress?.(count, total);
    if (leads.length < PAGE_SIZE || count >= EXPORT_MAX_ROWS) break;
  }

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
  return { ok: true, count, total, truncated: count >= EXPORT_MAX_ROWS && total > count };
}
