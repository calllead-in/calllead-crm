// SERVER ONLY. Login lock, inactivity and forced password change (table user_security).
export const MAX_FAILED = 3;
export const POLICY_VERSION = "2026-12";
export const BAN_FOREVER = "876000h";
const INACTIVITY_ROLES = new Set(["agent", "supervisor", "team_leader", "team_lead", "tl"]);
const role = (p) => String(p?.role || "").trim().toLowerCase();

export const LOCKED_MSG = "Your account is blocked after 3 wrong passwords. Contact your admin to reactivate it.";
export const INACTIVE_MSG = "Your account is inactive because it was not used for a long time. Contact your admin to reactivate it.";

export const MUST_CHANGE_MSG = "Change your password to continue.";

export function isInactive(profile, sec, days) {
  if (!INACTIVITY_ROLES.has(role(profile)) || !days) return false;
  const last = new Date(sec?.last_seen_at || profile.created_at || Date.now()).getTime();
  return Date.now() - last > days * 86400000;
}

// Returns "" when the user may continue. If the migration has not been run yet, nobody is blocked.
export async function accessBlock(client, profile) {
  const { data: sec, error } = await client.from("user_security").select("*").eq("user_id", profile.id).maybeSingle();
  if (error) return "";
  if (sec?.locked_at) return LOCKED_MSG;
  if (INACTIVITY_ROLES.has(role(profile)) && profile.tenant_id) {
    const { data: t } = await client.from("tenants").select("inactive_after_days").eq("id", profile.tenant_id).maybeSingle();
    if (isInactive(profile, sec, t?.inactive_after_days ?? 30)) return INACTIVE_MSG;
  }
  return sec?.must_change_password ? MUST_CHANGE_MSG : "";
}

export async function touchUser(client, userId, extra = {}) {
  const now = new Date().toISOString();
  await client.from("user_security").upsert({ user_id: userId, last_seen_at: now, updated_at: now, ...extra }, { onConflict: "user_id" });
}

// An admin setting a new password also lifts the 3-wrong-passwords block and restarts the inactivity clock.
export async function setPasswordAndUnblock(client, userId, password, extra = {}) {
  const { error } = await client.auth.admin.updateUserById(userId, { password, ban_duration: "none" });
  if (!error) await touchUser(client, userId, { failed_attempts: 0, locked_at: null, ...extra });
  return { error };
}
