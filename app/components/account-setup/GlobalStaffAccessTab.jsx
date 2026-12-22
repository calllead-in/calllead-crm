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
      className="s8-card-30"
    >
      <div>
        <h3 className="s8-heading-8">
          Global Staff &amp; Granular Access Control (All Tenants, No License
          Limit)
        </h3>
        <p className="s8-text">
          Users created here are global staff (Billing, NOC (Support Team),
          Provisioning) with access across all tenants and no seat license
          restrictions. Decide page visibility and individual capability access
          (Given / Not Given).
        </p>
      </div>

      <div
        className="s8-grid-7"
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
              className={`s8-btn-37${active ? " s8-btn-37-on" : ""}`}
            >
              <strong className="s8-text-37">
                {item.label}
              </strong>
              <span className="s8-text-38">
                {item.description}
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSaveGlobalStaff} className="s8-form-3">
        <div
          className="s8-grid-5"
        >
          <label
            className="s8-label"
          >
            Edit Global Staff User (Optional)
            <select
              value={selectedStaffId}
              onChange={(e) => handleLoadExistingStaff(e.target.value)}
              className="s8-control-7"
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
            className="s8-label"
          >
            Global Role *
            <select
              value={staffForm.role}
              onChange={(e) => handleSelectProfileTemplate(e.target.value)}
              className="s8-control-7"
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
                className="s8-label"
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
                  className="s8-control-6"
                />
              </label>

              <label
                className="s8-label"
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
                  className="s8-control-6"
                />
              </label>

              <label
                className="s8-label"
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
                  className="s8-control-6"
                />
              </label>

              <label
                className="s8-label"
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
                  minLength={8}
                  required={!selectedStaffId}
                  className="s8-control-6"
                />
              </label>
            </>
          )}
        </div>

        <div
          className="s8-card-31"
        >
          <strong className="s8-strong">
            Page Access (Access Given / Not Given):
          </strong>
          <div
            className="s8-grid-8"
          >
            {ALL_WORKSPACE_TABS.map((tabName) => {
              const isGiven = staffForm.visible_tabs.includes(tabName);
              return (
                <label
                  key={tabName}
                  className="s8-bar-11"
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
                    className={`s8-control-23${isGiven ? " s8-control-23-on" : ""}`}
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
          className="s8-card-31"
        >
          <strong className="s8-strong">
            Global Capabilities &amp; Options (All Tenants):
          </strong>
          <div className="s8-div-8">
            {Array.from(new Set(GRANULAR_PERMISSIONS.map((p) => p.group))).map((group) => (
              <div
                key={group}
                className="s8-card-32"
              >
                <div className="s8-text-39">{group}</div>
                <div className="s8-row-13">
                  {GRANULAR_PERMISSIONS.filter((p) => p.group === group).map((perm) => {
                    const checked = Boolean(staffForm.capabilities?.[perm.key]);
                    return (
                      <label
                        key={perm.key}
                        title={perm.description || perm.label}
                        className="s8-row-14"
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
            className="s8-btn-38"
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

      <div className="s8-form-2">
        <strong className="s8-strong">
          Global Staff Users ({globalStaffList.length})
        </strong>
        <div className="s8-scroll">
          <table
            className="s8-table-4"
          >
            <thead>
              <tr
                className="s8-thead-2"
              >
                <th className="s8-cell-7">Name</th>
                <th className="s8-cell-7">Email</th>
                <th className="s8-cell-7">Role</th>
                <th className="s8-cell-7">Scope</th>
                <th className="s8-cell-7">Pages Given</th>
                <th className="s8-cell-7">Action</th>
              </tr>
            </thead>
            <tbody>
              {globalStaffList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="s8-cell-14">
                    No global staff users created yet.
                  </td>
                </tr>
              ) : (
                globalStaffList.map((staff) => (
                  <tr
                    key={staff.id}
                    className="s8-thead-5"
                  >
                    <td className="s8-cell-15">
                      {staff.full_name || staff.user_id || "—"}
                    </td>
                    <td className="s8-cell-7">{staff.email}</td>
                    <td className="s8-cell-15">
                      {staff.role === "noc"
                        ? "NOC (Support Team)"
                        : staff.role}
                    </td>
                    <td
                      className="s8-cell-16" 
                    >
                      Global (All Tenants, Unlimited)
                    </td>
                    <td className="s8-cell-7">
                      {resolveVisibleTabsForProfile(staff).join(", ") ||
                        "None"}
                    </td>
                    <td className="s8-cell-7">
                      <button
                        type="button"
                        onClick={() => handleLoadExistingStaff(staff.id)}
                        className="s8-btn-39"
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
