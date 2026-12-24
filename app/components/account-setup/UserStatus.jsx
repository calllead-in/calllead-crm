"use client";
import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

const OPTIONS = [["active", "Active"], ["change_password", "Active + change password"], ["blocked", "Blocked"], ["inactive", "Inactive"]];

// Statuses of one tenant's users, and the dormant account setting.
export function useUserStatus(session, tenantId, onNotify) {
  const [data, setData] = useState({ statuses: {}, inactive_after_days: null });
  const call = useCallback((url, options = {}) => safeJsonFetch(url, {
    cache: "no-store", ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
  }), [session?.access_token]);

  const load = useCallback(async () => {
    if (!tenantId) return;
    const r = await call(`/api/auth/unlock?tenant_id=${encodeURIComponent(tenantId)}`);
    if (r.ok) setData(r.data);
    else onNotify?.(r.data?.error || "Could not load user status.");
  }, [call, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setData({ statuses: {}, inactive_after_days: null });
    load();
  }, [load]);

  async function send(method, body, done) {
    const r = await call("/api/auth/unlock", { method, body: JSON.stringify(body) });
    onNotify?.(r.ok ? done : r.data?.error || "Could not save.");
    if (r.ok) await load();
    return r.ok;
  }

  return {
    statuses: data.statuses || {},
    days: data.inactive_after_days,
    reload: load,
    setStatus: (userId, status, password) => send("POST", { user_id: userId, status, password }, "User status saved."),
    saveDays: (days) => send("PUT", { tenant_id: tenantId, days: Number(days) }, "Dormant account limit saved."),
  };
}

export function UserStatusSelect({ userId, access }) {
  const current = access.statuses[userId];
  const [pending, setPending] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function apply(status, pw) {
    setBusy(true);
    const ok = await access.setStatus(userId, status, pw);
    setBusy(false);
    if (ok) { setPending(""); setPassword(""); }
  }

  if (!current) return <span>…</span>;
  return (
    <div>
      <select
        aria-label="User status"
        className="s8-control-10"
        value={pending || current}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.value;
          setPassword("");
          // Activating a blocked user needs a new password first.
          if (current === "blocked" && (next === "active" || next === "change_password")) setPending(next);
          else { setPending(""); if (next !== current) apply(next); }
        }}
      >
        {OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {pending && (
        <div className="s8-row-6">
          <input aria-label="New password (min 8)" type="password" autoComplete="new-password" placeholder="New password (min 8)" value={password}
            onChange={(e) => setPassword(e.target.value)} className="s8-control-12" />
          <button type="button" className="s8-btn-16" disabled={busy || password.length < 8} onClick={() => apply(pending, password)}>Activate</button>
          <button type="button" className="s8-btn-12" onClick={() => setPending("")}>Cancel</button>
        </div>
      )}
    </div>
  );
}

export function InactiveDaysSetting({ access }) {
  const [value, setValue] = useState("");
  return (
    <form className="dd-form" onSubmit={async (e) => { e.preventDefault(); if (await access.saveDays(value)) setValue(""); }}>
      <label className="dd-row">
        Deactivate after
        <input type="number" min="0" max="365" required value={value} onChange={(e) => setValue(e.target.value)}
          placeholder={access.days ?? "…"} aria-label="Deactivate after days" className="dd-input" />
        days idle
      </label>
      <button type="submit" className="s8-btn-3">Save</button>
      <span className="dd-help">Now: {access.days ?? "…"} (0 = off). Agents, team leaders and supervisors only.</span>
    </form>
  );
}
