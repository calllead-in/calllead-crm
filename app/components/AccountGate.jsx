"use client";
// Full-screen step after login: forced password change and/or privacy consent.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function AccountGate({ session }) {
  const [need, setNeed] = useState(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState("");
  const userId = session?.user?.id;
  const headers = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` });

  useEffect(() => {
    if (!userId) return;
    fetch("/api/auth/password", { headers: headers(), cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then(setNeed).catch(() => {});
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!need || (!need.must_change && !need.needs_consent)) return null;

  async function submit(e) {
    e.preventDefault();
    if (need.must_change && pw !== pw2) return setErr("Passwords do not match.");
    const r = await fetch("/api/auth/password", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ password: need.must_change ? pw : undefined, consent: need.needs_consent && agree }),
    });
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error || "Could not save.");
    if (need.must_change) await supabase.auth.signOut(); // sign in again with the new password
    window.location.reload();
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100000, background: "#f3f5f8", display: "grid", placeItems: "center", padding: 16, overflowY: "auto" }}>
      <form onSubmit={submit} style={{ background: "#fff", padding: 24, borderRadius: 10, width: "100%", maxWidth: 400, display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0 }}>{need.must_change ? "Set a new password" : "Privacy consent"}</h2>
        {need.must_change && (
          <>
            <input type="password" placeholder="New password (min 8)" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <input type="password" placeholder="Confirm password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </>
        )}
        {need.needs_consent && (
          <label>
            <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} />{" "}
            I agree to the processing of my personal data as described in the <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.
          </label>
        )}
        {err && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{err}</p>}
        <button type="submit">Continue</button>
        <button type="button" onClick={async () => { await supabase.auth.signOut(); window.location.reload(); }}>Sign out</button>
      </form>
    </div>
  );
}
