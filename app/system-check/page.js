"use client";
 
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const COLOR = { ok: "#15803d", warn: "#b45309", fail: "#b91c1c" };
const ICON = { ok: "OK", warn: "CHECK", fail: "FAIL" };

// Super admin: sign in at /portal first, then open /system-check and press "Run checks".
export default function SystemCheck() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState("");
  const [mail, setMail] = useState("");

  async function token() {
    const { data: s } = await supabase.auth.getSession();
    return s?.session?.access_token || "";
  }

  async function run() {
    setBusy(true); setMsg(""); setData(null);
    const t = await token();
    if (!t) { setBusy(false); setMsg("You are not signed in. Sign in at /portal as super admin, then come back here."); return; }
    const res = await fetch("/api/admin/system-check", { headers: { Authorization: `Bearer ${t}` }, cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(j.error || "Could not run the checks.");
    setData(j);
  }

  async function sendMail() {
    setMail("Sending...");
    const t = await token();
    const res = await fetch("/api/admin/system-check", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ to }),
    });
    const j = await res.json().catch(() => ({}));
    setMail(res.ok ? `Sent to ${to}. Check the inbox and spam folder.` : `Failed: ${j.error || j.reason || "unknown error"}`);
  }

  const groups = data ? [...new Set(data.checks.map((c) => c.group))] : [];
  return (
    <div style={{ maxWidth: 860, margin: "24px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <h1>System check</h1>
      <p>Checks settings, database tables, email and push. No secret is shown.</p>
      <button onClick={run} disabled={busy} style={{ padding: "8px 16px" }}>{busy ? "Checking..." : "Run checks"}</button>
      {msg && <p style={{ color: COLOR.fail }}>{msg}</p>}
      {data && (
        <>
          <p><strong>{data.failed ? `${data.failed} problem(s)` : "No problems"}</strong>{data.warned ? `, ${data.warned} to review` : ""} - {new Date(data.at).toLocaleString()}</p>
          {groups.map((g) => (
            <div key={g} style={{ margin: "14px 0" }}>
              <h3 style={{ margin: "0 0 4px" }}>{g}</h3>
              {data.checks.filter((c) => c.group === g).map((c, i) => (
                <div key={i} style={{ display: "flex", gap: 10, padding: "4px 0", borderBottom: "1px solid #e2e8f0", fontSize: 14 }}>
                  <span style={{ width: 56, fontWeight: 700, color: COLOR[c.status] }}>{ICON[c.status]}</span>
                  <span style={{ flex: 1 }}>{c.name}</span>
                  <span style={{ flex: 1, color: "#475569" }}>{c.detail}{c.ms ? ` (${c.ms} ms)` : ""}</span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
      <h3 style={{ marginTop: 28 }}>Send a test email</h3>
      <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="your@email.com" style={{ padding: 8, width: 260 }} />{" "}
      <button onClick={sendMail} disabled={!to} style={{ padding: "8px 16px" }}>Send test email</button>
      {mail && <p>{mail}</p>}
    </div>
  );
}
