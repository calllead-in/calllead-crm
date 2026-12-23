// Blocked / inactive users. Super admin, provisioning, NOC: every tenant. Tenant admin: own tenant only.
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";
import { GLOBAL_STAFF_ROLES } from "@/lib/accessControl";
import { isInactive, setPasswordAndUnblock, MUST_CHANGE_MSG } from "@/lib/accountSecurity.server";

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

export async function GET(req) {
  const a = await auth(req);
  if (a.res) return a.res;
  const search = (new URL(req.url).searchParams.get("q") || "").replace(/[^a-zA-Z0-9@._ -]/g, "").trim();
  let q = a.admin.from("profiles").select("id, full_name, email, role, tenant_id, created_at").order("full_name").limit(1000);
  if (!a.all) q = q.eq("tenant_id", a.me.tenant_id);
  if (search) q = q.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
  const { data: users, error } = await q;
  if (error) return fail(error.message, 500);
  const sec = new Map();
  for (let i = 0; i < users.length; i += 200) {
    const { data } = await a.admin.from("user_security").select("*").in("user_id", users.slice(i, i + 200).map((u) => u.id));
    for (const s of data || []) sec.set(s.user_id, s);
  }
  let tq = a.admin.from("tenants").select("id, name, inactive_after_days");
  if (!a.all) tq = tq.eq("id", a.me.tenant_id);
  const { data: tenants } = await tq;
  const byId = new Map((tenants || []).map((t) => [t.id, t]));
  const rows = users.map((u) => {
    const s = sec.get(u.id);
    const t = byId.get(u.tenant_id);
    const status = s?.locked_at ? "Blocked" : isInactive(u, s, t?.inactive_after_days ?? 30) ? "Inactive" : "Active";
    return { ...u, status, tenant_name: t?.name || "", last_seen_at: s?.last_seen_at || null };
  });
  return NextResponse.json({ users: search ? rows : rows.filter((r) => r.status !== "Active"), tenants: tenants || [] });
}

// { user_id, password, must_change }  sets a new password and reactivates the user.
export async function POST(req) {
  const a = await auth(req);
  if (a.res) return a.res;
  const body = await req.json().catch(() => ({}));
  const password = String(body.password || "");
  if (password.length < 8 || password.length > 72) return fail("Password must be 8 to 72 characters.");
  const { data: target } = await a.admin.from("profiles").select("id, full_name, email, role, tenant_id").eq("id", String(body.user_id || "")).maybeSingle();
  if (!target || (!a.all && target.tenant_id !== a.me.tenant_id)) return fail("User not found.", 404);
  if (target.id === a.me.id) return fail("Use your Profile page for your own password.", 403);
  const protectedRole = roleOf(target) === "super_admin" || GLOBAL_STAFF_ROLES.has(roleOf(target));
  if (protectedRole && a.role !== "super_admin") return fail("Only the Super Admin can change this account.", 403);

  const { error } = await setPasswordAndUnblock(a.admin, target.id, password, { must_change_password: body.must_change !== false });
  if (error) return fail(error.message);
  await recordAdminActivity({
    supabaseClient: a.admin, tenantId: target.tenant_id, actor: a.me, category: "settings",
    action: "user_reactivated", entityType: "user", entityId: target.id, entityName: target.full_name || target.email,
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
  return error ? fail(error.message) : NextResponse.json({ ok: true });
}
