// Tenant Admins and Super Admins never make calls, so they can never own a lead.
const NON_CALLING_ADMINS = new Set(["tenant_admin", "admin", "super_admin"]);

export function canOwnLeads(role) {
  return !NON_CALLING_ADMINS.has(String(role || "").trim().toLowerCase());
}

export function adminAssigneeError(candidate) {
  return `"${candidate}" is a Tenant Admin. Leads cannot be assigned to a Tenant Admin; use a Supervisor, Team Leader or Agent user_id, or leave it blank.`;
}
