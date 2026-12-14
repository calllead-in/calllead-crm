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
    if (pw.length < 6) return setErr("Password must be at least 6 characters.");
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

  const box = { maxWidth: 380, margin: "60px auto", padding: 24, border: "1px solid #e2e8f0", borderRadius: 10, fontFamily: "system-ui, sans-serif" };
  const input = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1" };
  return (
    <div style={box}>
      <h2 style={{ marginTop: 0 }}>Reset password</h2>
      {done ? (
        <>
          <p style={{ color: "#166534" }}>{msg}</p>
          <a href="/portal" style={{ color: "#2563eb", fontWeight: 700 }}>Go to Sign In</a>
        </>
      ) : !ready ? (
        <p style={{ color: "#64748b", fontSize: 13 }}>
          Verifying your reset link... If nothing happens, the link may have expired —
          go back to <a href="/portal">Sign In</a> and use “Forgot password?” again.
        </p>
      ) : (
        <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
          <input type="password" placeholder="New password (min 6 chars)" value={pw} onChange={(e) => setPw(e.target.value)} style={input} />
          <input type="password" placeholder="Confirm new password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={input} />
          <button type="submit" disabled={busy} style={{ padding: "9px 14px", borderRadius: 6, border: "1px solid #1d4ed8", background: "#2563eb", color: "#fff", fontWeight: 700 }}>
            {busy ? "Saving..." : "Set new password"}
          </button>
          {err && <span style={{ color: "#b91c1c", fontSize: 13 }}>{err}</span>}
        </form>
      )}
    </div>
  );
}
