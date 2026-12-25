"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { couponLabel } from "@/lib/coupons";
import { confirmDialog } from "@/lib/confirmDialog";

// Super Admin: percent-off promo codes with a start/end date, a rupee cap and one use per tenant.
const CAP_OPTIONS = [
  { value: "", label: "No cap" },
  { value: "2000", label: "₹2,000" },
  { value: "5000", label: "₹5,000" },
  { value: "10000", label: "₹10,000" },
  { value: "15000", label: "₹15,000" },
  { value: "20000", label: "₹20,000" },
  { value: "25000", label: "₹25,000" },
  { value: "50000", label: "₹50,000" },
];

const todayIst = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

const EMPTY = () => ({
  code: "",
  value: "10",
  max_discount_rupees: "5000",
  valid_from: todayIst(),
  valid_till: "",
  max_uses: "",
  one_per_tenant: true,
  tenant_id: "",
  show_in_banner: true,
  description: "",
});

function fmtDay(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function statusOf(c, nowMs) {
  if (!c.active) return { label: "Off", cls: "cp-st-off" };
  if (c.valid_from && new Date(c.valid_from).getTime() > nowMs) return { label: "Scheduled", cls: "cp-st-soon" };
  if (c.valid_till && new Date(c.valid_till).getTime() < nowMs) return { label: "Expired", cls: "cp-st-off" };
  if (c.max_uses != null && c.used_count >= c.max_uses) return { label: "Fully used", cls: "cp-st-off" };
  return { label: "Live", cls: "cp-st-live" };
}

export default function CouponsTab({ session, isSuperAdmin, tenants = [], onNotify }) {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const headers = useCallback(
    () => ({ "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` }),
    [session?.access_token]
  );

  const load = useCallback(async () => {
    if (!isSuperAdmin || !session?.access_token) return;
    setBusy(true);
    const res = await safeJsonFetch("/api/coupons", { cache: "no-store", headers: headers() });
    if (res.ok) {
      setCoupons(res.data.coupons || []);
      setError("");
    } else {
      setError(res.data?.error || "Could not load coupons.");
    }
    setBusy(false);
  }, [isSuperAdmin, session?.access_token, headers]);

  useEffect(() => {
    load();
  }, [load]);

  // Tell the banner to re-read after any change made here.
  useEffect(() => {
    window.dispatchEvent(new Event("coupons:changed"));
  }, [coupons]);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  async function create(e) {
    e.preventDefault();
    if (!form.valid_till) {
      setError("Please choose the end date.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await safeJsonFetch("/api/coupons", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ ...form, value: Number(form.value) }),
    });
    if (res.ok) {
      onNotify?.(`Coupon ${res.data.coupon?.code || ""} created.`);
      setForm(EMPTY());
      await load();
    } else {
      setError(res.data?.error || "Could not create the coupon.");
    }
    setBusy(false);
  }

  async function toggle(c) {
    setBusy(true);
    const res = await safeJsonFetch("/api/coupons", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ id: c.id, active: !c.active }),
    });
    if (!res.ok) setError(res.data?.error || "Could not update the coupon.");
    await load();
  }

  async function toggleBanner(c) {
    setBusy(true);
    const res = await safeJsonFetch("/api/coupons", {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ id: c.id, show_in_banner: !c.show_in_banner }),
    });
    if (!res.ok) setError(res.data?.error || "Could not update the coupon.");
    await load();
  }

  async function remove(c) {
    if (!(await confirmDialog(`Delete coupon ${c.code}?`))) return;
    setBusy(true);
    const res = await safeJsonFetch(`/api/coupons?id=${encodeURIComponent(c.id)}`, { method: "DELETE", headers: headers() });
    if (!res.ok) setError(res.data?.error || "Could not delete the coupon.");
    await load();
  }

  const nowMs = useMemo(() => Date.now(), [coupons]);

  if (!isSuperAdmin) return null;

  return (
    <div className="s8-card-17">
      <h3 className="s8-heading-8">Coupons — Super Admin Only</h3>
      <p className="s8-text">
        Tenants type the code on the payment request form. The discount is worked out automatically, only between the start and end
        date (end of that day, India time), is limited by the rupee cap, and each tenant can use a code once. A declined payment gives the use back.
      </p>

      {error && <div className="s8-text-36">{error}</div>}

      <form onSubmit={create} autoComplete="off" className="cp-form">
        <label className="cp-field">
          Coupon code
          <input className="s8-control-22" value={form.code} disabled={busy} maxLength={32} placeholder="e.g. NEWYEAR20"
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))} required />
        </label>
        <label className="cp-field">
          Discount %
          <input className="s8-control-22" type="number" min="1" max="100" step="1" value={form.value} disabled={busy}
            onChange={(e) => set("value", e.target.value)} required />
        </label>
        <label className="cp-field">
          Maximum discount
          <select className="s8-control-22" value={form.max_discount_rupees} disabled={busy} onChange={(e) => set("max_discount_rupees", e.target.value)}>
            {CAP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="cp-field">
          Starts on
          <input className="s8-control-22" type="date" value={form.valid_from} disabled={busy} onChange={(e) => set("valid_from", e.target.value)} required />
        </label>
        <label className="cp-field">
          Ends on
          <input className="s8-control-22" type="date" min={form.valid_from || undefined} value={form.valid_till} disabled={busy}
            onChange={(e) => set("valid_till", e.target.value)} required />
        </label>
        <label className="cp-field">
          Total uses limit (optional)
          <input className="s8-control-22" type="number" min="1" step="1" value={form.max_uses} disabled={busy} placeholder="Unlimited"
            onChange={(e) => set("max_uses", e.target.value)} />
        </label>
        <label className="cp-field">
          Offer for
          <select className="s8-control-22" value={form.tenant_id} disabled={busy} onChange={(e) => set("tenant_id", e.target.value)}>
            <option value="">Any tenant</option>
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="cp-check cp-wide">
          <input type="checkbox" checked={form.show_in_banner} disabled={busy} onChange={(e) => set("show_in_banner", e.target.checked)} />
          Show to tenants (banner and payment form). "Any tenant" codes also show on the public website. Untick for private codes.
        </label>
        <label className="cp-field cp-wide">
          Note (optional, only you see it)
          <input className="s8-control-22" value={form.description} disabled={busy} maxLength={200} onChange={(e) => set("description", e.target.value)} />
        </label>
        <label className="cp-check cp-wide">
          <input type="checkbox" checked={form.one_per_tenant} disabled={busy} onChange={(e) => set("one_per_tenant", e.target.checked)} />
          One use per tenant (recommended)
        </label>
        <div className="cp-wide">
          <button type="submit" disabled={busy} className="s8-btn-35">
            {busy ? "Saving..." : "Create coupon"}
          </button>
        </div>
      </form>

      <h4 className="s8-heading-5 cp-list-title">All coupons ({coupons.length})</h4>
      <div className="cp-scroll">
        <table className="s8-table-2">
          <thead>
            <tr className="s8-thead-2">
              <th className="s8-cell-7">Code</th>
              <th className="s8-cell-7">Offer</th>
              <th className="s8-cell-7">Valid</th>
              <th className="s8-cell-7">Used</th>
              <th className="s8-cell-7">Per tenant</th>
              <th className="s8-cell-7">Status</th>
              <th className="s8-cell-7">Action</th>
            </tr>
          </thead>
          <tbody>
            {coupons.length === 0 && (
              <tr>
                <td colSpan={7} className="s8-cell-8">{busy ? "Loading…" : "No coupons yet."}</td>
              </tr>
            )}
            {coupons.map((c) => {
              const st = statusOf(c, nowMs);
              return (
                <tr key={c.id} className="s8-thead-5">
                  <td className="s8-cell-7"><b>{c.code}</b><div className="cp-sub">{c.tenant_id ? `Only ${c.tenant_name || "one tenant"}` : "Any tenant"}{c.show_in_banner ? ", shown to tenants" : ""}</div>{c.description ? <div className="cp-sub">{c.description}</div> : null}</td>
                  <td className="s8-cell-7">{couponLabel(c)}</td>
                  <td className="s8-cell-7">{fmtDay(c.valid_from)} → {fmtDay(c.valid_till)}</td>
                  <td className="s8-cell-7">{c.used_count}{c.max_uses != null ? ` / ${c.max_uses}` : ""}</td>
                  <td className="s8-cell-7">{c.one_per_tenant ? "Once" : "Unlimited"}</td>
                  <td className="s8-cell-7"><span className={`cp-st ${st.cls}`}>{st.label}</span></td>
                  <td className="s8-cell-7">
                    <div className="s8-row-12">
                      <button type="button" disabled={busy} className="s8-btn-29" onClick={() => toggle(c)}>
                        {c.active ? "Switch off" : "Switch on"}
                      </button>
                      <button type="button" disabled={busy} className="s8-btn-29" onClick={() => toggleBanner(c)}>
                        {c.show_in_banner ? "Hide from tenants" : "Show to tenants"}
                      </button>
                      {c.used_count === 0 && (
                        <button type="button" disabled={busy} className="s8-btn-27" onClick={() => remove(c)}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
