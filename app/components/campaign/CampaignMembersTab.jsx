"use client";

import { useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  canRoleBeAllocatedLeads,
  getDescendantUserIds,
  HIERARCHY_ADMIN_ROLES,
} from "@/lib/hierarchy";

// The server accepts at most 500 leads per PATCH, so big lists are sent in batches.
// Returns how many leads the server really saved (and the first error, if any).
const ASSIGN_BATCH = 400;
async function assignInBatches(token, leadIds, assigneeId, onSaved) {
  let saved = 0;
  let error = "";
  for (let i = 0; i < leadIds.length; i += ASSIGN_BATCH) {
    const chunk = leadIds.slice(i, i + ASSIGN_BATCH);
    const res = await safeJsonFetch("/api/leads", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ lead_ids: chunk, assigned_to: assigneeId }),
    });
    if (!res.ok) {
      error = res.data?.error || "Server rejected the update.";
      break;
    }
    saved += chunk.length;
    onSaved?.(chunk);
  }
  return { saved, error };
}

export default function CampaignMembersTab({
  session,
  profile,
  selectedTenantScope,
  campaign,
  teamUsers = [],
  assignedMemberIds = new Set(),
  campaignLeads = [],
  pendingCallLeads = [],
  canManageCampaign,
  onReloadAll,
  onNotify,
  onLocalMemberChange,
  onPatchLeads,
}) {
  const [search, setSearch] = useState("");
  const [savingUserId, setSavingUserId] = useState(null);
  const [distributing, setDistributing] = useState(false);
  const [transferTargetByUser, setTransferTargetByUser] = useState({});

  const projectId = campaign?.id || "";
  const normalizedRole = String(profile?.role || "").trim().toLowerCase();
  const isFullHierarchyAdmin = HIERARCHY_ADMIN_ROLES.has(normalizedRole);

  const subordinateIds = useMemo(() => {
    if (!profile?.id) return new Set();
    return getDescendantUserIds(teamUsers || [], profile.id);
  }, [teamUsers, profile?.id]);

  // Full admins see all allocatable tenant users; SV / TL see themselves + subordinates below them
  const scopedRosterUsers = useMemo(() => {
    const list = Array.isArray(teamUsers) ? teamUsers : [];
    if (isFullHierarchyAdmin) return list;
    if (!profile?.id) return [];
    return list.filter(
      (u) =>
        String(u.id) === String(profile.id) || subordinateIds.has(String(u.id))
    );
  }, [teamUsers, isFullHierarchyAdmin, profile?.id, subordinateIds]);

  const allocatableUsers = useMemo(() => {
    return scopedRosterUsers.filter((u) => canRoleBeAllocatedLeads(u?.role));
  }, [scopedRosterUsers]);

  const allocatableAssignedMemberIds = useMemo(() => {
    const allowedIds = new Set(allocatableUsers.map((u) => String(u.id)));
    return Array.from(assignedMemberIds).filter((id) =>
      allowedIds.has(String(id))
    );
  }, [allocatableUsers, assignedMemberIds]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedRosterUsers;
    if (!q) return list;
    return list.filter(
      (u) =>
        String(u.user_id || "").toLowerCase().includes(q) ||
        String(u.full_name || "").toLowerCase().includes(q) ||
        String(u.email || "").toLowerCase().includes(q) ||
        String(u.role || "").toLowerCase().includes(q)
    );
  }, [scopedRosterUsers, search]);

  function canModifyUserMembership(targetUser) {
    if (!canManageCampaign || !targetUser?.id) return false;
    if (!canRoleBeAllocatedLeads(targetUser.role)) return false;
    if (isFullHierarchyAdmin) return true;
    // Creator / top member has access by default and can add/remove subordinates below them
    return subordinateIds.has(String(targetUser.id));
  }

  async function handleRemoveOrToggleMember(user, currentlyAssigned) {
    if (!projectId || !user?.id) return;

    if (!canModifyUserMembership(user)) {
      onNotify?.(
        !canRoleBeAllocatedLeads(user.role)
          ? "Tenant Admin cannot be added to a campaign or allocated leads."
          : "You can only add or remove team members below you in your hierarchy."
      );
      return;
    }

    if (currentlyAssigned) {
      const userAssignedLeads = (campaignLeads || []).filter(
        (l) => String(l.assigned_to) === String(user.id)
      );
      const transferTo = transferTargetByUser[user.id] || "";

      if (userAssignedLeads.length > 0 && !transferTo) {
        onNotify?.(
          `Cannot remove ${user.full_name || user.email}: ${
            userAssignedLeads.length
          } lead(s) are assigned to them. Select another campaign member to transfer leads to first.`
        );
        return;
      }

      if (userAssignedLeads.length > 0 && transferTo) {
        const leadIds = userAssignedLeads.map((l) => l.id);
        if (session?.access_token) {
          const r = await assignInBatches(
            session.access_token,
            leadIds,
            transferTo,
            (chunk) => onPatchLeads?.(chunk, { assigned_to: transferTo })
          );
          if (r.saved < leadIds.length) {
            // Do not remove the member while some leads are still on them.
            onNotify?.(
              `Transfer stopped: ${r.saved} of ${leadIds.length} lead(s) moved. ${r.error} Member was not removed.`
            );
            await onReloadAll?.();
            return;
          }
        } else {
          onPatchLeads?.(leadIds, { assigned_to: transferTo });
        }
      }
    }

    setSavingUserId(user.id);
    const nextAssigned = !currentlyAssigned;
    try {
      if (session?.access_token) {
        if (nextAssigned) {
          const res = await safeJsonFetch("/api/campaigns/members", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              project_id: projectId,
              campaign_id: projectId,
              user_id: user.id,
              tenant_id:
                normalizedRole === "super_admin"
                  ? selectedTenantScope || undefined
                  : undefined,
            }),
          });
          if (!res.ok) {
            onNotify?.(res.data?.error || "Failed to add campaign member.");
            return;
          }
        } else {
          const params = new URLSearchParams({
            project_id: projectId,
            campaign_id: projectId,
            user_id: user.id,
          });
          if (normalizedRole === "super_admin" && selectedTenantScope) {
            params.set("tenant_id", selectedTenantScope);
          }
          const res = await safeJsonFetch(
            `/api/campaigns/members?${params.toString()}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bearer ${session.access_token}` },
            }
          );
          if (!res.ok) {
            onNotify?.(res.data?.error || "Failed to remove campaign member.");
            return;
          }
        }
      }

      onLocalMemberChange?.(user.id, nextAssigned);
      onNotify?.(
        nextAssigned
          ? `Added ${user.full_name || user.email} (${
              user.user_id || "—"
            }) to "${campaign?.name || "project"}".`
          : `Removed ${user.full_name || user.email} (${
              user.user_id || "—"
            }) from "${campaign?.name || "project"}".`
      );
      await onReloadAll?.();
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleDistributePendingLeads() {
    const memberIds = allocatableAssignedMemberIds;
    if (memberIds.length === 0) {
      onNotify?.(
        "Select at least one operational member (TL, Supervisor, or Agent) in this project to distribute pending leads."
      );
      return;
    }
    if (!Array.isArray(pendingCallLeads) || pendingCallLeads.length === 0) {
      onNotify?.("No pending leads available to distribute.");
      return;
    }

    setDistributing(true);
    try {
      const perMemberCounts = new Map(memberIds.map((id) => [id, 0]));
      const updatesByAssignee = new Map(memberIds.map((id) => [id, []]));

      for (let i = 0; i < pendingCallLeads.length; i += 1) {
        const assigneeId = memberIds[i % memberIds.length];
        updatesByAssignee.get(assigneeId).push(pendingCallLeads[i].id);
      }

      // Save on the server first, in batches; the screen only changes for what was really saved.
      let failure = "";
      for (const [assigneeId, leadIds] of updatesByAssignee.entries()) {
        if (leadIds.length === 0) continue;
        if (!session?.access_token) {
          onPatchLeads?.(leadIds, { assigned_to: assigneeId });
          perMemberCounts.set(assigneeId, leadIds.length);
          continue;
        }
        const r = await assignInBatches(
          session.access_token,
          leadIds,
          assigneeId,
          (chunk) => onPatchLeads?.(chunk, { assigned_to: assigneeId })
        );
        perMemberCounts.set(assigneeId, r.saved);
        if (r.error && !failure) failure = r.error;
      }

      const savedTotal = Array.from(perMemberCounts.values()).reduce((a, b) => a + b, 0);
      const breakdown = memberIds
        .map((id) => {
          const u = (teamUsers || []).find((x) => String(x.id) === String(id));
          const label = u?.user_id
            ? `${u.full_name || u.email} (${u.user_id})`
            : u?.full_name || u?.email || id;
          return `${label}: ${perMemberCounts.get(id) || 0}`;
        })
        .join(", ");

      onNotify?.(
        failure
          ? `Only ${savedTotal} of ${pendingCallLeads.length} lead(s) were saved (${breakdown}). Error: ${failure}`
          : `Equally distributed ${savedTotal} pending lead(s) (${breakdown}).`
      );
      await onReloadAll?.();
    } finally {
      setDistributing(false);
    }
  }

  const busy = distributing || savingUserId !== null;

  return (
    <section className="ss-panel" aria-busy={busy}>
      <div className="mb-head">
        <div>
          <h4 className="mb-title">
            Members ({allocatableAssignedMemberIds.length} of {allocatableUsers.length} assignable
            users mapped to {campaign?.name || "project"})
          </h4>
          <div className="ss-hint">
            Pending leads in project: <strong>{pendingCallLeads.length}</strong>. Use each
            member&apos;s <strong>User ID</strong> in CSV/API <code>user_id</code> assignment.
            {!isFullHierarchyAdmin && (
              <span>
                {" "}
                As campaign creator/lead, you have access by default and can add team members below
                you in your hierarchy.
              </span>
            )}
          </div>
        </div>

        <div className="mb-tools">
          <input
            className="cp-input"
            type="search"
            placeholder="Search by user ID, name, email, role..."
            aria-label="Search members"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {canManageCampaign && (
            <button
              type="button"
              className="cp-btn cp-btn--primary"
              disabled={busy || allocatableAssignedMemberIds.length === 0}
              onClick={handleDistributePendingLeads}
              title={
                allocatableAssignedMemberIds.length === 0
                  ? "Add at least one member to this campaign first"
                  : undefined
              }
            >
              {distributing
                ? "Distributing..."
                : `Distribute Pending Leads (${pendingCallLeads.length})`}
            </button>
          )}
        </div>
      </div>

      <div className="ss-tablewrap">
        <table className="ss-table">
          <thead>
            <tr>
              <th>User ID</th>
              <th>User</th>
              <th>Email</th>
              <th>Role</th>
              <th>Assigned Leads</th>
              <th>Transfer Before Remove</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((u) => {
              const isAllocatable = canRoleBeAllocatedLeads(u?.role);
              const isSelf = String(u.id) === String(profile?.id);
              const isAssigned = isAllocatable && assignedMemberIds.has(u.id);
              const canToggleThisUser = canModifyUserMembership(u);
              const userLeadCount = (campaignLeads || []).filter(
                (l) => String(l.assigned_to) === String(u.id)
              ).length;
              const otherMembers = allocatableUsers.filter(
                (other) =>
                  String(other.id) !== String(u.id) && assignedMemberIds.has(other.id)
              );
              const rowSaving = savingUserId === u.id;

              return (
                <tr key={u.id} className={isAssigned ? "mb-on" : undefined}>
                  <td data-label="User ID">
                    <code>{u.user_id || "—"}</code>
                  </td>
                  <td data-label="User">
                    <strong>{u.full_name || u.email}</strong>
                    {isSelf && !isFullHierarchyAdmin && (
                      <span className="mb-self">(Default Access)</span>
                    )}
                  </td>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Role">
                    <code>{u.role}</code>
                  </td>
                  <td data-label="Assigned Leads">
                    <span className="mb-leads">{userLeadCount}</span>
                  </td>
                  <td data-label="Transfer Before Remove">
                    {isAssigned && userLeadCount > 0 ? (
                      <select
                        className="cp-select"
                        aria-label={`Transfer leads of ${u.full_name || u.email} to`}
                        disabled={busy}
                        value={transferTargetByUser[u.id] || ""}
                        onChange={(e) =>
                          setTransferTargetByUser((prev) => ({
                            ...prev,
                            [u.id]: e.target.value,
                          }))
                        }
                      >
                        <option value="">-- Transfer to member --</option>
                        {otherMembers.map((om) => (
                          <option key={om.id} value={om.id}>
                            {om.full_name || om.email} ({om.user_id || "—"})
                          </option>
                        ))}
                      </select>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td data-label="Action">
                    {!isAllocatable ? (
                      <span className="mb-muted">—</span>
                    ) : !canToggleThisUser ? (
                      <span className="mb-muted">{isAssigned ? "Active" : "View Only"}</span>
                    ) : (
                      <button
                        type="button"
                        className={`cp-btn mb-act ss-btn-sm${isAssigned ? "" : " cp-btn--primary"}`}
                        disabled={busy}
                        onClick={() => handleRemoveOrToggleMember(u, isAssigned)}
                      >
                        {rowSaving ? "Saving..." : isAssigned ? "Remove" : "+ Add to Campaign"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {filteredUsers.length === 0 && (
              <tr className="ss-tr-plain">
                <td colSpan="7" className="ss-empty-row">
                  {search.trim()
                    ? "No users match your search."
                    : "No team users available for this campaign yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
