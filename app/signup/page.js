"use client";
import Turnstile from "@/lib/Turnstile";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { isOfficialEmail } from "@/lib/hierarchy";

const PENDING_STORAGE_KEY = "s2c_pending_trial_signup";
const DEFAULT_RESEND_COOLDOWN_SEC = 60;

function clean(val) {
  return String(val || "").trim();
}

function extractWaitSeconds(message = "") {
  const text = String(message || "");
  const secMatch =
    text.match(/after\s+(\d+)\s*sec/i) || text.match(/(\d+)\s*sec/i);
  if (secMatch?.[1]) return Math.max(1, Number(secMatch[1]));
  const minMatch = text.match(/(\d+)\s*min/i);
  if (minMatch?.[1]) return Math.max(1, Number(minMatch[1]) * 60);
  return 0;
}

export default function SignupPage() {
  const [captcha, setCaptcha] = useState("");
  const [captchaRound, setCaptchaRound] = useState(0);
  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [checkingVerify, setCheckingVerify] = useState(false);

  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [pendingSignup, setPendingSignup] = useState(null);
  const [completedSignup, setCompletedSignup] = useState(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const runVerifyAndProvision = useCallback(async (signupData, silent = false) => {
    if (!signupData?.admin_email) return;
    if (!silent) {
      setErrorMsg("");
      setInfoMsg("");
    }
    setCheckingVerify(true);
    try {
      const loginUrl =
        typeof window !== "undefined" ? `${window.location.origin}/portal` : "/portal";
      const res = await safeJsonFetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "check_and_provision",
          email: signupData.admin_email,
          company_name: signupData.company_name,
          admin_name: signupData.admin_name,
          admin_password: signupData.admin_password,
          login_url: loginUrl,
        }),
      });
      setCaptchaRound((n) => n + 1);

      if (!res.ok || !res.data?.verified) {
        if (!silent) {
          setErrorMsg(
            res.data?.error ||
              "Email is not verified yet. Tenant was not created. Please click the verification link in your email first."
          );
        }
        return;
      }

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(PENDING_STORAGE_KEY);
      }

      setCompletedSignup({
        company_name: signupData.company_name,
        admin_name: signupData.admin_name,
        username: res.data.username || signupData.admin_email,
        login_url: res.data.login_url || loginUrl,
        credentials_email_sent: Boolean(res.data.credentials_email_sent),
        email_reason: res.data?.email_status?.reason || "",
        message:
          res.data.message ||
          "Thank you! Verification is completed and you can now proceed with your user account setup.",
      });
      setPendingSignup(null);
      setResendCooldown(0);
    } finally {
      setCheckingVerify(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let saved = null;
    try {
      const raw = window.localStorage.getItem(PENDING_STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = null;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const queryEmail = clean(searchParams.get("email")).toLowerCase();
    const queryCompany = clean(searchParams.get("company"));
    const queryName = clean(searchParams.get("name"));

    const effectivePending = saved?.admin_email
      ? saved
      : queryEmail
      ? {
          company_name: queryCompany || `${queryEmail.split("@")[0]} Workspace`,
          admin_name: queryName || queryEmail.split("@")[0],
          admin_email: queryEmail,
          admin_password: "",
        }
      : null;

    const hash = window.location.hash || "";
    const hasExpiredLink =
      hash.includes("otp_expired") ||
      hash.toLowerCase().includes("expired") ||
      hash.toLowerCase().includes("invalid");
    const hasAuthCallback =
      Boolean(hash && hash.length > 1 && !hasExpiredLink) ||
      Boolean(searchParams.get("code")) ||
      Boolean(searchParams.get("token_hash"));

    if (effectivePending?.admin_email) {
      setPendingSignup(effectivePending);
      if (hasExpiredLink) {
        setErrorMsg(
          "This verification link has expired or was superseded. Please use the latest verification email or wait for the Resend timer if you need a new link."
        );
      } else if (hasAuthCallback) {
        runVerifyAndProvision(effectivePending, true);
      }
    }
  }, [runVerifyAndProvision]);

  async function handleSendVerification(e) {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    setCompletedSignup(null);

    const emailValidation = isOfficialEmail(adminEmail);
    if (!emailValidation.valid) {
      setErrorMsg(emailValidation.reason);
      return;
    }

    const cleanCompany = clean(companyName);
    const cleanName = clean(adminName);
    const cleanEmail = clean(adminEmail).toLowerCase();

    setSubmitting(true);
    try {
      const params = new URLSearchParams({
        email: cleanEmail,
        company: cleanCompany,
        name: cleanName,
      });
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/signup?${params.toString()}`
          : undefined;

      const res = await safeJsonFetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: cleanCompany,
          admin_name: cleanName,
          admin_email: cleanEmail,
          admin_password: adminPassword,
          phone,
          consent,
          captcha_token: captcha,
          email_redirect_to: redirectTo,
        }),
      });
      setCaptchaRound((n) => n + 1);

      if (!res.ok) {
        setErrorMsg(res.data?.error || "Could not send verification email.");
        return;
      }

      // Never keep the password in browser storage.
      const nextPending = {
        company_name: cleanCompany,
        admin_name: cleanName,
        admin_email: cleanEmail,
        admin_password: "",
      };
      setPendingSignup(nextPending);
      setResendCooldown(DEFAULT_RESEND_COOLDOWN_SEC);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PENDING_STORAGE_KEY,
          JSON.stringify(nextPending)
        );
      }

      const mailSent = Boolean(res.data?.verification_email_status?.sent);
      const mailReason = res.data?.verification_email_status?.reason;
      if (mailSent) {
        setInfoMsg(
          `Verification email sent to ${cleanEmail}. Please check your inbox (and Spam/Junk) and click the verification link.`
        );
      } else {
        setInfoMsg(
          `Signup started for ${cleanEmail}. If the email does not arrive shortly, use Resend Verification Email.${
            mailReason ? ` (${mailReason})` : ""
          }`
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!pendingSignup?.admin_email || resendCooldown > 0 || resending) return;
    setErrorMsg("");
    setInfoMsg("");
    setResending(true);
    try {
      const params = new URLSearchParams({
        email: pendingSignup.admin_email,
        company: pendingSignup.company_name || "",
        name: pendingSignup.admin_name || "",
      });
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/signup?${params.toString()}`
          : undefined;

      const res = await safeJsonFetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend_verification",
          email: pendingSignup.admin_email,
          company_name: pendingSignup.company_name,
          admin_name: pendingSignup.admin_name,
          admin_password: pendingSignup.admin_password,
          captcha_token: captcha,
          email_redirect_to: redirectTo,
        }),
      });
      setCaptchaRound((n) => n + 1);
      setCaptchaRound((n) => n + 1);

      if (!res.ok) {
        const msg = res.data?.error || "Could not resend verification email.";
        const parsedSec = extractWaitSeconds(msg);
        if (parsedSec > 0) {
          setResendCooldown(parsedSec);
        }
        setErrorMsg(msg);
        return;
      }

      setResendCooldown(DEFAULT_RESEND_COOLDOWN_SEC);
      setInfoMsg(
        `Verification email resent to ${pendingSignup.admin_email}. Please use this latest email link to verify.`
      );
    } finally {
      setResending(false);
    }
  }

  async function handleConfirmVerified() {
    await runVerifyAndProvision(pendingSignup, false);
  }

  function handleChangeEmailBeforeVerify() {
    setPendingSignup(null);
    setCompletedSignup(null);
    setResendCooldown(0);
    setInfoMsg("");
    setErrorMsg("");
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PENDING_STORAGE_KEY);
    }
  }

  return (
    <div className="au-page">
      <div className="au-card">
        <div className="au-head">
          <h2 className="au-title">Start 15-Day Free Trial</h2>
          <span className="au-badge">5 Seats • Trial • 15 Days</span>
        </div>

        {completedSignup ? (
          <div className="au-stack">
            <div className="au-box au-box--ok">
              <div className="au-box-title">Thank You — Verification Completed!</div>
              <div>{completedSignup.message}</div>
            </div>

            <div className="au-box">
              <div>
                Company: <strong>{completedSignup.company_name}</strong>
              </div>
              <div>
                Username (Email): <strong>{completedSignup.username}</strong>
              </div>
              <div>
                Login URL: <strong>{completedSignup.login_url}</strong>
              </div>
              {completedSignup.credentials_email_sent ? (
                <div className="au-ok-text">
                  Your login details (URL and username) and Platform
                  User Guide have been sent to your email.
                </div>
              ) : (
                <div className="au-warn-text">
                  Workspace is ready, but the welcome email was not confirmed
                  sent
                  {completedSignup.email_reason
                    ? `: ${completedSignup.email_reason}`
                    : "."}
                </div>
              )}
            </div>

            <Link href="/portal" className="au-btn au-btn--green">
              Proceed to Sign In
            </Link>
          </div>
        ) : (
          <>
            <p className="au-intro">
              Verify your <strong>email address</strong> (work email or Gmail / any personal email) first. Your tenant
              workspace, trial license block, and admin profile are created only
              after email validation succeeds.
            </p>

            {!pendingSignup ? (
              <form onSubmit={handleSendVerification} className="au-form" aria-busy={submitting}>
                <label className="au-label">
                  Company / Tenant Name
                  <input
                    type="text"
                    className="au-input"
                    placeholder="e.g. Acme Telecalling Pvt Ltd"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                    disabled={submitting}
                  />
                </label>

                <label className="au-label">
                  Admin Full Name
                  <input
                    type="text"
                    className="au-input"
                    placeholder="Your full name"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    required
                    disabled={submitting}
                  />
                </label>

                <label className="au-label">
                  Admin Email (Work or Gmail / personal)
                  <input
                    type="email"
                    className="au-input"
                    placeholder="name@yourcompany.com or name@gmail.com"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    required
                    disabled={submitting}
                  />
                </label>

                <label className="au-label">
                  Password
                  <input
                    type="password"
                    className="au-input"
                    placeholder="Minimum 8 characters"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    minLength={8}
                    required
                    disabled={submitting}
                  />
                </label>

                <label className="au-label">
                  Mobile number
                  <input type="tel" inputMode="numeric" className="au-input" placeholder="10-digit mobile number" value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    pattern="[6-9][0-9]{9}" title="Enter a 10-digit mobile number" required disabled={submitting} />
                </label>

                <label>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required disabled={submitting} />{" "}
                  I agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms</a> and to the processing of my data as described in the <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.
                </label>

                <Turnstile key={captchaRound} onToken={setCaptcha} />
                <button
                  type="submit"
                  disabled={submitting}
                  className={`au-btn au-btn--blue${submitting ? " au-btn--busy" : ""}`}
                >
                  {submitting
                    ? "Sending Verification Email..."
                    : "Send Verification Email"}
                </button>
              </form>
            ) : (
              <div className="au-stack au-stack--flush">
                <div className="au-box">
                  Company: <strong>{pendingSignup.company_name}</strong>
                  <br />
                  Pending Email: <strong>{pendingSignup.admin_email}</strong>
                  <br />
                  Status: <strong>Awaiting Email Verification</strong> (Tenant not
                  created yet)
                </div>

                <div className="au-actions">
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={handleConfirmVerified}
                    className={`au-btn au-btn--green${checkingVerify ? " au-btn--busy" : ""}`}
                  >
                    {checkingVerify
                      ? "Verifying & Creating Tenant..."
                      : "I Have Verified My Email"}
                  </button>

                  <Turnstile key={captchaRound} onToken={setCaptcha} />
                  <button
                    type="button"
                    disabled={resending || resendCooldown > 0}
                    onClick={handleResendVerification}
                    className={`au-btn${resendCooldown > 0 ? " au-btn--wait" : ""}${resending ? " au-btn--busy" : ""}`}
                  >
                    {resending
                      ? "Resending..."
                      : resendCooldown > 0
                      ? `Resend in ${resendCooldown}s`
                      : "Resend Verification Email"}
                  </button>

                  <button
                    type="button"
                    onClick={handleChangeEmailBeforeVerify}
                    className="au-btn au-btn--ghost"
                  >
                    Change Email
                  </button>
                </div>
              </div>
            )}

            {infoMsg && <div className="au-msg au-msg--info" role="status">{infoMsg}</div>}

            {errorMsg && <div className="au-msg au-msg--err" role="alert">{errorMsg}</div>}

            <div className="au-foot">
              Already have an account?{" "}
              <Link href="/portal" className="au-link">
                Sign In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
