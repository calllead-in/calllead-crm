"use client";
import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

export default function UserAccessPanel({ session }) {
  const [data, setData] = useState({ users: [], tenants: [] });
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState(null);
  const [password, setPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [tenantId, setTenantId] = useState("");
  const [days, setDays] = useState("");
  const [msg, setMsg] = useState("");

  const call = useCallback((url, options = {}) => safeJsonFetch(url, {
    cache: "no-store", ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
  }), [session?.access_token]);

  const load = useCallback(async (q = "") => {
    const r = await call(`/api/auth/unlock?q=${encodeURIComponent(q)}`);
    if (r.ok) setData(r.data);
    else setMsg(r.data?.error || "Could not load users.");
  }, [call]);
  useEffect(() => { load(); }, [load]);

  const tenant = data.tenants.find((t) => t.id === tenantId) || (data.tenants.length === 1 ? data.tenants[0] : null);

  async function reactivate(e) {
    e.preventDefault();
    const r = await call("/api/auth/unlock", { method: "POST", body: JSON.stringify({ user_id: edit.id, password, must_change: mustChange }) });
    setMsg(r.ok ? `${edit.full_name} is active. Give them the new password.` : r.data?.error || "Failed.");
    if (r.ok) { setEdit(null); setPassword(""); load(search); }
  }
  async function saveDays() {
    const r = await call("/api/auth/unlock", { method: "PUT", body: JSON.stringify({ tenant_id: tenant?.id, days: Number(days) }) });
    setMsg(r.ok ? "Saved." : r.data?.error || "Failed.");
    if (r.ok) { setDays(""); load(search); }
  }

  const row = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "8px 0" };
  return (
    <details style={{ background: "#fff", border: "1px solid var(--cl-line)", borderRadius: 8, padding: 12, margin: "12px 0" }}>
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>User access: blocked and inactive users</summary>
      <form style={row} onSubmit={(e) => { e.preventDefault(); load(search); }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search any user by name or email" />
        <button type="submit">Search</button>
      </form>
      <div style={row}>
        {data.tenants.length > 1 && (
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
            <option value="">Choose tenant</option>
            {data.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <span>Inactive after {tenant ? tenant.inactive_after_days : "…"} days (0 = off)</span>
        <input type="number" min="0" max="365" value={days} onChange={(e) => setDays(e.target.value)} placeholder="New value" style={{ width: 100 }} />
        <button type="button" disabled={!tenant || days === ""} onClick={saveDays}>Save</button>
      </div>
      {msg && <p role="status">{msg}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead><tr><th>Name</th><th>Email</th><th>Tenant</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}</td><td>{u.email}</td><td>{u.tenant_name}</td><td>{u.status}</td>
                <td><button type="button" onClick={() => { setEdit(u); setPassword(""); }}>Set password and activate</button></td>
              </tr>
            ))}
            {!data.users.length && <tr><td colSpan={5}>No blocked or inactive users.</td></tr>}
          </tbody>
        </table>
      </div>
      {edit && (
        <form style={row} onSubmit={reactivate}>
          <b>{edit.email}</b>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (min 8)" minLength={8} required autoComplete="new-password" />
          <label><input type="checkbox" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} /> Ask to change password at next login</label>
          <button type="submit">Activate</button>
          <button type="button" onClick={() => setEdit(null)}>Cancel</button>
        </form>
      )}
    </details>
  );
}
