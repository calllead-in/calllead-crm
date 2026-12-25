"use client";

import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { BRAND, LOGO_PLACES, DEFAULT_LOGO_PLACES, normalizeLogoPlaces } from "@/lib/brand";

// Super Admin: the "seller" details printed on receipts, emails and the public pages.
// A blank box means "use the Vercel env variable" (shown under the box).
const FIELDS = [
  { key: "name", label: "Company name", env: "COMPANY_NAME" },
  { key: "proprietor", label: "Proprietor", env: "COMPANY_PROPRIETOR" },
  { key: "address", label: "Address", env: "COMPANY_ADDRESS", wide: true },
  { key: "gstin", label: "GSTIN", env: "COMPANY_GSTIN" },
  { key: "pan", label: "PAN", env: "COMPANY_PAN" },
  { key: "email", label: "Support email", env: "COMPANY_EMAIL" },
  { key: "billing_email", label: "Billing email", env: "COMPANY_BILLING_EMAIL" },
  { key: "sales_email", label: "Payments email", env: "COMPANY_SALES_EMAIL" },
  { key: "admin_alert_email", label: "New sign-up alerts to", env: "ADMIN_ALERT_EMAIL" },
  { key: "phone", label: "Phone", env: "COMPANY_PHONE" },
  { key: "website", label: "Website", env: "COMPANY_WEBSITE" },
];

export default function CompanyDetailsTab({ session, isSuperAdmin, onNotify }) {
  const [form, setForm] = useState({});
  const [envDefaults, setEnvDefaults] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [logoPlaces, setLogoPlaces] = useState(DEFAULT_LOGO_PLACES);

  const headers = useCallback(
    () => ({ "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` }),
    [session?.access_token]
  );

  const load = useCallback(async () => {
    if (!isSuperAdmin || !session?.access_token) return;
    setBusy(true);
    setError("");
    const res = await safeJsonFetch("/api/settings/company", { cache: "no-store", headers: headers() });
    if (res.ok) {
      setForm(res.data.saved || {});
      setEnvDefaults(res.data.env_defaults || {});
      setLogoPlaces(normalizeLogoPlaces(res.data.logo_places));
    } else {
      setError(res.data?.error || "Could not load company details.");
    }
    setBusy(false);
  }, [isSuperAdmin, session?.access_token, headers]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const res = await safeJsonFetch("/api/settings/company", { method: "PUT", headers: headers(), body: JSON.stringify({ ...form, logo_places: logoPlaces }) });
    if (res.ok) {
      setForm(res.data.saved || {});
      setLogoPlaces(normalizeLogoPlaces(res.data.logo_places));
      if (res.data.warning) setError(res.data.warning);
      onNotify?.("Company details saved. New receipts, emails and pages use them now.");
    } else {
      setError(res.data?.error || "Could not save company details.");
    }
    setBusy(false);
  }

  if (!isSuperAdmin) return null;

  return (
    <div className="s8-card-17">
      <h3 className="s8-heading-8">Company Details — Super Admin Only</h3>
      <p className="s8-text">
        Printed on payment receipts, billing emails and the public Contact page / footer. Leave a box empty to use the
        Vercel environment variable shown under it. Your PAN and GSTIN appear on receipts only, never on public pages.
      </p>

      {error && <div className="s8-text-36">{error}</div>}

      <form onSubmit={save} autoComplete="off">
        <div className="ix-90">
          {FIELDS.map((f) => (
            <label key={f.key} style={{ display: "block", gridColumn: f.wide ? "1 / -1" : undefined, fontSize: 12, fontWeight: 600 }}>
              {f.label}
              <input
                type="text"
                name={`company_${f.key}`}
                value={form[f.key] || ""}
                disabled={busy}
                maxLength={f.wide ? 300 : 160}
                onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                placeholder={envDefaults[f.key] ? `Default: ${envDefaults[f.key]}` : `Not set (${f.env})`}
                className="s8-control-22 ix-91"
              />
              <span className="ix-92">
                {form[f.key] ? "Saved here — overrides " : "Using "}
                {f.env}
                {envDefaults[f.key] ? "" : " (empty)"}
              </span>
            </label>
          ))}
        </div>
        <div className="ix-93">
          <div className="ix-94">Logo</div>
          <p className="s8-text ix-95">
            Choose where the {BRAND.product} logo is shown. Switch a place off to show the plain text name instead.
          </p>
          <div className="ix-96">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src={BRAND.logos.web} alt={`${BRAND.product} logo`} className="ix-97" />
            <div className="ix-98">
              {LOGO_PLACES.map((pl) => (
                <label key={pl.key} title={pl.hint} className="ix-99">
                  <input
                    type="checkbox"
                    checked={Boolean(logoPlaces[pl.key])}
                    disabled={busy}
                    onChange={(e) => setLogoPlaces((p) => ({ ...p, [pl.key]: e.target.checked }))}
                  />
                  {pl.label}
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="ix-100">
          <button type="submit" disabled={busy} className="s8-btn-35">
            {busy ? "Saving..." : "Save Company Details"}
          </button>
          <button type="button" disabled={busy} onClick={load} className="s8-btn-36">
            Discard changes
          </button>
        </div>
      </form>
    </div>
  );
}
