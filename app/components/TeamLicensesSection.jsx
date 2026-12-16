"use client";

import { useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { buildHierarchyOptions, normalizeTelephonyType } from "@/lib/hierarchy";

const STATUS_BADGE = {
  active: { bg: "#dcfce7", fg: "#166534", label: "Active" },
  disabled: { bg: "#fee2e2", fg: "#991b1b", label: "Disabled" },
  suspended: { bg: "#fef9c3", fg: "#854d0e", label: "Suspended" },
};

const GLOBAL_INTERNAL_ROLES = new Set([
  "billing",
  "support",
  "noc",
  "provisioning",
]);

function isTenantAdminUser(u) {
  return String(u?.role || "").toLowerCase() === "tenant_admin";
}

export default function TeamLicensesSection({
  session,
  profile,
  selectedTenantScope = "",
  teamUsers = [],
  licenseSummary = { total_seats: 0, used_seats: 0, available_seats: 0 },
  licenseHistory = [],
  onReload,
  onNotify,
}) {
  const isSuperAdmin = profile?.role === "super_admin";

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showLicenseHistory, setShowLicenseHistory] = useState(false);
  const [userFilterTab, setUserFilterTab] = useState("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchUnlocked, setSearchUnlocked] = useState(false);
  const [unlockedPwUserIds, setUnlockedPwUserIds] = useState({});
  const [creatingUser, setCreatingUser] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    role: "agent",
    reports_to: "",
    telephony_type: "mobile",
    phone_number: "",
    status: "active",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [resettingUserId, setResettingUserId] = useState(null);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [newPasswordByUser, setNewPasswordByUser] = useState({});

  const [newUserForm, setNewUserForm] = useState({
    user_id: "",
    full_name: "",
    email: "",
    password: "",
    role: "agent",
    reports_to: "",
    telephony_type: "mobile",
    phone_number: "",
  });

  // Reset search & password inputs whenever switching tabs/views so autofill doesn't linger
  useEffect(() => {
    setSearchQuery("");
    setNewPasswordByUser({});
    setUnlockedPwUserIds({});
  }, [userFilterTab, profile?.id]);

  useEffect(() => {
    if (!isSuperAdmin && GLOBAL_INTERNAL_ROLES.has(newUserForm.role)) {
      setNewUserForm((prev) => ({ ...prev, role: "agent", reports_to: "" }));
    }
  }, [isSuperAdmin, newUserForm.role]);

  // Only the selected tenant's own users (Super Admin sees one tenant at a time).
  const scopedUsers = useMemo(() => {
    const list = Array.isArray(teamUsers) ? teamUsers : [];
    if (isSuperAdmin) {
      return list.filter(
        (u) =>
          !GLOBAL_INTERNAL_ROLES.has(u.role) &&
          u.role !== "super_admin" &&
          (!selectedTenantScope ||
            String(u.tenant_id || "") === String(selectedTenantScope))
      );
    }
    return list;
  }, [teamUsers, isSuperAdmin, selectedTenantScope]);

  const userById = useMemo(() => {
    const map = new Map();
    for (const u of teamUsers || []) {
      map.set(String(u.id), u);
    }
    return map;
  }, [teamUsers]);

  const activeUsers = useMemo(
    () => scopedUsers.filter((u) => (u.status || "active") === "active"),
    [scopedUsers]
  );

  const disabledUsers = useMemo(
    () => scopedUsers.filter((u) => (u.status || "active") !== "active"),
    [scopedUsers]
  );

  const filteredUsers = useMemo(() => {
    const baseList = userFilterTab === "disabled" ? disabledUsers : activeUsers;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((u) => {
      const hay = [u.user_id, u.full_name, u.email, u.role, u.phone_number]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [userFilterTab, disabledUsers, activeUsers, searchQuery]);

  const createHierarchyOptions = useMemo(() => {
    const candidates = (scopedUsers || []).filter(
      (u) => (u.status || "active") === "active"
    );
    return buildHierarchyOptions(
      candidates,
      newUserForm.role,
      isSuperAdmin ? null : profile,
      null
    );
  }, [teamUsers, newUserForm.role, profile, isSuperAdmin, scopedUsers]);

  const editHierarchyOptions = useMemo(() => {
    const candidates = (scopedUsers || []).filter(
      (u) => (u.status || "active") === "active"
    );
    return buildHierarchyOptions(
      candidates,
      editForm.role,
      isSuperAdmin ? null : profile,
      editingUserId
    );
  }, [teamUsers, editForm.role, profile, editingUserId, isSuperAdmin, scopedUsers]);

  // Tenant Admin is not charged/counted as a paid seat; only active non-admin team users use seats
  const totalSeats = Number(licenseSummary?.total_seats || 0);
  const billableUsedSeats = useMemo(() => {
    const nonAdminActive = (teamUsers || []).filter(
      (u) => (u.status || "active") === "active" && !isTenantAdminUser(u)
    );
    if (nonAdminActive.length > 0 || (teamUsers || []).length > 0) {
      return nonAdminActive.length;
    }
    return Math.max(0, Number(licenseSummary?.used_seats || 0));
  }, [teamUsers, licenseSummary?.used_seats]);

  const availableSeats = Math.max(0, totalSeats - billableUsedSeats);
  const hasZeroLicense = totalSeats <= 0;
  const usagePct =
    totalSeats > 0
      ? Math.min(100, Math.round((billableUsedSeats / totalSeats) * 100))
      : 0;

  async function handleCreateUser(e) {
    e.preventDefault();
    if (!session?.access_token) return;

    if (!isSuperAdmin && GLOBAL_INTERNAL_ROLES.has(newUserForm.role)) {
      onNotify?.(
        "Only Super Admin can create billing, support, or provisioning users."
      );
      return;
    }

    if (hasZeroLicense) {
      onNotify?.(
        "You currently have 0 licenses. Please add/purchase a license in Payment first."
      );
      return;
    }

    if (availableSeats <= 0) {
      onNotify?.(
        "No license seats available. Increase seat capacity in Payment first."
      );
      return;
    }

    setCreatingUser(true);
    try {
      const res = await safeJsonFetch("/api/tenant/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...newUserForm,
          user_id: newUserForm.user_id.trim(),
          full_name: newUserForm.full_name.trim(),
          email: newUserForm.email.trim().toLowerCase(),
          telephony_type: normalizeTelephonyType(newUserForm.telephony_type),
          phone_number: newUserForm.phone_number.trim(),
          reports_to: newUserForm.reports_to || null,
          ...(isSuperAdmin && selectedTenantScope
            ? { tenant_id: selectedTenantScope }
            : {}),
        }),
      });

      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to create team user");
        return;
      }

      setNewUserForm({
        user_id: "",
        full_name: "",
        email: "",
        password: "",
        role: "agent",
        reports_to: "",
        telephony_type: "mobile",
        phone_number: "",
      });
      setShowCreateForm(false);
      onNotify?.(
        `User "${res.data?.user?.full_name || res.data?.user?.email}" created.`
      );
      await onReload?.();
    } finally {
      setCreatingUser(false);
    }
  }

  function startEditingUser(u) {
    setEditingUserId(u.id);
    setEditForm({
      full_name: u.full_name || "",
      role: isTenantAdminUser(u)
        ? "tenant_admin"
        : !isSuperAdmin && GLOBAL_INTERNAL_ROLES.has(u.role)
        ? "agent"
        : u.role || "agent",
      reports_to: u.reports_to || "",
      telephony_type: normalizeTelephonyType(u.telephony_type),
      phone_number: u.phone_number || "",
      status: "active",
    });
  }

  async function handleSaveEditUser(userId) {
    if (!session?.access_token) return;
    const target = userById.get(String(userId));
    const lockedTenantAdmin =
      isTenantAdminUser(target) || String(userId) === String(profile?.id);

    if (!isSuperAdmin && GLOBAL_INTERNAL_ROLES.has(editForm.role)) {
      onNotify?.(
        "Only Super Admin can assign billing, support, or provisioning roles."
      );
      return;
    }

    setSavingEdit(true);
    try {
      const res = await safeJsonFetch("/api/tenant/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: userId,
          full_name: editForm.full_name.trim(),
          role: lockedTenantAdmin ? "tenant_admin" : editForm.role,
          reports_to: editForm.reports_to || null,
          telephony_type: normalizeTelephonyType(editForm.telephony_type),
          phone_number: editForm.phone_number.trim(),
          status: lockedTenantAdmin ? "active" : editForm.status,
          ...(isSuperAdmin && selectedTenantScope
            ? { tenant_id: selectedTenantScope }
            : {}),
        }),
      });

      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to update user");
        return;
      }

      setEditingUserId(null);
      onNotify?.("Team user updated.");
      await onReload?.();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleUserStatus(u) {
    if (!session?.access_token) return;

    // Prevent Tenant Admin from disabling themselves or another tenant_admin
    if (isTenantAdminUser(u) || String(u.id) === String(profile?.id)) {
      onNotify?.("Tenant Admin account cannot be disabled.");
      return;
    }

    const nextStatus =
      (u.status || "active") === "active" ? "disabled" : "active";
    if (nextStatus === "active" && availableSeats <= 0) {
      onNotify?.("No available license seats to re-enable this user.");
      return;
    }

    setTogglingUserId(u.id);
    try {
      const res = await safeJsonFetch("/api/tenant/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: u.id,
          status: nextStatus,
          ...(isSuperAdmin && selectedTenantScope
            ? { tenant_id: selectedTenantScope }
            : {}),
        }),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to change user status");
        return;
      }
      onNotify?.(
        `User ${u.full_name || u.email} ${
          nextStatus === "disabled" ? "disabled" : "enabled"
        }.`
      );
      await onReload?.();
    } finally {
      setTogglingUserId(null);
    }
  }

  async function handleResetPassword(u) {
    if (!session?.access_token) return;
    const nextPassword = String(newPasswordByUser[u.id] || "");
    if (nextPassword.length < 6) {
      onNotify?.(
        "Type a new password (at least 6 characters) first before clicking Reset PW."
      );
      return;
    }
    setResettingUserId(u.id);
    try {
      const res = await safeJsonFetch("/api/tenant/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: u.id,
          new_password: nextPassword,
          ...(isSuperAdmin && selectedTenantScope
            ? { tenant_id: selectedTenantScope }
            : {}),
        }),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to reset password");
        return;
      }
      setNewPasswordByUser((prev) => ({ ...prev, [u.id]: "" }));
      setUnlockedPwUserIds((prev) => ({ ...prev, [u.id]: false }));
      onNotify?.(`Password reset for ${u.full_name || u.email}.`);
    } finally {
      setResettingUserId(null);
    }
  }

  async function handleDeleteUser(u) {
    if (!session?.access_token) return;
    if (isTenantAdminUser(u) || String(u.id) === String(profile?.id)) {
      onNotify?.("Tenant Admin account cannot be deleted here.");
      return;
    }
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Permanently delete user "${u.full_name || u.email}"?`
      )
    ) {
      return;
    }
    setDeletingUserId(u.id);
    try {
      const qs =
        isSuperAdmin && selectedTenantScope
          ? `?id=${encodeURIComponent(u.id)}&tenant_id=${encodeURIComponent(
              selectedTenantScope
            )}`
          : `?id=${encodeURIComponent(u.id)}`;
      const res = await safeJsonFetch(`/api/tenant/users${qs}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to delete user");
        return;
      }
      onNotify?.(`Deleted user ${u.full_name || u.email}.`);
      await onReload?.();
    } finally {
      setDeletingUserId(null);
    }
  }

  return (
    <section className="s8-section">
      {/* Seat Capacity & Actions Bar */}
      <div
        className="s8-card-14"
      >
        <div
          className="s8-bar-2"
        >
          <div
            className="s8-row-7"
          >
            <h3 className="s8-heading-4">Team &amp; Licenses</h3>
            <span
              className={`s8-text-10${availableSeats > 0 ? " s8-text-10-on" : ""}`}
            >
              {`${availableSeats} available of ${totalSeats} team licenses (Tenant Admin free)`}
            </span>
          </div>

          <div className="s8-row-2">
            <button
              type="button"
              disabled={hasZeroLicense}
              onClick={() => setShowCreateForm((v) => !v)}
              className={`s8-btn-7${hasZeroLicense ? " s8-btn-7-on" : ""}`} style={{ "--s8-background": hasZeroLicense ? "#94a3b8" : showCreateForm ? "#1e40af" : "#2563eb" }}
            >
              {showCreateForm ? "Close User Form" : "+ Add User"}
            </button>

            <button
              type="button"
              onClick={() => setShowLicenseHistory((v) => !v)}
              className="s8-btn-8"
            >
              {showLicenseHistory ? "Hide License History" : "License History"}
            </button>
          </div>
        </div>

        {hasZeroLicense && (
          <div
            className="s8-card-15"
          >
            0 licenses active: only Tenant Admin is available. Please go to the{" "}
            <strong>Payment</strong> tab to add a license.
          </div>
        )}

        {(
          <div
            className="s8-div"
          >
            <div
              className={`s8-div-2${usagePct >= 100 ? " s8-div-2-on" : ""}`} style={{ "--s8-width": `${usagePct}%` }}
            />
          </div>
        )}

        {showLicenseHistory && (
          <div
            className="s8-card-16"
          >
            <strong>Recent License Periods ({licenseHistory.length})</strong>
            {licenseHistory.length === 0 ? (
              <span className="s8-text-11">
                No license periods recorded yet.
              </span>
            ) : (
              licenseHistory.map((lp, i) => (
                <div
                  key={lp.id || i}
                  className="s8-bar-5"
                >
                  <span>
                    <strong>+{lp.seat_count ?? lp.seats_added ?? 0} seats</strong>{" "}
                    — {lp.reason || "License allocation"}
                  </span>
                  <span className="s8-text-12">
                    {lp.starts_at
                      ? new Date(lp.starts_at).toLocaleDateString()
                      : "—"}{" "}
                    →{" "}
                    {lp.ends_at
                      ? new Date(lp.ends_at).toLocaleDateString()
                      : "—"}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Create Team Member Form */}
      {showCreateForm && !hasZeroLicense && (
        <form
          onSubmit={handleCreateUser}
          className="s8-card-17"
        >
          <h4 className="s8-heading-5">
            Create Team Member (RBAC &amp; Telephony)
          </h4>

          <div
            className="s8-grid-3"
          >
            <label
              className="s8-label"
            >
              User ID *
              <input
                type="text"
                placeholder="e.g. tl_rahul or sv1"
                value={newUserForm.user_id}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, user_id: e.target.value }))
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
                value={newUserForm.full_name}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, full_name: e.target.value }))
                }
                required
                className="s8-control-6"
              />
            </label>

            <label
              className="s8-label"
            >
              Email (Gmail / Official allowed) *
              <input
                type="email"
                placeholder="user@gmail.com or company"
                value={newUserForm.email}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, email: e.target.value }))
                }
                required
                className="s8-control-6"
              />
            </label>

            <label
              className="s8-label"
            >
              Password *
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Min 6 chars"
                value={newUserForm.password}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, password: e.target.value }))
                }
                minLength={6}
                required
                className="s8-control-6"
              />
            </label>

            <label
              className="s8-label"
            >
              Role *
              <select
                value={newUserForm.role}
                onChange={(e) =>
                  setNewUserForm((f) => ({
                    ...f,
                    role: e.target.value,
                    reports_to: "",
                  }))
                }
                className="s8-control-7"
              >
                <option value="agent">agent</option>
                <option value="team_leader">team_leader</option>
                <option value="supervisor">supervisor</option>
              </select>
            </label>

            <label
              className="s8-label"
            >
              Reports To
              <select
                value={newUserForm.reports_to}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, reports_to: e.target.value }))
                }
                className="s8-control-7"
              >
                {createHierarchyOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label
              className="s8-label"
            >
              Telephony Option *
              <select
                value={newUserForm.telephony_type}
                onChange={(e) =>
                  setNewUserForm((f) => ({
                    ...f,
                    telephony_type: e.target.value,
                  }))
                }
                className="s8-control-7"
              >
                <option value="mobile">mobile (Phone optional)</option>
                <option value="simple2call">simple2call (Phone required)</option>
              </select>
            </label>

            <label
              className="s8-label"
            >
              Phone Number{" "}
              {newUserForm.telephony_type === "simple2call"
                ? "*"
                : "(Optional)"}
              <input
                type="text"
                placeholder="e.g. 9822334455"
                value={newUserForm.phone_number}
                onChange={(e) =>
                  setNewUserForm((f) => ({
                    ...f,
                    phone_number: e.target.value,
                  }))
                }
                required={newUserForm.telephony_type === "simple2call"}
                className="s8-control-6"
              />
            </label>
          </div>

          <div>
            <button
              type="submit"
              disabled={creatingUser || availableSeats <= 0}
              className="s8-btn-9"
            >
              {creatingUser ? "Creating..." : "Create User"}
            </button>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div
        className="s8-card-17"
      >
        <div
          className="s8-bar-4"
        >
          <div className="s8-row-8">
            <button
              type="button"
              onClick={() => setUserFilterTab("active")}
              className={`s8-btn-10${userFilterTab === "active" ? " s8-btn-10-on" : ""}`}
            >
              Active Users ({activeUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setUserFilterTab("disabled")}
              className={`s8-btn-10${userFilterTab === "disabled" ? " s8-btn-10-on" : ""}`}
            >
              Disabled Users ({disabledUsers.length})
            </button>
          </div>

          <input
            type="search"
            name="directory_filter_input"
            autoComplete="off"
            readOnly={!searchUnlocked}
            onFocus={() => setSearchUnlocked(true)}
            placeholder="Search by name, user ID, email, role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="s8-control-8"
          />
        </div>

        <div className="s8-scroll">
          <table
            className="s8-table-2"
          >
            <thead>
              <tr
                className="s8-thead-2"
              >
                <th className="s8-cell-7">User ID</th>
                <th className="s8-cell-7">Name</th>
                <th className="s8-cell-7">Email</th>
                <th className="s8-cell-7">Role</th>
                <th className="s8-cell-7">Reports To</th>
                <th className="s8-cell-7">Telephony &amp; Phone</th>
                <th className="s8-cell-7">Status</th>
                <th className="s8-cell-7">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="s8-cell-8">
                    No users found in this view.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isEditing = editingUserId === u.id;
                  const protectedAdmin =
                    isTenantAdminUser(u) || String(u.id) === String(profile?.id);
                  const manager = u.reports_to
                    ? userById.get(String(u.reports_to))
                    : null;
                  const badge =
                    STATUS_BADGE[u.status || "active"] || STATUS_BADGE.active;

                  return (
                    <tr
                      key={u.id}
                      className="s8-thead-3"
                    >
                      <td
                        className="s8-cell-9"
                      >
                        {u.user_id || "—"}
                      </td>

                      <td className="s8-cell-10">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.full_name}
                            onChange={(e) =>
                              setEditForm((f) => ({
                                ...f,
                                full_name: e.target.value,
                              }))
                            }
                            className="s8-control-9"
                          />
                        ) : (
                          u.full_name || "—"
                        )}
                      </td>

                      <td className="s8-cell-11">
                        {u.email}
                      </td>

                      <td className="s8-cell-7">
                        {isEditing && !protectedAdmin ? (
                          <select
                            value={editForm.role}
                            onChange={(e) =>
                              setEditForm((f) => ({
                                ...f,
                                role: e.target.value,
                                reports_to: "",
                              }))
                            }
                            className="s8-control-10"
                          >
                            <option value="agent">agent</option>
                            <option value="team_leader">team_leader</option>
                            <option value="supervisor">supervisor</option>
                            {isSuperAdmin && (
                              <>
                                <option value="billing">billing</option>
                                <option value="noc">
                                  noc (NOC (Support Team))
                                </option>
                                <option value="provisioning">
                                  provisioning
                                </option>
                              </>
                            )}
                          </select>
                        ) : (
                          <span
                            className="s8-span"
                          >
                            {u.role === "noc" ? "NOC (Support Team)" : u.role}
                          </span>
                        )}
                      </td>

                      <td className="s8-cell-11">
                        {isEditing ? (
                          <select
                            value={editForm.reports_to}
                            onChange={(e) =>
                              setEditForm((f) => ({
                                ...f,
                                reports_to: e.target.value,
                              }))
                            }
                            className="s8-control-10"
                          >
                            {editHierarchyOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : manager ? (
                          manager.full_name || manager.email
                        ) : (
                          "Direct / Top"
                        )}
                      </td>

                      <td className="s8-cell-11">
                        {isEditing ? (
                          <div className="s8-div-3">
                            <select
                              value={editForm.telephony_type}
                              onChange={(e) =>
                                setEditForm((f) => ({
                                  ...f,
                                  telephony_type: e.target.value,
                                }))
                              }
                              className="s8-control-11"
                            >
                              <option value="mobile">mobile</option>
                              <option value="simple2call">simple2call</option>
                            </select>
                            <input
                              type="text"
                              value={editForm.phone_number}
                              onChange={(e) =>
                                setEditForm((f) => ({
                                  ...f,
                                  phone_number: e.target.value,
                                }))
                              }
                              placeholder="Phone"
                              className="s8-control-11"
                            />
                          </div>
                        ) : (
                          <>
                            <strong>
                              {normalizeTelephonyType(
                                u.telephony_type
                              ).toUpperCase()}
                            </strong>
                            {u.phone_number ? ` · ${u.phone_number}` : ""}
                          </>
                        )}
                      </td>

                      <td className="s8-cell-7">
                        <span
                          className="s8-text-13" style={{ "--s8-background": badge.bg, "--s8-color": badge.fg }}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="s8-cell-7">
                        <div className="s8-div-4">
                          <div
                            className="s8-row-9"
                          >
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={savingEdit}
                                  onClick={() => handleSaveEditUser(u.id)}
                                  className="s8-btn-11"
                                >
                                  {savingEdit ? "Saving..." : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUserId(null)}
                                  className="s8-btn-12"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEditingUser(u)}
                                  className="s8-btn-13"
                                >
                                  Edit
                                </button>

                                {!protectedAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={togglingUserId === u.id}
                                      onClick={() => handleToggleUserStatus(u)}
                                      className="s8-btn-14"
                                    >
                                      {togglingUserId === u.id
                                        ? "..."
                                        : (u.status || "active") === "active"
                                        ? "Disable"
                                        : "Enable"}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={deletingUserId === u.id}
                                      onClick={() => handleDeleteUser(u)}
                                      className="s8-btn-15"
                                    >
                                      {deletingUserId === u.id
                                        ? "..."
                                        : "Delete"}
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>

                          <div
                            className="s8-row-6"
                          >
                            <input
                              type="password"
                              name={`pw_reset_${u.id}`}
                              autoComplete="new-password"
                              readOnly={!unlockedPwUserIds[u.id]}
                              onFocus={() =>
                                setUnlockedPwUserIds((prev) => ({
                                  ...prev,
                                  [u.id]: true,
                                }))
                              }
                              placeholder="New password"
                              value={newPasswordByUser[u.id] || ""}
                              onChange={(e) =>
                                setNewPasswordByUser((prev) => ({
                                  ...prev,
                                  [u.id]: e.target.value,
                                }))
                              }
                              className="s8-control-12"
                            />
                            <button
                              type="button"
                              disabled={resettingUserId === u.id}
                              onClick={() => handleResetPassword(u)}
                              className="s8-btn-16"
                            >
                              {resettingUserId === u.id ? "..." : "Reset PW"}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
