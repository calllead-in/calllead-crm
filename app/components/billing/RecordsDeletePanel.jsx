"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { DEFAULT_DATE_FILTER, isoBounds } from "@/lib/billingRecords";

// SUPER ADMIN ONLY (the server enforces it too). Deletes old, closed records by date range / status,
// optionally with their attached files. Pending payments can never be deleted.
// type: "payments" | "activity_logs"
export default function RecordsDeletePanel({ type, token, tenants = [], lockedTenantId = "", onBackup, onDone, onNotify }) {
  const [open, setOpen] = useState(false);
  // "" = nothing chosen yet, "all" = every tenant. Inside a tenant it is fixed to that tenant.
  const [picked, setPicked] = useState("");
  const [freeCoupons, setFreeCoupons] = useState(false);
  const tenant = lockedTenantId || picked;
  const tenantId = tenant === "all" ? "" : tenant;
  const tenantName = tenant === "all" ? "ALL tenants" : tenants.find((t) => String(t.id) === tenant)?.name || "the selected tenant";
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("closed");
  const [withFiles, setWithFiles] = useState(true);
  const [count, setCount] = useState(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const label = type === "payments" ? "payment records" : "activity logs";
  useEffect(() => { setCount(null); setTyped(""); setMsg(""); }, [tenant]);

  const body = (action) => {
    const b = isoBounds({ ...DEFAULT_DATE_FILTER, mode: "range", from, to });
    return JSON.stringify({ action, type, from: b.from, to: b.to, status, delete_files: withFiles, tenant_id: tenantId || undefined, all_tenants: tenant === "all", free_coupons: freeCoupons, confirm: typed.trim() });
  };
  const call = async (action) => {
    const res = await safeJsonFetch("/api/billing/records", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body(action),
    });
    return res;
  };

  async function preview() {
    setBusy(true); setMsg(""); setCount(null); setTyped("");
    const res = await call("count");
    setBusy(false);
    if (!res.ok) return setMsg(res.data?.error || "Could not count the records.");
    setCount(res.data.count);
    if (!res.data.count) setMsg("No records match this filter.");
  }

  async function remove() {
    setBusy(true); setMsg("");
    const res = await call("delete");
    setBusy(false);
    if (!res.ok) return setMsg(res.data?.error || "Delete failed.");
    onNotify?.(`Deleted ${res.data.deleted} ${label}${res.data.files_deleted ? ` and ${res.data.files_deleted} file(s)` : ""}.`);
    setMsg(`Deleted ${res.data.deleted} ${label}.`);
    setCount(null); setTyped("");
    onDone?.();
  }

  const need = count ? `DELETE ${count}` : "";
  const field = { padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 13 };

  if (!open) {
    return (
      <div style={{ marginTop: 12 }}>
        <button type="button" className="cp-btn" style={{ color: "#b91c1c", borderColor: "#fecaca" }} onClick={() => setOpen(true)}>
          Delete old {label} (Super Admin)
        </button>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 12, border: "1px solid #fecaca", background: "#fef2f2", borderRadius: 10, padding: 12, display: "grid", gap: 8, fontSize: 13 }}>
      <strong>Delete old {label} (Super Admin only, cannot be undone)</strong>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {lockedTenantId ? (
          <span>Tenant: <strong>{tenantName}</strong></span>
        ) : (
          <label>Tenant <select value={picked} onChange={(e) => setPicked(e.target.value)} style={field}>
            <option value="">Choose a tenant</option>
            {tenants.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
            <option value="all">All tenants</option>
          </select></label>
        )}
        <label>From <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setCount(null); }} style={field} /></label>
        <label>To <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setCount(null); }} style={field} /></label>
        {type === "payments" && (
          <select value={status} onChange={(e) => { setStatus(e.target.value); setCount(null); }} style={field}>
            <option value="closed">Approved + rejected</option>
            <option value="paid">Approved / paid only</option>
            <option value="rejected">Rejected only</option>
          </select>
        )}
        {type === "payments" && (
          <label><input type="checkbox" checked={withFiles} onChange={(e) => setWithFiles(e.target.checked)} /> also delete attached files</label>
        )}
        {type === "payments" && (
          <label><input type="checkbox" checked={freeCoupons} onChange={(e) => setFreeCoupons(e.target.checked)} /> allow their coupons to be used again (test payments)</label>
        )}
      </div>
      <div style={{ color: "#7f1d1d" }}>
        {type === "payments"
          ? "Pending payments are never deleted. Licences already granted stay as they are. Set a To date (for example 31 Dec last year)."
          : "Set a To date (for example 31 Dec last year); logs from that date back are removed."}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="cp-btn" disabled={busy || !tenant || (!from && !to)} onClick={preview}>Count matching records</button>
        {onBackup && <button type="button" className="cp-btn" disabled={busy || !tenant || (!from && !to)} onClick={() => onBackup({ from, to, status, tenantId })}>Download backup first</button>}
        <button type="button" className="cp-btn" onClick={() => { setOpen(false); setCount(null); setMsg(""); }}>Close</button>
      </div>
      {count > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <strong>{count} record(s) of {tenantName} will be deleted.</strong> Type <code>{need}</code> to confirm:
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={need} style={{ ...field, width: 150 }} />
          <button type="button" className="cp-btn" disabled={busy || typed.trim() !== need} style={{ color: "#b91c1c", borderColor: "#fecaca" }} onClick={remove}>
            {busy ? "Deleting…" : "Delete permanently"}
          </button>
        </div>
      )}
      {msg && <div>{msg}</div>}
    </div>
  );
}
