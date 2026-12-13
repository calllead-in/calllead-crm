"use client";

// Tenant picker for Super Admin and NOC. Everything below it (Account Setup,
// Reports, Campaigns, Prospects, Follow-Ups, Dialer) shows only this tenant,
// exactly as that tenant's admin would see it.
export default function TenantScopeBar({ tenants = [], value = "", onChange, busy = false }) {
  const list = Array.isArray(tenants) ? tenants : [];
  const current = list.find((t) => String(t.id) === String(value));
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        flexWrap: "wrap",
        padding: "10px 14px",
        marginBottom: 14,
        border: "1px solid #c7d2fe",
        borderRadius: 10,
        background: "#eef2ff",
      }}
    >
      <span style={{ fontSize: 13, fontWeight: 700, color: "#3730a3" }}>
        Viewing tenant
      </span>
      {list.length === 0 ? (
        <span style={{ fontSize: 13, color: "#475569" }}>
          No tenants yet. Create one under Platform Setup → Tenants &amp; Licenses.
        </span>
      ) : (
        <select
          value={value}
          disabled={busy}
          onChange={(e) => onChange?.(e.target.value)}
          style={{
            padding: "7px 10px",
            borderRadius: 8,
            border: "1px solid #a5b4fc",
            background: "#ffffff",
            fontSize: 13,
            fontWeight: 600,
            minWidth: 240,
          }}
        >
          {list.map((t) => (
            <option key={t.id} value={t.id}>
              {t.numeric_id ? `#${t.numeric_id} ` : ""}
              {t.name}
            </option>
          ))}
        </select>
      )}
      {busy && <span style={{ fontSize: 12, color: "#475569" }}>Loading tenant…</span>}
      {current && !busy && (
        <span style={{ fontSize: 12, color: "#475569" }}>
          All screens below show data for <strong>{current.name}</strong> only.
        </span>
      )}
    </div>
  );
}
