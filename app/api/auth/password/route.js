// GET: does this user still have to change the password or accept the privacy policy?
// POST: { password?, consent? }
import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { rateLimit, tooManyRequests } from "@/lib/rateLimit";
import { getServiceSupabase, extractBearerToken } from "@/lib/supabaseServer";
import { POLICY_VERSION, touchUser } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

async function who(req) {
  const admin = getServiceSupabase();
  const { data } = await admin.auth.getUser(extractBearerToken(req));
  return { admin, user: data?.user };
}

export async function GET(req) {
  const { admin, user } = await who(req);
  if (!user) return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  const sec = await admin.from("user_security").select("must_change_password").eq("user_id", user.id).maybeSingle();
  const con = await admin.from("consent_records").select("id").eq("user_id", user.id).eq("policy_version", POLICY_VERSION).limit(1);
  return NextResponse.json({
    must_change: Boolean(sec.data?.must_change_password),
    needs_consent: !con.error && !con.data?.length,
  });
}

export async function POST(req) {
  const { admin, user } = await who(req);
  if (!user) return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body.password) {
    if (!(await rateLimit(admin, `password:${user.id}`, 10, 600))) return tooManyRequests(600);
    const password = String(body.password);
    if (password.length < 8 || password.length > 72) return NextResponse.json({ error: "Password must be 8 to 72 characters." }, { status: 400 });
    const { error } = await admin.auth.admin.updateUserById(user.id, { password });
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
    await touchUser(admin, user.id, { must_change_password: false });
  }
  if (body.consent === true) {
    await admin.from("consent_records").insert({ user_id: user.id, email: user.email, policy_version: POLICY_VERSION, source: "portal" });
  }
  return NextResponse.json({ ok: true });
}
