// User status (active, change password, blocked, inactive). Super admin, provisioning, NOC: the chosen tenant. Tenant admin: own tenant.
import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";
import { GLOBAL_STAFF_ROLES } from "@/lib/accessControl";
import { isInactive, setPasswordAndUnblock, touchUser, BAN_FOREVER, MUST_CHANGE_MSG } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

const ALL_TENANTS = new Set(["super_admin", "provisioning", "noc", "knock"]);
const fail = (error, status = 400) => NextResponse.json({ error }, { status });
const roleOf = (p) => String(p?.role || "").trim().toLowerCase();

async function auth(req) {
  const admin = getServiceSupabase();
  const c = await getCallerProfile(req, admin);
  if (c.error) return { res: fail(c.error, c.status) };
  // This route sits under /api/auth/, which stays open during a forced password change.
  if (c.mustChange) return { res: fail(MUST_CHANGE_MSG, 403) };
  const role = roleOf(c.profile);
  if (!ALL_TENANTS.has(role) && role !== "tenant_admin") return { res: fail("Not allowed.", 403) };
  if (role === "tenant_admin" && !c.profile.tenant_id) return { res: fail("No tenant assigned.", 403) };
  return { admin, me: c.profile, role, all: ALL_TENANTS.has(role) };
}

const STATUSES = new Set(["active", "change_password", "blocked", "inactive"]);

// GET ?tenant_id=  status of every user of one tenant.
export async function GET(req) {
  const a = await auth(req);
  if (a.res) return a.res;
  const tenantId = a.all ? new URL(req.url).searchParams.get("tenant_id") : a.me.tenant_id;
  if (!tenantId) return fail("Choose a tenant.");
  const { data: users, error } = await a.admin.from("profiles").select("id, role, created_at").eq("tenant_id", tenantId).limit(1000);
  if (error) return fail(safeMsg(error), 500);
  const sec = new Map();
  for (let i = 0; i < users.length; i += 200) {
    const { data } = await a.admin.from("user_security").select("*").in("user_id", users.slice(i, i + 200).map((u) => u.id));
    for (const s of data || []) sec.set(s.user_id, s);
  }
  const { data: tenant } = await a.admin.from("tenants").select("inactive_after_days").eq("id", tenantId).maybeSingle();
  const days = tenant?.inactive_after_days ?? 30;
  const statuses = Object.fromEntries(users.map((u) => {
    const s = sec.get(u.id);
    return [u.id, s?.locked_at ? "blocked" : isInactive(u, s, days) ? "inactive" : s?.must_change_password ? "change_password" : "active"];
  }));
  return NextResponse.json({ statuses, inactive_after_days: days });
}

// { user_id, status, password }  A new password is required to activate a blocked user.
export async function POST(req) {
  const a = await auth(req);
  if (a.res) return a.res;
  const body = await req.json().catch(() => ({}));
  const status = String(body.status || "");
  const password = String(body.password || "");
  if (!STATUSES.has(status)) return fail("Choose a status.");
  const { data: target } = await a.admin.from("profiles").select("id, full_name, email, role, tenant_id").eq("id", String(body.user_id || "")).maybeSingle();
  if (!target || (!a.all && target.tenant_id !== a.me.tenant_id)) return fail("User not found.", 404);
  if (target.id === a.me.id) return fail("You cannot change your own status.", 403);
  const protectedRole = roleOf(target) === "super_admin" || GLOBAL_STAFF_ROLES.has(roleOf(target));
  if (protectedRole && a.role !== "super_admin") return fail("Only the Super Admin can change this account.", 403);

  const { data: sec } = await a.admin.from("user_security").select("locked_at").eq("user_id", target.id).maybeSingle();
  const locked = Boolean(sec?.locked_at);
  const now = new Date().toISOString();
  const save = (row) => a.admin.from("user_security").upsert({ user_id: target.id, updated_at: now, ...row }, { onConflict: "user_id" });
  let error = null;

  if (status === "blocked") {
    ({ error } = await a.admin.auth.admin.updateUserById(target.id, { ban_duration: BAN_FOREVER }));
    if (!error) ({ error } = await save({ locked_at: now }));
  } else if (status === "inactive") {
    if (locked) return fail("This user is blocked. Activate them first.");
    ({ error } = await save({ inactive_at: now }));
  } else {
    const mustChange = status === "change_password";
    if (locked) {
      if (password.length < 8 || password.length > 72) return fail("Enter a new password of 8 to 72 characters.");
      ({ error } = await setPasswordAndUnblock(a.admin, target.id, password, { must_change_password: mustChange }));
    } else {
      await touchUser(a.admin, target.id, { must_change_password: mustChange });
      // Separate write, so activating still works before the inactive_at column exists.
      await a.admin.from("user_security").update({ inactive_at: null }).eq("user_id", target.id);
    }
  }
  if (error) return fail(safeMsg(error));
  await recordAdminActivity({
    supabaseClient: a.admin, tenantId: target.tenant_id, actor: a.me, category: "settings",
    action: `user_status_${status}`, entityType: "user", entityId: target.id, entityName: target.full_name || target.email,
  });
  return NextResponse.json({ ok: true });
}

// { tenant_id, days }  0 switches inactivity off.
export async function PUT(req) {
  const a = await auth(req);
  if (a.res) return a.res;
  const body = await req.json().catch(() => ({}));
  const days = Number(body.days);
  if (!Number.isInteger(days) || days < 0 || days > 365) return fail("Days must be 0 to 365.");
  const tenantId = a.all ? body.tenant_id : a.me.tenant_id;
  if (!tenantId) return fail("Choose a tenant.");
  const { error } = await a.admin.from("tenants").update({ inactive_after_days: days }).eq("id", tenantId);
  return error ? fail(safeMsg(error)) : NextResponse.json({ ok: true });
}
