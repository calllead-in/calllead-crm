import { GLOBAL_STAFF_ROLES, hasPermission } from "./accessControl";
const FREE_CONSUMER_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "yahoo.co.in",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "yandex.com",
  "rediffmail.com",
]);

export const HIERARCHY_ADMIN_ROLES = new Set(["super_admin", "tenant_admin", "admin"]);

const ALLOWED_MANAGER_ROLES_BY_ROLE = {
  agent: new Set(["tenant_admin", "admin", "supervisor", "team_leader", "team_lead"]),
  team_leader: new Set(["tenant_admin", "admin", "supervisor"]),
  team_lead: new Set(["tenant_admin", "admin", "supervisor"]),
  supervisor: new Set(["tenant_admin", "admin", "supervisor"]),
};

export function normalizeRoleName(role) {
  return String(role || "").trim().toLowerCase();
}

export function isTenantAdminRole(role) {
  return normalizeRoleName(role) === "tenant_admin";
}

export function canRoleMakeCalls(role) {
  const normalized = normalizeRoleName(role);
  if (!normalized) return false;
  // Tenant Admin and Super Admin only configure / troubleshoot - no calling.
  return normalized !== "tenant_admin" && normalized !== "super_admin" && normalized !== "superadmin";
}

export function canRoleTransferLeads(role) {
  const normalized = normalizeRoleName(role);
  if (!normalized) return false;
  return normalized !== "tenant_admin";
}

export function canRoleBeAllocatedLeads(role) {
  const normalized = normalizeRoleName(role);
  if (!normalized) return false;
  return normalized !== "tenant_admin";
}

export function canRoleSeeFollowUpAlerts(role) {
  const normalized = normalizeRoleName(role);
  if (!normalized) return false;
  return normalized !== "tenant_admin";
}

// Free/personal providers (Gmail etc.) are now ALLOWED. Only throwaway inboxes
// are blocked, so the 15-day trial cannot be farmed with disposable addresses.
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "throwawaymail.com",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "maildrop.cc",
  "dispostable.com",
  "fakeinbox.com",
  "mohmal.com",
]);

const EMAIL_FORMAT_REGEX = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export function isOfficialEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  const parts = clean.split("@");
  if (
    clean.length > 254 ||
    parts.length !== 2 ||
    !parts[0] ||
    parts[0].length > 64 ||
    !EMAIL_FORMAT_REGEX.test(clean)
  ) {
    return { valid: false, reason: "Please enter a valid email address." };
  }
  const domain = parts[1];
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      reason: "Temporary / disposable email addresses are not allowed. Please use a permanent email address.",
    };
  }
  // Gmail ignores "+tag", so a+1@gmail.com and a+2@gmail.com are one inbox.
  if ((domain === "gmail.com" || domain === "googlemail.com") && parts[0].includes("+")) {
    return {
      valid: false,
      reason: "Gmail addresses with a '+' tag are not allowed. Please use your plain Gmail address.",
    };
  }
  return { valid: true, domain };
}

export function normalizeTelephonyType(raw) {
  const val = String(raw || "mobile").trim().toLowerCase();
  return val === "simple2call" ? "simple2call" : "mobile";
}

export function normalizePhoneNumber(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits;
}

export function validateTelephonyAndPhone(telephonyType, rawPhone) {
  const mode = normalizeTelephonyType(telephonyType);
  const digits = normalizePhoneNumber(rawPhone);

  if (mode === "simple2call") {
    if (!digits || digits.length < 10) {
      return {
        valid: false,
        telephony_type: mode,
        phone_number: null,
        error: "Phone number (at least 10 digits) is mandatory when CallLead calling is selected.",
      };
    }
    return { valid: true, telephony_type: mode, phone_number: digits };
  }

  if (!digits) {
    return { valid: true, telephony_type: mode, phone_number: null };
  }
  if (digits.length < 10 || digits.length > 15) {
    return {
      valid: false,
      telephony_type: mode,
      phone_number: null,
      error: "Please enter a valid phone number (10 to 15 digits) or leave it blank for Mobile mode.",
    };
  }
  return { valid: true, telephony_type: mode, phone_number: digits };
}

export function getDescendantUserIds(profiles = [], rootUserId) {
  const included = new Set();
  if (!rootUserId) return included;

  const rootStr = String(rootUserId);
  included.add(rootStr);

  const childrenByManager = new Map();
  for (const p of profiles || []) {
    if (!p?.id || !p?.reports_to) continue;
    const managerId = String(p.reports_to);
    if (!childrenByManager.has(managerId)) {
      childrenByManager.set(managerId, []);
    }
    childrenByManager.get(managerId).push(String(p.id));
  }

  const queue = [rootStr];
  while (queue.length > 0) {
    const currentId = queue.shift();
    const directReports = childrenByManager.get(currentId) || [];
    for (const childId of directReports) {
      if (!included.has(childId)) {
        included.add(childId);
        queue.push(childId);
      }
    }
  }

  return included;
}

