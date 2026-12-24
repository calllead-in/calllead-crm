"use client";

import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

const WHEN = { daily: "Daily (yesterday)", weekly: "Monday (last 7 days)", monthly: "1st (last month)" };
const sentAt = (v) => (v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Never");

// Reports mailed by the server, so they arrive even when nobody is logged in. Admins only.
export default function EmailSchedules({ session, tenantId, defaultEmail = "" }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: "", frequency: "daily", time_ist: "08:00", recipients: defaultEmail });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", error: false });
  const token = session?.access_token;
  const url = `/api/reports/schedules${tenantId ? `?tenant_id=${tenantId}` : ""}`;

  const call = useCallback(
    (method, body) =>
      safeJsonFetch(url, {
        method,
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }).catch(() => ({ ok: false })),
    [url, token]
  );

  const load = useCallback(async () => {
    const r = await call("GET");
    if (r.ok) setList(r.data?.schedules || []);
    else setMsg({ text: r.data?.error || "Could not load email schedules.", error: true });
  }, [call]);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  const act = async (method, body, done) => {
    setBusy(true);
    setMsg({ text: "", error: false });
    const r = await call(method, body);
    setMsg(r.ok ? { text: done, error: false } : { text: r.data?.error || "Something went wrong.", error: true });
    await load();
    setBusy(false);
    return r.ok;
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="ar-card es-card">
      <div>
        <strong>Email reports automatically</strong>
        <div className="ar-note">Sent by the server, even when nobody is logged in. Excel file with agent summary and call details.</div>
      </div>

      <form className="es-form" onSubmit={async (e) => { e.preventDefault(); if (await act("POST", form, "Email schedule saved.")) setForm((f) => ({ ...f, name: "" })); }}>
        <input aria-label="Report name" placeholder="Report name" maxLength={80} value={form.name} onChange={set("name")} className="rpt-control-3" />
        <input aria-label="Send to email" placeholder="admin@company.com" required value={form.recipients} onChange={set("recipients")} className="rpt-control-3" />
        <select aria-label="How often" value={form.frequency} onChange={set("frequency")} className="rpt-control">
          {Object.entries(WHEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input aria-label="Send time (IST)" type="time" required value={form.time_ist} onChange={set("time_ist")} className="rpt-control-2" />
        <button type="submit" className="rpt-btn-blue-2" disabled={busy}>Save email schedule</button>
      </form>

      {msg.text && <div className={msg.error ? "ar-error" : "ar-note"} role="status">{msg.text}</div>}

      {list.length > 0 && (
        <div className="ar-wrap">
          <table className="ar-table">
            <thead>
              <tr><th>Report</th><th>Send to</th><th>When (IST)</th><th>Last sent</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}{!s.active && " (paused)"}{s.last_error && <div className="ar-error es-err">{s.last_error}</div>}</td>
                  <td>{s.recipients.join(", ")}</td>
                  <td>{WHEN[s.frequency]} {s.time_ist}</td>
                  <td>{sentAt(s.last_sent_at)}</td>
                  <td>
                    <div className="es-actions">
                      <button type="button" className="rpt-btn-white" disabled={busy} onClick={() => act("PATCH", { id: s.id, send_now: true }, "Report emailed.")}>Send now</button>
                      <button type="button" className="rpt-btn-white" disabled={busy} onClick={() => act("PATCH", { id: s.id, active: !s.active }, s.active ? "Paused." : "Resumed.")}>{s.active ? "Pause" : "Resume"}</button>
                      <button type="button" className="rpt-btn-white" disabled={busy} onClick={() => window.confirm(`Delete "${s.name}"?`) && act("DELETE", { id: s.id }, "Deleted.")}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
