"use client";

import { useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  ALL_WORKSPACE_TABS,
  ROLE_DEFAULT_TABS,
  resolveVisibleTabsForProfile,
} from "@/app/portal/page";
import {
  GLOBAL_STAFF_ROLES,
  GRANULAR_PERMISSIONS,
  resolveGranularPermissions,
} from "@/lib/accessControl";

const INTERNAL_PROFILES = [
  {
    role: "billing",
    label: "Billing / Finance",
    description:
      "Money only: payment approval, KYC, license history, seat blocks, reports. No campaigns, prospects or activity tracker.",
  },
  {
    role: "provisioning",
    label: "Provisioning / Onboarding",
    description:
      "Creates and disables tenants, sets up campaigns and campaign settings. No money, no customer data download.",
  },
  {
    role: "noc",
    label: "NOC / Network Operations",
    description:
      "Monitoring and troubleshooting: reports, activity tracker, view campaigns and prospects (view-only by default).",
  },
  {
    role: "support",
    label: "Support / Help Desk",
    description:
      "Read-only help: reports, activity tracker, view campaigns and prospects.",
  },
];

export default function GlobalStaffAccessTab({
  session,
  isSuperAdmin,
  teamUsers = [],
  globalStaffUsers = [],
  onReload,
  onNotify,
}) {
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [staffForm, setStaffForm] = useState({
    user_id: "",
    full_name: "",
    email: "",
    password: "",
    role: "billing",
    visible_tabs: [
      ...(ROLE_DEFAULT_TABS.billing || ["Platform Setup", "Reports", "Profile"]),
    ],
    capabilities: resolveGranularPermissions({ role: "billing" }),
  });
  const [savingStaff, setSavingStaff] = useState(false);

  const globalStaffList = useMemo(() => {
    const source =
      Array.isArray(globalStaffUsers) && globalStaffUsers.length > 0
        ? globalStaffUsers
        : teamUsers || [];
    return source.filter((u) => GLOBAL_STAFF_ROLES.has(u.role));
  }, [globalStaffUsers, teamUsers]);

  function handleSelectProfileTemplate(roleKey) {
    const defaults =
      ROLE_DEFAULT_TABS[roleKey] ||
      (roleKey === "noc" || roleKey === "support"
        ? ["Reports", "Campaigns", "Profile"]
        : ["Account Setup", "Reports", "Profile"]);
    setStaffForm((prev) => ({
      ...prev,
      role: roleKey,
      visible_tabs: [...defaults],
      capabilities: resolveGranularPermissions({ role: roleKey }),
    }));
  }

  // Ticking Create/Edit/Delete auto-ticks "view"; un-ticking "view" clears the rest of that block.
  function toggleCapability(key, value) {
    const VIEW_OF = {
      campaigns_create: "campaigns_view", campaigns_edit: "campaigns_view", campaigns_delete: "campaigns_view",
      campaign_settings_edit: "campaign_settings_view",
      prospects_add: "prospects_view", prospects_edit: "prospects_view", prospects_delete: "prospects_view",
    };
    const CHILDREN = {
      campaigns_view: ["campaigns_create", "campaigns_edit", "campaigns_delete"],
      campaign_settings_view: ["campaign_settings_edit"],
      prospects_view: ["prospects_add", "prospects_edit", "prospects_delete"],
    };
    setStaffForm((prev) => {
      const caps = { ...prev.capabilities, [key]: value };
      if (value && VIEW_OF[key]) caps[VIEW_OF[key]] = true;
      if (!value && CHILDREN[key]) CHILDREN[key].forEach((k) => (caps[k] = false));
      return { ...prev, capabilities: caps };
    });
  }

  function handleLoadExistingStaff(userId) {
    setSelectedStaffId(userId);
    if (!userId) {
      handleSelectProfileTemplate("billing");
      setStaffForm((prev) => ({
        ...prev,
        user_id: "",
        full_name: "",
        email: "",
        password: "",
      }));
      return;
    }
    const found = globalStaffList.find((u) => String(u.id) === String(userId));
    if (!found) return;
    const resolvedTabs = resolveVisibleTabsForProfile(found);
    setStaffForm({
      user_id: found.user_id || "",
      full_name: found.full_name || "",
      email: found.email || "",
      password: "",
      role: GLOBAL_STAFF_ROLES.has(found.role) ? found.role : "billing",
      visible_tabs: resolvedTabs,
      capabilities: resolveGranularPermissions(found),
    });
  }

  async function handleSaveGlobalStaff(e) {
    e.preventDefault();
    if (!session?.access_token || !isSuperAdmin) return;
    setSavingStaff(true);
    try {
      const hiddenTabs = ALL_WORKSPACE_TABS.filter(
        (t) => !staffForm.visible_tabs.includes(t)
      );
      const permissionsPayload = {
        visible_tabs: staffForm.visible_tabs,
        hidden_tabs: hiddenTabs,
        global_scope: true,
        capabilities: { ...staffForm.capabilities },
      };

      if (selectedStaffId) {
        const res = await safeJsonFetch("/api/tenant/users", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            id: selectedStaffId,
            full_name: staffForm.full_name.trim(),
            email: staffForm.email.trim().toLowerCase(),
            ...(staffForm.password ? { password: staffForm.password } : {}),
            role: staffForm.role,
            tenant_id: null,
            visible_tabs: staffForm.visible_tabs,
            hidden_tabs: hiddenTabs,
            permissions: permissionsPayload,
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to update global staff access.");
          return;
        }
        onNotify?.(
          `Updated global ${staffForm.role} access for ${
            staffForm.full_name || staffForm.email
          }.`
        );
      } else {
        const res = await safeJsonFetch("/api/tenant/users", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            user_id: staffForm.user_id.trim(),
            full_name: staffForm.full_name.trim(),
            email: staffForm.email.trim().toLowerCase(),
            password: staffForm.password,
            role: staffForm.role,
            tenant_id: null,
            telephony_type: "mobile",
            phone_number: "",
            visible_tabs: staffForm.visible_tabs,
            hidden_tabs: hiddenTabs,
            permissions: permissionsPayload,
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to create global staff user.");
          return;
        }
        setStaffForm({
          user_id: "",
          full_name: "",
          email: "",
          password: "",
          role: staffForm.role,
          visible_tabs: [...staffForm.visible_tabs],
          capabilities: { ...staffForm.capabilities },
        });
        onNotify?.(
          `Created global ${staffForm.role} user with all-tenant scope and selected access.`
        );
      }
      await onReload?.();
    } finally {
      setSavingStaff(false);
    }
  }

  if (!isSuperAdmin) return null;

  return (
    <div
      style={{
        padding: 20,
        borderRadius: 12,
        border: "1px solid #cbd5e1",
        background: "#ffffff",
        display: "grid",
        gap: 16,
      }}
    >
      <div>
        <h3 style={{ margin: 0, fontSize: 16 }}>
          Global Staff &amp; Granular Access Control (All Tenants, No License
          Limit)
        </h3>
        <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
          Users created here are global staff (Billing, NOC (Support Team),
          Provisioning) with access across all tenants and no seat license
          restrictions. Decide page visibility and individual capability access
          (Given / Not Given).
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 10,
        }}
      >
        {INTERNAL_PROFILES.map((item) => {
          const active = !selectedStaffId && staffForm.role === item.role;
          return (
            <button
              key={item.role}
              type="button"
              onClick={() => {
                setSelectedStaffId("");
                handleSelectProfileTemplate(item.role);
              }}
              style={{
                textAlign: "left",
                padding: 12,
                borderRadius: 8,
                border: active ? "2px solid #1d4ed8" : "1px solid #cbd5e1",
                background: active ? "#eff6ff" : "#f8fafc",
                cursor: "pointer",
                display: "grid",
                gap: 4,
              }}
            >
              <strong style={{ fontSize: 13, color: "#0f172a" }}>
                {item.label}
              </strong>
              <span style={{ fontSize: 11, color: "#475569" }}>
                {item.description}
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSaveGlobalStaff} style={{ display: "grid", gap: 14 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 12,
          }}
        >
          <label
            style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}
          >
            Edit Global Staff User (Optional)
            <select
              value={selectedStaffId}
              onChange={(e) => handleLoadExistingStaff(e.target.value)}
              style={{
                padding: "7px 9px",
                borderRadius: 6,
                border: "1px solid #cbd5e1",
                background: "#fff",
              }}
            >
              <option value="">+ Create New Global Staff User</option>
              {globalStaffList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name || u.email} (
                  {u.role === "noc" ? "NOC (Support Team)" : u.role})
                </option>
              ))}
            </select>
          </label>

          <label
            style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}
          >
            Global Role *
            <select
              value={staffForm.role}
              onChange={(e) => handleSelectProfileTemplate(e.target.value)}
              style={{
                padding: "7px 9px",
                borderRadius: 6,
                border: "1px solid #cbd5e1",
                background: "#fff",
              }}
            >
              <option value="billing">billing (Global Billing)</option>
              <option value="noc">noc (NOC / Network Operations)</option>
              <option value="support">support (Support / Help Desk)</option>
              <option value="provisioning">
                provisioning (Global Provisioning)
              </option>
            </select>
          </label>

          {(
            <>
              <label
                style={{
                  display: "grid",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                User ID *{selectedStaffId ? " (fixed)" : ""}
                <input
                  type="text"
                  disabled={Boolean(selectedStaffId)}
                  placeholder="e.g. billing_global_1"
                  value={staffForm.user_id}
                  onChange={(e) =>
                    setStaffForm((f) => ({ ...f, user_id: e.target.value }))
                  }
                  required
                  style={{
                    padding: "7px 9px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                  }}
                />
              </label>

              <label
                style={{
                  display: "grid",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Full Name *
                <input
                  type="text"
                  placeholder="Full name"
                  value={staffForm.full_name}
                  onChange={(e) =>
                    setStaffForm((f) => ({
                      ...f,
                      full_name: e.target.value,
                    }))
                  }
                  required
                  style={{
                    padding: "7px 9px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                  }}
                />
              </label>

              <label
                style={{
                  display: "grid",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Email *
                <input
                  type="email"
                  placeholder="staff@company.com"
                  value={staffForm.email}
                  onChange={(e) =>
                    setStaffForm((f) => ({ ...f, email: e.target.value }))
                  }
                  required
                  style={{
                    padding: "7px 9px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                  }}
                />
              </label>

              <label
                style={{
                  display: "grid",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {selectedStaffId ? "New Password (blank = keep)" : "Password *"}
                <input
                  type="password"
                  placeholder="Min 6 chars"
                  value={staffForm.password}
                  onChange={(e) =>
                    setStaffForm((f) => ({
                      ...f,
                      password: e.target.value,
                    }))
                  }
                  minLength={6}
                  required={!selectedStaffId}
                  style={{
                    padding: "7px 9px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                  }}
                />
              </label>
            </>
          )}
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "#f8fafc",
            border: "1px solid #cbd5e1",
            display: "grid",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: 13 }}>
            Page Access (Access Given / Not Given):
          </strong>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 8,
            }}
          >
            {ALL_WORKSPACE_TABS.map((tabName) => {
              const isGiven = staffForm.visible_tabs.includes(tabName);
              return (
                <label
                  key={tabName}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <span>{tabName}</span>
                  <select
                    value={isGiven ? "given" : "not_given"}
                    onChange={(e) => {
                      const wantGiven = e.target.value === "given";
                      setStaffForm((prev) => {
                        const next = wantGiven
                          ? Array.from(new Set([...prev.visible_tabs, tabName]))
                          : prev.visible_tabs.filter((t) => t !== tabName);
                        return { ...prev, visible_tabs: next };
                      });
                    }}
                    style={{
                      padding: "3px 6px",
                      borderRadius: 5,
                      border: "1px solid #cbd5e1",
                      fontSize: 11,
                      fontWeight: 700,
                      color: isGiven ? "#166534" : "#991b1b",
                      background: isGiven ? "#dcfce7" : "#fee2e2",
                    }}
                  >
                    <option value="given">Access Given</option>
                    <option value="not_given">Not Given</option>
                  </select>
                </label>
              );
            })}
          </div>
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "#f8fafc",
            border: "1px solid #cbd5e1",
            display: "grid",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: 13 }}>
            Global Capabilities &amp; Options (All Tenants):
          </strong>
          <div style={{ display: "grid", gap: 10 }}>
            {Array.from(new Set(GRANULAR_PERMISSIONS.map((p) => p.group))).map((group) => (
              <div
                key={group}
                style={{ padding: "8px 12px", borderRadius: 6, background: "#fff", border: "1px solid #e2e8f0" }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6, color: "#0f172a" }}>{group}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px" }}>
                  {GRANULAR_PERMISSIONS.filter((p) => p.group === group).map((perm) => {
                    const checked = Boolean(staffForm.capabilities?.[perm.key]);
                    return (
                      <label
                        key={perm.key}
                        title={perm.description || perm.label}
                        style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleCapability(perm.key, e.target.checked)}
                        />
                        {perm.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={savingStaff}
            style={{
              padding: "9px 16px",
              borderRadius: 7,
              border: "1px solid #15803d",
              background: "#16a34a",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {savingStaff
              ? "Saving..."
              : selectedStaffId
              ? "Save Global Staff Access"
              : `Create Global ${
                  staffForm.role === "noc"
                    ? "NOC (Support Team)"
                    : staffForm.role.toUpperCase()
                } User`}
          </button>
        </div>
      </form>

      <div style={{ display: "grid", gap: 8 }}>
        <strong style={{ fontSize: 13 }}>
          Global Staff Users ({globalStaffList.length})
        </strong>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12,
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid #e2e8f0",
                  textAlign: "left",
                }}
              >
                <th style={{ padding: "8px 10px" }}>Name</th>
                <th style={{ padding: "8px 10px" }}>Email</th>
                <th style={{ padding: "8px 10px" }}>Role</th>
                <th style={{ padding: "8px 10px" }}>Scope</th>
                <th style={{ padding: "8px 10px" }}>Pages Given</th>
                <th style={{ padding: "8px 10px" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {globalStaffList.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 12, color: "#64748b" }}>
                    No global staff users created yet.
                  </td>
                </tr>
              ) : (
                globalStaffList.map((staff) => (
                  <tr
                    key={staff.id}
                    style={{ borderBottom: "1px solid #f1f5f9" }}
                  >
                    <td style={{ padding: "8px 10px", fontWeight: 700 }}>
                      {staff.full_name || staff.user_id || "—"}
                    </td>
                    <td style={{ padding: "8px 10px" }}>{staff.email}</td>
                    <td style={{ padding: "8px 10px", fontWeight: 700 }}>
                      {staff.role === "noc"
                        ? "NOC (Support Team)"
                        : staff.role}
                    </td>
                    <td
                      style={{
                        padding: "8px 10px",
                        color: "#15803d",
                        fontWeight: 600,
                      }} 
                    >
                      Global (All Tenants, Unlimited)
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      {resolveVisibleTabsForProfile(staff).join(", ") ||
                        "None"}
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <button
                        type="button"
                        onClick={() => handleLoadExistingStaff(staff.id)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          background: "#f8fafc",
                          fontWeight: 700,
                          fontSize: 11,
                          cursor: "pointer",
                        }}
                      >
                        Edit Access
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