function extractCampaignMemberIds(campaign, campaignUsers = []) {
  const memberIds = new Set();

  for (const u of campaignUsers || []) {
    if (u?.id) memberIds.add(String(u.id));
    if (u?.user_id) memberIds.add(String(u.user_id));
  }

  const candidates = [
    campaign?.member_ids,
    campaign?.assigned_user_ids,
    campaign?.user_ids,
    campaign?.members,
    campaign?.campaign_members,
  ];

  for (const list of candidates) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item) continue;
      if (typeof item === "string" || typeof item === "number") {
        memberIds.add(String(item));
      } else if (typeof item === "object") {
        if (item.user_id) memberIds.add(String(item.user_id));
        if (item.profile_id) memberIds.add(String(item.profile_id));
        if (item.id) memberIds.add(String(item.id));
      }
    }
  }

  return memberIds;
}

export function canUserManageCampaignSettings({
  profile,
  campaign = null,
  teamUsers = [],
  campaignUsers = [],
  fallbackCanManage = false,
}) {
  const role = normalizeRoleName(profile?.role);
  if (role === "super_admin" || role === "tenant_admin" || role === "admin") {
    return true;
  }
  // Global staff: governed by the "Edit settings" tick-box in Global Staff & Access Control.
  if (GLOBAL_STAFF_ROLES.has(role)) {
    return hasPermission(profile, "campaign_settings_edit");
  }

  if (role === "supervisor" || role === "team_leader" || role === "team_lead") {
    if (!profile?.id) return Boolean(fallbackCanManage);
    if (campaign?.created_by && String(campaign.created_by) === String(profile.id)) {
      return true;
    }
    const campaignMemberIds = extractCampaignMemberIds(campaign, campaignUsers);
    if (campaignMemberIds.size === 0) {
      return Boolean(fallbackCanManage);
    }
    const allProfiles = teamUsers && teamUsers.length > 0 ? teamUsers : campaignUsers;
    const accessibleIds = getDescendantUserIds(allProfiles, profile.id);
    accessibleIds.add(String(profile.id));
    for (const id of accessibleIds) {
      if (campaignMemberIds.has(String(id))) {
        return true;
      }
    }
    return Boolean(fallbackCanManage);
  }

  return Boolean(fallbackCanManage);
}

export function validateReportingTarget(role, reportsToId, profilesById, selfId = null) {
  if (!reportsToId) {
    return { valid: true, reports_to: null };
  }
  const targetStr = String(reportsToId);
  if (selfId && targetStr === String(selfId)) {
    return { valid: false, error: "A user cannot report to themselves." };
  }
  const manager = profilesById?.get ? profilesById.get(targetStr) : null;
  if (!manager) {
    return { valid: false, error: "Selected reporting user does not exist in this tenant." };
  }

  const mgrRole = manager.role;
  const allowed = ALLOWED_MANAGER_ROLES_BY_ROLE[role];
  if (allowed && !allowed.has(mgrRole)) {
    return {
      valid: false,
      error: `Selected manager role (${mgrRole}) is not valid for ${role}.`,
    };
  }

  return { valid: true, reports_to: targetStr };
}

export function buildHierarchyOptions(users = [], role = "agent", currentProfile = null, selfId = null) {
  const allowedRoles = ALLOWED_MANAGER_ROLES_BY_ROLE[role];
  const options = [{ value: "", label: "Direct / Top (No Manager)" }];
  const seen = new Set([""]);

  if (currentProfile?.id) {
    const curId = String(currentProfile.id);
    const curRole = currentProfile.role || "tenant_admin";
    const canPickCurrent =
      (!selfId || curId !== String(selfId)) &&
      (!allowedRoles || allowedRoles.has(curRole) || HIERARCHY_ADMIN_ROLES.has(curRole));

    if (canPickCurrent && !seen.has(curId)) {
      seen.add(curId);
      const curName = currentProfile.full_name || currentProfile.email || "Admin";
      options.push({
        value: curId,
        label: `${curName} (${curRole})`,
      });
    }
  }

  for (const u of users || []) {
    if (!u?.id) continue;
    const idStr = String(u.id);
    if (seen.has(idStr)) continue;
    if (selfId && idStr === String(selfId)) continue;
    if ((u.status || "active") !== "active") continue;
    if (allowedRoles && !allowedRoles.has(u.role)) continue;

    seen.add(idStr);
    const displayName = u.full_name || u.email || u.user_id || idStr;
    options.push({
      value: idStr,
      label: `${displayName} (${u.role || "user"})`,
    });
  }

  return options;
}
