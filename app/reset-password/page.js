"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Landing page of the "Reset password" e-mail link (Supabase recovery flow).
export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // supabase-js reads the recovery token from the URL and fires PASSWORD_RECOVERY.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session) setReady(true);
    });
    const t = setTimeout(() => {
      setErr((e) => e || "");
    }, 0);
    return () => {
      sub?.subscription?.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (pw.length < 8) return setErr("Password must be at least 8 characters.");
    if (pw !== pw2) return setErr("Passwords do not match.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) return setErr(error.message);
      setDone(true);
      setMsg("Password updated. Please sign in with your new password.");
      await supabase.auth.signOut();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="au-page">
      <div className="au-card au-card--narrow">
        <h2 className="au-title">Reset password</h2>
        {done ? (
          <div className="au-stack">
            <p className="au-ok-line" role="status">{msg}</p>
            <a href="/portal" className="au-btn au-btn--blue">Go to Sign In</a>
          </div>
        ) : !ready ? (
          <p className="au-muted au-stack" role="status">
            <span>
              <span className="au-spin" aria-hidden="true" />
              Verifying your reset link... If nothing happens, the link may have expired —
              go back to <a href="/portal" className="au-link">Sign In</a> and use “Forgot password?” again.
            </span>
          </p>
        ) : (
          <form onSubmit={submit} className="au-form au-stack" aria-busy={busy}>
            <input aria-label="New password (min 6 chars)" type="password" className="au-input" placeholder="New password (min 6 chars)" value={pw} onChange={(e) => setPw(e.target.value)} disabled={busy} autoComplete="new-password" />
            <input aria-label="Confirm new password" type="password" className="au-input" placeholder="Confirm new password" value={pw2} onChange={(e) => setPw2(e.target.value)} disabled={busy} autoComplete="new-password" />
            <button type="submit" disabled={busy} className={`au-btn au-btn--blue${busy ? " au-btn--busy" : ""}`}>
              {busy ? "Saving..." : "Set new password"}
            </button>
            {err && <span className="au-msg au-msg--err au-msg--flush" role="alert">{err}</span>}
          </form>
        )}
      </div>
    </div>
  );
}
