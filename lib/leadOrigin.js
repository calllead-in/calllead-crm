// lead_origin = "Upload Type": how the lead entered the CRM (manual | api | csv | chat).
// Lead Source = marketing source (website, referral ...). Never mixed.
export const LEAD_ORIGINS = [
  { key: "manual", label: "Manual" },
  { key: "api", label: "API" },
  { key: "csv", label: "CSV" },
  { key: "chat", label: "Website Chat" },
];
const LEGACY_ORIGIN_SOURCES = new Set(["csv_import", "api_ingest", "manual"]);

export function getLeadOrigin(lead) {
  const o = String(lead?.lead_origin || "").trim().toLowerCase();
  if (o === "csv" || o === "api" || o === "manual" || o === "chat") return o;
  const s = String(lead?.source || "").trim().toLowerCase();
  if (s === "csv_import") return "csv";
  if (s === "api_ingest") return "api";
  return "manual";
}

export function getUploadTypeLabel(lead) {
  const origin = getLeadOrigin(lead);
  return LEAD_ORIGINS.find((o) => o.key === origin).label;
}

/** Lead Source: the campaign's "Lead Source" field wins, then the `source` column. "" when unknown. */
export function getLeadSource(lead) {
  const picked = String(lead?.custom_fields?.lead_source || "").trim();
  if (picked) return picked;
  const s = String(lead?.source || "").trim();
  // Old rows stored the upload type in `source`.
  return LEGACY_ORIGIN_SOURCES.has(s.toLowerCase()) ? "" : s;
}

export function getLeadSourceLabel(lead) {
  return getLeadSource(lead) || "Direct / Unknown";
}
