import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getAnonSupabase } from "@/lib/signupHelpers";
import { rateLimit, clientIp } from "@/lib/rateLimit";
import { MAX_FAILED, BAN_FOREVER, LOCKED_MSG, MUST_CHANGE_MSG, accessBlock, blockedMessage, touchUser } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

const fail = (error, status = 401) => NextResponse.json({ error }, { status });

export async function POST(req) {
  try {
    const admin = getServiceSupabase();
    if (!(await rateLimit(admin, `login:${clientIp(req)}`, 200, 600))) return fail("Too many attempts. Please wait a few minutes.", 429);
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) return fail("Enter your email and password.", 400);

    const { data: profile } = await admin.from("profiles").select("id, role, tenant_id, created_at")
      .ilike("email", email.replace(/[\\%_]/g, "\\$&")).limit(1).maybeSingle();
    if (profile) {
      const { data: sec } = await admin.from("user_security").select("locked_at").eq("user_id", profile.id).maybeSingle();
      if (sec?.locked_at) return fail(await blockedMessage(admin, profile, LOCKED_MSG), 423);
    }

    const anon = getAnonSupabase();
    if (!anon) return fail("Login is not configured. Check the Supabase keys.", 500);
    const { data, error } = await anon.auth.signInWithPassword({ email, password, options: { captchaToken: String(body.captcha_token || "") } });

    if (error) {
      // Only a wrong password counts. Captcha, rate limit and unverified email do not.
      if (!profile || !/invalid login credentials/i.test(error.message || "")) return fail(safeMsg(error));
      const { data: count } = await admin.rpc("record_failed_login", { p_user: profile.id });
      if (count >= MAX_FAILED) {
        await admin.from("user_security").update({ locked_at: new Date().toISOString() }).eq("user_id", profile.id);
        await admin.auth.admin.updateUserById(profile.id, { ban_duration: BAN_FOREVER });
        return fail(await blockedMessage(admin, profile, LOCKED_MSG), 423);
      }
      return fail(safeMsg(error));
    }

    if (profile) {
      const block = await accessBlock(admin, profile);
      if (block && block !== MUST_CHANGE_MSG) return fail(block, 403);
      await touchUser(admin, profile.id, { failed_attempts: 0 });
    }
    return NextResponse.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  } catch (err) {
    console.error("[auth/login]", err?.message || err);
    return fail("Sign in failed. Please try again.", 500);
  }
}
