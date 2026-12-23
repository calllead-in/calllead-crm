"use client";
import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

const FIELDS = [
  ["billing_contact_name", "Billing contact name"], ["billing_email", "Billing email"], ["billing_phone", "Billing mobile (10 digits)"],
  ["billing_address", "Address"], ["billing_city", "City"], ["billing_state", "State"], ["billing_pincode", "PIN code"],
  ["business_type", "Business type"], ["cin_udyam", "CIN / Udyam number (optional)"], ["signatory_name", "Authorised signatory (optional)"],
];

export default function BillingDetailsForm({ session, tenantId }) {
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState("");
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` };

  useEffect(() => {
    let live = true;
    setForm({});
    setMsg("");
    safeJsonFetch(`/api/billing/profile?tenant_id=${tenantId || ""}`, { headers, cache: "no-store" })
      .then((r) => live && (r.ok ? setForm(r.data.details) : setMsg(r.data?.error || "Could not load.")));
    return () => { live = false; };
  }, [tenantId, session?.access_token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    const r = await safeJsonFetch("/api/billing/profile", { method: "PUT", headers, body: JSON.stringify({ ...form, tenant_id: tenantId }) });
    setMsg(r.ok ? "Billing details saved." : r.data?.error || "Could not save.");
  }

  return (
    <form onSubmit={save} style={{ borderTop: "1px solid var(--cl-line)", marginTop: 16, paddingTop: 12 }}>
      <h3 style={{ margin: "0 0 4px" }}>Billing details</h3>
      <p style={{ margin: "0 0 10px", fontSize: 13 }}>Printed on your payment receipts. Empty fields are not shown.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        {FIELDS.map(([key, label]) => (
          <label key={key} style={{ fontSize: 12, fontWeight: 600 }}>
            {label}
            <input value={form[key] || ""} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} style={{ width: "100%", marginTop: 4 }} />
          </label>
        ))}
      </div>
      <button type="submit" style={{ marginTop: 10 }}>Save billing details</button>
      {msg && <span role="status" style={{ marginLeft: 10 }}>{msg}</span>}
    </form>
  );
}
