export const GLOBAL_STAFF_ROLES = new Set([
  "billing",
  "billing_admin",
  "noc",
  "support",
  "knock",
  "provisioning",
]);

// Role defaults (industry-style separation of duties). Every key is a toggle in
// Platform Setup > Global Staff & Access Control; saved choices override these.
//   Billing      = money: payments, KYC, license history, seat blocks. No customer data.
//   Provisioning = tenant lifecycle + campaign setup. No money, no customer data download.
//   NOC          = monitoring: reports + campaign setup/troubleshooting. No money.
//   Support      = read-only help: reports + prospect browse.
const D = (billing, noc, support, provisioning) => ({
  billing,
  billing_admin: billing,
  noc,
  knock: noc,
  support,
  provisioning,
});

export const GRANULAR_PERMISSIONS = [
  { key: "approve_payments", label: "Payment Validation & Approval", description: "Verify payment proofs and approve license seats.", defaultFor: D(true, false, false, false) },
  { key: "approve_kyc", label: "KYC Review & Approval", description: "Review and approve/reject tenant KYC submissions.", defaultFor: D(true, false, false, false) },
  { key: "manage_licenses", label: "License History (All Tenants)", description: "View license periods, validity and seat history.", defaultFor: D(true, false, false, false) },
  { key: "add_seat_block", label: "Add Seat Block / Licenses", description: "Add or end seat blocks (licenses) for a tenant.", defaultFor: D(true, false, false, false) },
  { key: "manage_tenants", label: "View Tenant List", description: "See the Tenants & Licenses list.", defaultFor: D(true, false, false, true) },
  { key: "create_tenant", label: "Create Tenant", description: "Create a new tenant with its first admin.", defaultFor: D(false, false, false, true) },
  { key: "toggle_tenant", label: "Disable / Enable Tenant", description: "Suspend or re-activate a tenant.", defaultFor: D(false, false, false, true) },
  { key: "manage_campaigns", label: "Campaigns: Create / Edit / Delete (selected tenant)", description: "Pick a tenant and manage its campaigns and campaign settings.", defaultFor: D(false, true, false, true) },
  { key: "view_reports", label: "Reports Access (All Tenants)", description: "View call, disposition and performance reports.", defaultFor: D(true, true, true, false) },
  { key: "prospect_browse", label: "Prospect Browse (view only)", description: "Browse prospects/leads of a selected tenant.", defaultFor: D(false, true, true, false) },
  { key: "download_data", label: "Download Customer Data", description: "Export leads / customer data (CSV). Off for everyone by default.", defaultFor: D(false, false, false, false) },
];

/** Super Admin, or global staff allowed to manage campaigns across tenants. */
export function canWorkAcrossTenants(profile) {
  const role = String(profile?.role || "").trim().toLowerCase();
  if (role === "super_admin") return true;
  return ["provisioning", "noc", "knock"].includes(role) && hasPermission(profile, "manage_campaigns");
}

export function isGlobalStaffProfile(profile) {
  if (!profile?.role) return false;
  if (profile.role === "super_admin" || profile.role === "platform_ops")
    return true;
  if (GLOBAL_STAFF_ROLES.has(profile.role) && !profile.tenant_id) return true;
  return false;
}

export function resolveGranularPermissions(profile) {
  const role = profile?.role || "billing";
  const saved =
    profile?.permissions && typeof profile.permissions === "object"
      ? profile.permissions
      : {};
  const savedCaps =
    saved.capabilities && typeof saved.capabilities === "object"
      ? saved.capabilities
      : saved;

  const resolved = {};
  for (const perm of GRANULAR_PERMISSIONS) {
    if (typeof savedCaps[perm.key] === "boolean") {
      resolved[perm.key] = savedCaps[perm.key];
    } else if (profile?.role === "super_admin") {
      resolved[perm.key] = true;
    } else {
      resolved[perm.key] = Boolean(perm.defaultFor?.[role]);
    }
  }
  return resolved;
}

export function hasPermission(profile, permissionKey) {
  if (!profile?.role) return false;
  if (profile.role === "super_admin") return true;
  const perms = resolveGranularPermissions(profile);
  return Boolean(perms[permissionKey]);
}
