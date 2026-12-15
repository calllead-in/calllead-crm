"use client";

// Tenant picker for Super Admin and NOC. Everything below it (Account Setup,
// Reports, Campaigns, Prospects, Follow-Ups, Dialer) shows only this tenant,
// exactly as that tenant's admin would see it.
export default function TenantScopeBar({ tenants = [], value = "", onChange, busy = false }) {
  const list = Array.isArray(tenants) ? tenants : [];
  const current = list.find((t) => String(t.id) === String(value));
  return (
    <div className="s2c-scope">
      <span className="s2c-scope-title">Viewing tenant</span>
      {list.length === 0 ? (
        <span className="s2c-scope-note">
          No tenants yet. Create one under Platform Setup → Tenants &amp; Licenses.
        </span>
      ) : (
        <select
          className="s2c-scope-select"
          value={value}
          disabled={busy}
          onChange={(e) => onChange?.(e.target.value)}
          aria-label="Select tenant"
        >
          {list.map((t) => (
            <option key={t.id} value={t.id}>
              {t.numeric_id ? `#${t.numeric_id} ` : ""}
              {t.name}
            </option>
          ))}
        </select>
      )}
      {busy && <span className="s2c-scope-note">Loading tenant…</span>}
      {current && !busy && (
        <span className="s2c-scope-note">
          All screens below show data for <strong>{current.name}</strong> only.
        </span>
      )}
    </div>
  );
}"use client";

// Tenant picker for Super Admin and NOC. Everything below it (Account Setup,
// Reports, Campaigns, Prospects, Follow-Ups, Dialer) shows only this tenant,
// exactly as that tenant's admin would see it.
export default function TenantScopeBar({ tenants = [], value = "", onChange, busy = false }) {
  const list = Array.isArray(tenants) ? tenants : [];
  const current = list.find((t) => String(t.id) === String(value));
  return (
    <div className="s2c-scope">
      <span className="s2c-scope-title">Viewing tenant</span>
      {list.length === 0 ? (
        <span className="s2c-scope-note">
          No tenants yet. Create one under Platform Setup → Tenants &amp; Licenses.
        </span>
      ) : (
        <select
          className="s2c-scope-select"
          value={value}
          disabled={busy}
          onChange={(e) => onChange?.(e.target.value)}
          aria-label="Select tenant"
        >
          {list.map((t) => (
            <option key={t.id} value={t.id}>
              {t.numeric_id ? `#${t.numeric_id} ` : ""}
              {t.name}
            </option>
          ))}
        </select>
      )}
      {busy && <span className="s2c-scope-note">Loading tenant…</span>}
      {current && !busy && (
        <span className="s2c-scope-note">
          All screens below show data for <strong>{current.name}</strong> only.
        </span>
      )}
    </div>
  );
}
