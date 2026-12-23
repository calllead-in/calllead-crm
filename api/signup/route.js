import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { isOfficialEmail } from "@/lib/hierarchy";
import {
  clean,
  getAnonSupabase,
  isKeyError,
  createUnconfirmedAuthUserAndSendLink,
  findAuthUserByEmail,
  sendVerificationLinkEmail,
  provisionVerifiedTenantAdmin,
} from "@/lib/signupHelpers";
import { rateLimit, clientIp } from "@/lib/rateLimit";
import { configuredAppUrl } from "@/lib/appUrl";
import { POLICY_VERSION } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

const RATE_LIMIT_MAX = 20; // requests
const RATE_LIMIT_WINDOW_SEC = 10 * 60; // per 10 minutes, per IP

// Counted in the database (shared by all serverless instances), so scripted abuse of
// signup / resend / verification-status calls is really slowed down.
async function isRateLimited(req) {
  const ok = await rateLimit(getServiceSupabase(), `signup:${clientIp(req)}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_SEC);
  return !ok;
}

// Gmail ignores dots (a.b@gmail.com == ab@gmail.com), so one inbox could open
// many trials. Compare Gmail addresses without dots.
function gmailCanonical(email) {
  const [local, domain] = String(email || "").toLowerCase().split("@");
  if (domain !== "gmail.com" && domain !== "googlemail.com") return null;
  return local.replace(/\./g, "");
}

async function gmailAliasExists(supabase, email) {
  const canon = gmailCanonical(email);
  if (!canon) return false;
  const pattern = canon.split("").map((c) => c.replace(/[\\%_]/g, "\\$&")).join("%") + "%";
  for (const dom of ["gmail.com", "googlemail.com"]) {
    const { data } = await supabase
      .from("profiles")
      .select("email")
      .ilike("email", `${pattern}@${dom}`)
      .limit(50);
    if ((data || []).some((r) => gmailCanonical(r.email) === canon)) return true;
  }
  return false;
}

// Supabase's own mailer failed (SMTP setting): send the link through Brevo instead.
const isMailerError = (message) => /error sending (confirmation|magic link)/i.test(String(message || ""));

const TOO_MANY = { error: "Too many attempts. Please try again in a few minutes." };

// Only accept redirect / login URLs on our own origin (stops phishing links
// being placed inside our verification / welcome emails).
function sameOriginUrl(raw, origin) {
  const v = clean(raw);
  if (!v) return undefined;
  try {
    const u = new URL(v);
    return u.origin === origin ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function GET(req) {
  try {
    if (await isRateLimited(req)) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }
    const supabase = getServiceSupabase();
    const { searchParams } = new URL(req.url);
    const email = clean(searchParams.get("email")).toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "Email query parameter is required." },
        { status: 400 }
      );
    }

    const authUser = await findAuthUserByEmail(supabase, email);
    const verified = Boolean(
      authUser?.email_confirmed_at || authUser?.confirmed_at
    );

    const { data: profile } = authUser
      ? await supabase
          .from("profiles")
          .select("id, tenant_id, role")
          .eq("id", authUser.id)
          .maybeSingle()
      : { data: null };

    return NextResponse.json({
      ok: true,
      email,
      verified,
      tenant_created: Boolean(profile?.tenant_id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to check verification status." },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    if (await isRateLimited(req)) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }
    const supabase = getServiceSupabase();
    const body = await req.json().catch(() => ({}));
    const reqOrigin = new URL(req.url).origin;

    if (body.action === "resend_verification") {
      const targetEmail = clean(body.email).toLowerCase();
      if (!targetEmail) {
        return NextResponse.json(
          { error: "Email is required to resend verification." },
          { status: 400 }
        );
      }

      const authUser = await findAuthUserByEmail(supabase, targetEmail);
      const meta = authUser?.user_metadata || {};
      const companyName = clean(
        body.company_name || meta.company_name || `${targetEmail.split("@")[0]} Workspace`
      );
      const adminName = clean(
        body.admin_name || meta.full_name || targetEmail.split("@")[0]
      );
      const emailRedirectTo =
        sameOriginUrl(body.email_redirect_to, reqOrigin);

      const { data: linkData, error: linkErr } =
        await supabase.auth.admin.generateLink({
          type: "signup",
          email: targetEmail,
          options: emailRedirectTo ? { redirectTo: emailRedirectTo } : undefined,
        });

      const actionLink = linkData?.properties?.action_link;
      if (!linkErr && actionLink) {
        const mailRes = await sendVerificationLinkEmail({
          toEmail: targetEmail,
          adminName,
          companyName,
          actionLink,
        });
        if (!mailRes.sent) {
          console.error("[signup] resend failed:", mailRes.reason);
          return NextResponse.json(
            { error: "Failed to resend verification email. Please try again later." },
            { status: 500 }
          );
        }
        return NextResponse.json({
          ok: true,
          verification_email_status: mailRes,
        });
      }

      const anonSupabase = getAnonSupabase();
      if (anonSupabase) {
        const { error: resendErr } = await anonSupabase.auth.resend({
          type: "signup",
          email: targetEmail,
          options: {
            captchaToken: String(body.captcha_token || ""),
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
            data: {
              company_name: companyName,
              full_name: adminName,
              role: "tenant_admin",
              pending_tenant_provisioning: true,
            },
          },
        });
        if (resendErr) {
          return NextResponse.json({ error: safeMsg(resendErr) }, { status: 400 });
        }
        return NextResponse.json({
          ok: true,
          verification_email_status: {
            sent: true,
            provider: "supabase-auth-resend",
          },
        });
      }

      return NextResponse.json(
        { error: safeMsg(linkErr, "Failed to resend verification email.") },
        { status: 400 }
      );
    }

    if (body.action === "check_and_provision") {
      const targetEmail = clean(body.email).toLowerCase();
      if (!targetEmail) {
        return NextResponse.json(
          { error: "Email is required to verify signup status." },
          { status: 400 }
        );
      }

      const authUser = await findAuthUserByEmail(supabase, targetEmail);
      const isConfirmed = Boolean(
        authUser?.email_confirmed_at || authUser?.confirmed_at
      );

      if (!authUser || !isConfirmed) {
        return NextResponse.json(
          {
            ok: false,
            verified: false,
            tenant_created: false,
            error:
              "Email is not verified yet. Tenant workspace has NOT been created. Please click the verification link in your email first.",
          },
          { status: 400 }
        );
      }

      // Never taken from the browser: the welcome email must always show the public address.
      const loginUrl = configuredAppUrl() || "https://www.calllead.in";

      // The number is held in auth metadata. A repeat signup for an unconfirmed email does not
      // overwrite it, so the copy kept by the signup page fills the gap.
      const pendingPhone = String(body.phone || "").trim();
      const meta = authUser.user_metadata || {};
      if (!meta.phone && /^[6-9]\d{9}$/.test(pendingPhone)) {
        authUser.user_metadata = { ...meta, phone: pendingPhone };
      }

      const provisioned = await provisionVerifiedTenantAdmin(
        supabase,
        authUser,
        clean(authUser.user_metadata?.company_name || body.company_name).slice(0, 120),
        clean(authUser.user_metadata?.full_name || body.admin_name).slice(0, 80),
        loginUrl
      );

      return NextResponse.json({
        ok: true,
        verified: true,
        tenant_created: true,
        already_provisioned: provisioned.alreadyProvisioned,
        login_url: loginUrl,
        username: provisioned.email,
        credentials_email_sent: Boolean(provisioned.emailResult?.sent),
        email_status: provisioned.emailResult || null,
        message:
          "Thank you! Your email verification is completed and your workspace is ready. Please proceed with your user account setup.",
      });
    }

    const companyName = clean(body.company_name || body.tenant_name || "");
    const adminName = clean(body.admin_name || body.full_name || "");
    const adminEmail = clean(body.admin_email || body.email || "").toLowerCase();
    const adminPassword = String(body.admin_password || body.password || "");
    const emailRedirectTo =
      sameOriginUrl(body.email_redirect_to, reqOrigin);

    const phone = String(body.phone || "").trim();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json({ error: "Enter a valid 10-digit mobile number." }, { status: 400 });
    }
    if (body.consent !== true) {
      return NextResponse.json({ error: "Please accept the Terms and Privacy policy." }, { status: 400 });
    }

    if (!companyName || !adminName || !adminEmail || !adminPassword) {
      return NextResponse.json(
        {
          error:
            "Company name, admin name, email, and password are required.",
        },
        { status: 400 }
      );
    }

    if (
      companyName.length > 120 ||
      adminName.length > 80 ||
      adminEmail.length > 254 ||
      adminPassword.length > 72
    ) {
      return NextResponse.json(
        { error: "One or more fields are too long." },
        { status: 400 }
      );
    }

    if (adminPassword.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const emailCheck = isOfficialEmail(adminEmail);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.reason }, { status: 400 });
    }

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", adminEmail)
      .maybeSingle();

    if (existingProfile || (await gmailAliasExists(supabase, adminEmail))) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const anonSupabase = getAnonSupabase();
    let usedAdminFallback = false;
    let verificationMailRes = { sent: false };

    const userMeta = {
      company_name: companyName,
      full_name: adminName,
      role: "tenant_admin",
      pending_tenant_provisioning: true,
      phone,
      consent_version: POLICY_VERSION,
    };

    if (anonSupabase) {
      const { error: signUpErr } = await anonSupabase.auth.signUp({
        email: adminEmail,
        password: adminPassword,
        options: {
          captchaToken: String(body.captcha_token || ""),
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: userMeta,
        },
      });

      if (!signUpErr) {
        verificationMailRes = { sent: true, provider: "supabase-auth" };
      } else if (/already registered/i.test(signUpErr.message || "")) {
        const { error: resendErr } = await anonSupabase.auth.resend({
          type: "signup",
          email: adminEmail,
          options: {
            captchaToken: String(body.captcha_token || ""),
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
            data: userMeta,
          },
        });
        if (resendErr && !isMailerError(resendErr.message)) {
          return NextResponse.json({ error: safeMsg(resendErr) }, { status: 400 });
        }
        if (resendErr) {
          const fallback = await createUnconfirmedAuthUserAndSendLink(supabase, {
            email: adminEmail, password: adminPassword, companyName, adminName, emailRedirectTo, userMeta,
          });
          usedAdminFallback = true;
          verificationMailRes = fallback.mailRes;
        } else {
          verificationMailRes = { sent: true, provider: "supabase-auth-resend" };
        }
      } else if (isKeyError(signUpErr.message) || isMailerError(signUpErr.message)) {
        const fallback = await createUnconfirmedAuthUserAndSendLink(supabase, {
          email: adminEmail,
          password: adminPassword,
          companyName,
          adminName,
          emailRedirectTo,
          userMeta,
        });
        usedAdminFallback = true;
        verificationMailRes = fallback.mailRes;
      } else {
        return NextResponse.json({ error: safeMsg(signUpErr) }, { status: 400 });
      }
    } else {
      const fallback = await createUnconfirmedAuthUserAndSendLink(supabase, {
        email: adminEmail,
        password: adminPassword,
        companyName,
        adminName,
        emailRedirectTo,
        userMeta,
      });
      usedAdminFallback = true;
      verificationMailRes = fallback.mailRes;
    }

    return NextResponse.json(
      {
        ok: true,
        requires_email_verification: true,
        tenant_created: false,
        used_admin_fallback: usedAdminFallback,
        verification_email_status: verificationMailRes,
        pending_signup: {
          company_name: companyName,
          admin_name: adminName,
          admin_email: adminEmail,
          trial_seats: 5,
          trial_days: 15,
        },
        message: `Verification email sent to ${adminEmail}. Your tenant will only be created once your email is verified.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[signup] Unexpected POST error:", err?.message || err);
    return NextResponse.json(
      { error: "Signup failed. Please try again." },
      { status: 500 }
    );
  }
}
