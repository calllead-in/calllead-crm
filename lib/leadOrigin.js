// lead_origin = how the lead entered the CRM (csv | api | manual).
// source      = marketing source (website, facebook ...). Never mixed.
export const LEAD_ORIGINS = [
  { key: "csv", label: "CSV Upload" },
  { key: "api", label: "API" },
  { key: "manual", label: "Manual" },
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

/** Marketing source label (old rows that stored the origin in `source` show as Direct / Unknown). */
export function getLeadSourceLabel(lead) {
  const s = String(lead?.source || "").trim();
  if (!s || LEGACY_ORIGIN_SOURCES.has(s.toLowerCase())) return "Direct / Unknown";
  return s;
}
