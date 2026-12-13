export const GLOBAL_STAFF_ROLES = new Set([
  "billing",
  "billing_admin",
  "noc",
  "support",
  "knock",
  "provisioning",
]);

// ---------------------------------------------------------------------------
// Capability matrix for global staff (Platform Setup > Global Staff & Access Control).
// Role defaults follow normal separation of duties; Super Admin can tick/untick
// every item per user. Saved choices always win over these defaults.
//   Billing      = money only: payments, KYC, license history, seat blocks, reports.
//   Provisioning = tenant lifecycle + campaign configuration. No money, no customer data.
//   NOC          = monitoring/troubleshooting: view-only on campaigns, reports, activity.
//   Support      = read-only help desk: reports, campaigns, prospects (view).
// ---------------------------------------------------------------------------
const D = (billing, noc, support, provisioning) => ({
  billing,
  billing_admin: billing,
  noc,
  knock: noc,
  support,
  provisioning,
});

export const GRANULAR_PERMISSIONS = [
  // Tenants & licensing
  { group: "Tenants & Licensing", key: "manage_tenants", label: "View tenant list", description: "See the Tenants & Licenses list.", defaultFor: D(true, false, false, true) },
  { group: "Tenants & Licensing", key: "create_tenant", label: "Create tenant", description: "Create a new tenant with its first admin.", defaultFor: D(false, false, false, true) },
  { group: "Tenants & Licensing", key: "toggle_tenant", label: "Disable / enable tenant", description: "Suspend or re-activate a tenant.", defaultFor: D(false, false, false, true) },
  { group: "Tenants & Licensing", key: "add_seat_block", label: "Add / end seat block", description: "Add or end licenses (seat blocks) for a tenant.", defaultFor: D(true, false, false, false) },
  { group: "Tenants & Licensing", key: "manage_licenses", label: "View license history", description: "License periods, validity and seat history.", defaultFor: D(true, false, false, false) },
  // Finance & compliance
  { group: "Finance & Compliance", key: "approve_payments", label: "Payment validation & approval", description: "Verify payment proofs and approve license seats.", defaultFor: D(true, false, false, false) },
  { group: "Finance & Compliance", key: "approve_kyc", label: "KYC review & approval", description: "Review and approve/reject tenant KYC.", defaultFor: D(true, false, false, false) },
  // Monitoring
  { group: "Monitoring", key: "view_reports", label: "Reports (all tenants)", description: "Call, disposition and performance reports.", defaultFor: D(true, true, true, false) },
  { group: "Monitoring", key: "view_activity_tracker", label: "Activity tracker", description: "Tenant admin activity, logins and forced logouts.", defaultFor: D(false, true, true, false) },
  // Campaigns
  { group: "Campaigns (selected tenant)", key: "campaigns_view", label: "View campaigns", description: "See campaigns and their settings.", defaultFor: D(false, true, true, true) },
  { group: "Campaigns (selected tenant)", key: "campaigns_create", label: "Create campaign", description: "", defaultFor: D(false, false, false, true) },
  { group: "Campaigns (selected tenant)", key: "campaigns_edit", label: "Edit / archive campaign", description: "Rename, archive, manage members.", defaultFor: D(false, false, false, true) },
  { group: "Campaigns (selected tenant)", key: "campaigns_delete", label: "Delete campaign", description: "", defaultFor: D(false, false, false, true) },
  // Campaign settings
  { group: "Campaign Settings", key: "campaign_settings_view", label: "View settings", description: "Lead status, dispositions, fields, forms, templates.", defaultFor: D(false, true, true, true) },
  { group: "Campaign Settings", key: "campaign_settings_edit", label: "Edit settings", description: "Add / edit / delete lead status, dispositions, fields, forms, templates.", defaultFor: D(false, false, false, true) },
  // Prospects
  { group: "Prospects (selected tenant)", key: "prospects_view", label: "Browse prospects", description: "View-only access to leads.", defaultFor: D(false, true, true, false) },
  { group: "Prospects (selected tenant)", key: "prospects_add", label: "Add / upload prospects", description: "", defaultFor: D(false, false, false, false) },
  { group: "Prospects (selected tenant)", key: "prospects_edit", label: "Edit / transfer prospects", description: "", defaultFor: D(false, false, false, false) },
  { group: "Prospects (selected tenant)", key: "prospects_delete", label: "Delete prospects", description: "", defaultFor: D(false, false, false, false) },
  // Data
  { group: "Customer Data", key: "download_data", label: "Download customer data (CSV)", description: "Export leads / call data. Off for everyone by default.", defaultFor: D(false, false, false, false) },
];

// Items that need "view" to make sense (ticking edit auto-grants view).
const VIEW_IMPLIED_BY = {
  campaigns_view: ["campaigns_create", "campaigns_edit", "campaigns_delete"],
  campaign_settings_view: ["campaign_settings_edit"],
  prospects_view: ["prospects_add", "prospects_edit", "prospects_delete"],
};

/** Super Admin, or global staff allowed to work inside any tenant's campaigns. */
export function canWorkAcrossTenants(profile) {
  const role = String(profile?.role || "").trim().toLowerCase();
  if (role === "super_admin") return true;
  return (
    ["provisioning", "noc", "knock", "support"].includes(role) &&
    (hasPermission(profile, "campaigns_view") ||
      hasPermission(profile, "campaign_settings_view") ||
      hasPermission(profile, "prospects_view"))
  );
}

/** Server helper: global staff without `perm` get a message; others pass (null). */
export function globalStaffDenied(profile, perm) {
  const role = String(profile?.role || "").trim().toLowerCase();
  if (!GLOBAL_STAFF_ROLES.has(role)) return null;
  return hasPermission(profile, perm)
    ? null
    : `Your access does not include this action (${perm}). Ask the Super Admin to enable it.`;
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

  // Older saved keys -> new keys
  const caps = { ...savedCaps };
  if (typeof caps.manage_campaigns === "boolean") {
    for (const k of ["campaigns_view", "campaigns_create", "campaigns_edit", "campaigns_delete", "campaign_settings_view", "campaign_settings_edit"]) {
      if (typeof caps[k] !== "boolean") caps[k] = caps.manage_campaigns;
    }
  }
  if (typeof caps.prospect_browse === "boolean" && typeof caps.prospects_view !== "boolean") {
    caps.prospects_view = caps.prospect_browse;
  }

  const resolved = {};
  for (const perm of GRANULAR_PERMISSIONS) {
    if (typeof caps[perm.key] === "boolean") {
      resolved[perm.key] = caps[perm.key];
    } else {
      resolved[perm.key] = Boolean(perm.defaultFor?.[role]);
    }
  }
  for (const [viewKey, others] of Object.entries(VIEW_IMPLIED_BY)) {
    if (others.some((k) => resolved[k])) resolved[viewKey] = true;
  }
  return resolved;
}

export function hasPermission(profile, permissionKey) {
  if (!profile?.role) return false;
  if (profile.role === "super_admin") return true;
  const perms = resolveGranularPermissions(profile);
  return Boolean(perms[permissionKey]);
}
