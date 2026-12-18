// One place that decides how an approver / rejecter is shown in lists, CSV, receipts and PDFs:
// "Sachin (Billing)". The person's NAME is shown, never an internal ID.

const ROLE_LABELS = {
  super_admin: "Super Admin",
  platform_ops: "Platform Ops",
  tenant_admin: "Tenant Admin",
  admin: "Admin",
  manager: "Manager",
  supervisor: "Supervisor",
  team_leader: "Team Leader",
  team_lead: "Team Leader",
  billing: "Billing",
  billing_admin: "Billing",
  support: "Support",
  noc: "NOC",
  knock: "NOC",
  provisioning: "Provisioning",
};

export function roleLabel(role) {
  const key = String(role || "").trim().toLowerCase();
  if (!key) return "";
  return ROLE_LABELS[key] || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// Real name first; falls back to the e-mail name, never to the user/ID code.
export function personName(profile) {
  if (!profile) return "";
  const full = String(profile.full_name || profile.name || "").trim();
  if (full) return full;
  const joined = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
  if (joined) return joined;
  const email = String(profile.email || "").trim();
  return email ? email.split("@")[0] : "";
}

export function formatApprover({ name = "", role = "" } = {}) {
  const n = String(name || "").trim();
  const r = roleLabel(role);
  if (n && r) return `${n} (${r})`;
  return n || r || "";
}

export function approverFromProfile(profile) {
  return formatApprover({ name: personName(profile), role: profile?.role });
}

// Old records stored text like "Billing — Sachin (ID: 1a2b3c4d)". Show it the new way, without the ID.
export function cleanApproverDisplay(text) {
  let s = String(text || "").trim();
  if (!s) return "";
  s = s.replace(/\s*[(\[]\s*ID\s*:[^)\]]*[)\]]/gi, "").replace(/\s*[·|,-]?\s*ID\s*:\s*\S+/gi, "").trim();
  const m = s.match(/^(.+?)\s+[—–]\s+(.+)$/);
  if (m) return `${m[2].trim()} (${m[1].trim()})`;
  return s;
}
