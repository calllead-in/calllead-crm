"use client";

import { isClosedStatusLike } from "@/lib/dispositionConfig";
import { useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { confirmDialog } from "@/lib/confirmDialog";
import { canRoleMakeCalls, isTenantAdminRole } from "@/lib/hierarchy";

function maskPhone(phone) {
  const raw = String(phone || "");
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function toLocalDateTimeInputValue(dateVal) {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getTimingBadge(followUpAt, nowMs = Date.now()) {
  const ms = new Date(followUpAt).getTime();
  if (Number.isNaN(ms)) {
    return { label: "Scheduled", bg: "#f1f5f9", color: "#334155", border: "#cbd5e1" };
  }
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + 24 * 60 * 60 * 1000;

  if (ms < nowMs) {
    return { label: "Overdue", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" };
  }
  if (ms >= startOfToday && ms < endOfToday) {
    return { label: "Due Today", bg: "#fffbeb", color: "#92400e", border: "#fde68a" };
  }
  return { label: "Upcoming", bg: "#f0fdf4", color: "#166534", border: "#bbf7d0" };
}

export default function FollowUpsSection({
  session,
  profile,
  selectedTenantScope,
  activeProjects = [],
  teamUsers = [],
  leads = [],
  dispositions = [],
  forms = [],
  callFields = [],
  onReload,
  onNotify,
  onDialLead,
}) {
  const isTenantAdmin = isTenantAdminRole(profile?.role);
  const canCall = useMemo(() => canRoleMakeCalls(profile?.role), [profile?.role]);

  const [projectFilter, setProjectFilter] = useState("");
  const [timingFilter, setTimingFilter] = useState("all");
  const [dispositionFilter, setDispositionFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [hideComments, setHideComments] = useState(false);
  const [hiddenLeadIds, setHiddenLeadIds] = useState(() => new Set());
  const [showHiddenLeads, setShowHiddenLeads] = useState(false);

  const [activeCallLeadId, setActiveCallLeadId] = useState(null);
  const [callDisposition, setCallDisposition] = useState("");
  const [callSubDisposition, setCallSubDisposition] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [nextFollowUpAt, setNextFollowUpAt] = useState("");
  const [formResponses, setFormResponses] = useState({});
  const [savingId, setSavingId] = useState(null);

  const [editingLeadId, setEditingLeadId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editDisposition, setEditDisposition] = useState("");
  const [editFollowUpAt, setEditFollowUpAt] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const userById = useMemo(() => {
    const map = {};
    for (const u of teamUsers || []) {
      map[u.id] = u;
    }
    return map;
  }, [teamUsers]);

  const projectById = useMemo(() => {
    const map = {};
    for (const p of activeProjects || []) {
      map[p.id] = p;
    }
    return map;
  }, [activeProjects]);

  const projectNameById = useMemo(() => {
    const map = {};
    for (const p of activeProjects || []) {
      map[p.id] = p.name;
    }
    return map;
  }, [activeProjects]);

  const baseFollowUps = useMemo(() => {
    return (leads || []).filter((l) => {
      if (!l?.follow_up_at) return false;
      return !isClosedStatusLike(l.status);
    });
  }, [leads]);

  const timingCounts = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 24 * 60 * 60 * 1000;

    let overdue = 0;
    let today = 0;
    let upcoming = 0;

    for (const l of baseFollowUps) {
      if (projectFilter && l.project_id !== projectFilter) continue;
      if (!showHiddenLeads && hiddenLeadIds.has(l.id)) continue;
      const fuMs = new Date(l.follow_up_at).getTime();
      if (Number.isNaN(fuMs)) continue;
      if (fuMs < nowMs) overdue += 1;
      if (fuMs >= startOfToday && fuMs < endOfToday) today += 1;
      if (fuMs >= nowMs) upcoming += 1;
    }

    return { overdue, today, upcoming };
  }, [baseFollowUps, projectFilter, hiddenLeadIds, showHiddenLeads]);

  const scheduledFollowUps = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 24 * 60 * 60 * 1000;

    return baseFollowUps
      .filter((l) => {
        if (!showHiddenLeads && hiddenLeadIds.has(l.id)) return false;
        if (projectFilter && l.project_id !== projectFilter) return false;

        if (dispositionFilter !== "all") {
          if (dispositionFilter === "__none__" && l.disposition) return false;
          if (dispositionFilter !== "__none__" && (l.disposition || "") !== dispositionFilter) {
            return false;
          }
        }

        const fuMs = new Date(l.follow_up_at).getTime();
        if (!Number.isNaN(fuMs)) {
          if (timingFilter === "overdue" && fuMs >= nowMs) return false;
          if (timingFilter === "today" && (fuMs < startOfToday || fuMs >= endOfToday)) return false;
          if (timingFilter === "upcoming" && fuMs < nowMs) return false;
        }

        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const assignee = userById[l.assigned_to];
          const assigneeUid = String(assignee?.user_id || "").toLowerCase();
          const assigneeName = String(assignee?.full_name || assignee?.email || "").toLowerCase();
          const hit =
            String(l.name || "").toLowerCase().includes(q) ||
            String(l.phone || "").toLowerCase().includes(q) ||
            String(l.email || "").toLowerCase().includes(q) ||
            String(l.disposition || "").toLowerCase().includes(q) ||
            (!hideComments && String(l.notes || "").toLowerCase().includes(q)) ||
            assigneeUid.includes(q) ||
            assigneeName.includes(q);
          if (!hit) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(a.follow_up_at).getTime() - new Date(b.follow_up_at).getTime());
  }, [
    baseFollowUps,
    showHiddenLeads,
    hiddenLeadIds,
    projectFilter,
    dispositionFilter,
    timingFilter,
    search,
    userById,
    hideComments,
  ]);

  const activeCallLead = useMemo(() => {
    if (!activeCallLeadId || !canCall) return null;
    return (leads || []).find((l) => String(l.id) === String(activeCallLeadId)) || null;
  }, [leads, activeCallLeadId, canCall]);

  const editingLead = useMemo(() => {
    if (!editingLeadId) return null;
    return (leads || []).find((l) => String(l.id) === String(editingLeadId)) || null;
  }, [leads, editingLeadId]);

  const campaignDispositions = useMemo(() => {
    const targetLead = activeCallLead || editingLead;
    if (!targetLead) return dispositions || [];
    const pid = targetLead.project_id || targetLead.campaign_id;
    const scoped = (dispositions || []).filter(
      (d) => !d.project_id || String(d.project_id) === String(pid)
    );
    return scoped.length > 0 ? scoped : dispositions || [];
  }, [activeCallLead, editingLead, dispositions]);

  const selectedDispositionObj = useMemo(() => {
    return (
      campaignDispositions.find(
        (d) => String(d.name || "").toLowerCase() === String(callDisposition || "").toLowerCase()
      ) || null
    );
  }, [campaignDispositions, callDisposition]);

  const matchedForms = useMemo(() => {
    if (!activeCallLead) return [];
    const pid = activeCallLead.project_id || activeCallLead.campaign_id;
    const scoped = (forms || []).filter(
      (fm) => !fm.project_id || String(fm.project_id) === String(pid)
    );
    if (!callDisposition) return scoped;
    const byDisp = scoped.filter(
      (fm) =>
        Array.isArray(fm.linked_dispositions) &&
        fm.linked_dispositions.some(
          (dName) => String(dName).toLowerCase() === String(callDisposition).toLowerCase()
        )
    );
    return byDisp.length > 0 ? byDisp : scoped;
  }, [activeCallLead, forms, callDisposition]);

  const extraCampaignFields = useMemo(() => {
    if (!activeCallLead) return [];
    const pid = activeCallLead.project_id || activeCallLead.campaign_id;
    return (callFields || []).filter(
      (f) => f && (!f.project_id || String(f.project_id) === String(pid))
    );
  }, [activeCallLead, callFields]);

  // With the list beside an open record, ask before replacing it (opening a call also dials).
  async function okToSwitch(next) {
    const open = activeCallLead && canCall ? `call:${activeCallLead.id}` : editingLead ? `edit:${editingLead.id}` : "";
    if (open === next) return false;
    return !open || confirmDialog("Leave the open record? Anything not saved on it will be lost.");
  }

  async function openSinglePageCallView(lead) {
    if (!lead || !canCall || isTenantAdmin) return;
    if (!(await okToSwitch(`call:${lead.id}`))) return;
    setEditingLeadId(null);
    setActiveCallLeadId(lead.id);
    setCallDisposition(lead.disposition || "");
    setCallSubDisposition(lead.sub_disposition || lead.secondary_disposition || "");
    setCallNotes(lead.notes || "");
    setNextFollowUpAt("");
    const existingCustom =
      lead.custom_fields && typeof lead.custom_fields === "object" ? lead.custom_fields : {};
    setFormResponses(existingCustom);
    onDialLead?.(lead);
  }

  function closeSinglePageCallView() {
    setActiveCallLeadId(null);
    setCallDisposition("");
    setCallSubDisposition("");
    setCallNotes("");
    setNextFollowUpAt("");
    setFormResponses({});
  }

  async function openEditFollowUpView(lead) {
    if (!lead) return;
    if (!(await okToSwitch(`edit:${lead.id}`))) return;
    setActiveCallLeadId(null);
    setEditingLeadId(lead.id);
    setEditName(lead.name || "");
    setEditDisposition(lead.disposition || "");
    setEditFollowUpAt(toLocalDateTimeInputValue(lead.follow_up_at));
    setEditNotes(lead.notes || "");
  }

  function closeEditFollowUpView() {
    setEditingLeadId(null);
    setEditName("");
    setEditDisposition("");
    setEditFollowUpAt("");
    setEditNotes("");
  }

  async function handleSaveFollowUpEdit(e) {
    e.preventDefault();
    if (!editingLead?.id) return;
    setSavingId(editingLead.id);
    try {
      const payload = {
        lead_id: editingLead.id,
        id: editingLead.id,
        name: editName.trim() || editingLead.name,
        disposition: editDisposition || null,
        notes: editNotes,
        follow_up_at: editFollowUpAt
          ? new Date(editFollowUpAt).toISOString()
          : null,
        status: editFollowUpAt ? "follow_up" : editingLead.status || "contacted",
        tenant_id:
          profile?.role === "super_admin" ? selectedTenantScope || undefined : undefined,
      };

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/leads", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to update follow-up.");
          return;
        }
      }

      onNotify?.(`Updated follow-up for ${payload.name || editingLead.phone}.`);
      await onReload?.();
      closeEditFollowUpView();
    } finally {
      setSavingId(null);
    }
  }

  function toggleHideLead(leadId) {
    if (!leadId) return;
    setHiddenLeadIds((prev) => {
      const next = new Set(prev);
      if (next.has(leadId)) next.delete(leadId);
      else next.add(leadId);
      return next;
    });
  }

  async function handleSaveCallDiscussion(lead, { markCompleted = false } = {}) {
    if (!lead?.id || !canCall) return;
    setSavingId(lead.id);
    try {
      const hasFollowUpDate = Boolean(nextFollowUpAt);
      const nextStatus = markCompleted
        ? "completed"
        : hasFollowUpDate
        ? "follow_up"
        : callDisposition
        ? "contacted"
        : lead.status || "follow_up";

      const payload = {
        lead_id: lead.id,
        id: lead.id,
        status: nextStatus,
        disposition: callDisposition || lead.disposition || null,
        sub_disposition: callSubDisposition || null,
        notes: callNotes,
        custom_fields: formResponses,
        follow_up_at: markCompleted
          ? null
          : hasFollowUpDate
          ? new Date(nextFollowUpAt).toISOString()
          : lead.follow_up_at,
        last_called_at: new Date().toISOString(),
        tenant_id: profile?.role === "super_admin" ? selectedTenantScope || undefined : undefined,
      };

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/leads", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to save call update.");
          return;
        }
      }

      onNotify?.(
        markCompleted
          ? `Completed follow-up and saved call notes for ${lead.name || lead.phone}.`
          : `Saved call discussion and update for ${lead.name || lead.phone}.`
      );
      await onReload?.();
      closeSinglePageCallView();
    } finally {
      setSavingId(null);
    }
  }

  async function handleCompleteFollowUp(lead) {
    if (!lead?.id) return;
    setSavingId(lead.id);
    try {
      if (session?.access_token) {
        const res = await safeJsonFetch("/api/leads", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            lead_id: lead.id,
            id: lead.id,
            status: "completed",
            follow_up_at: null,
            tenant_id: profile?.role === "super_admin" ? selectedTenantScope || undefined : undefined,
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to mark follow-up completed.");
          return;
        }
      }

      onNotify?.(`Marked follow-up completed for ${lead.name || lead.phone}.`);
      await onReload?.();
    } finally {
      setSavingId(null);
    }
  }

  let detail = null;
  if (editingLead) {
    const hidePhone = Boolean(projectById[editingLead.project_id]?.hide_phone_numbers);
    detail = (
      <section key={`edit:${editingLead.id}`} className="fux-stack-14">
        <div
          className="fux-bar"
        >
          <div>
            <h3 className="fux-title">
              Edit Follow-Up — {editingLead.name || (hidePhone ? maskPhone(editingLead.phone) : editingLead.phone)}
            </h3>
            <div className="fux-sub">
              Campaign: <strong>{projectNameById[editingLead.project_id] || "—"}</strong> · Phone:{" "}
              <strong>{hidePhone ? maskPhone(editingLead.phone) : editingLead.phone || "—"}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={closeEditFollowUpView}
            className="fux-btn-white"
          >
            ← Back to Follow-Ups
          </button>
        </div>

        <form
          onSubmit={handleSaveFollowUpEdit}
          className="fux-form-card"
        >
          <div
            className="fux-grid"
          >
            <label className="fux-field">
              <span>Lead Name</span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="fux-control"
              />
            </label>

            <label className="fux-field">
              <span>Disposition</span>
              <select
                value={editDisposition}
                onChange={(e) => setEditDisposition(e.target.value)}
                className="fux-control-2"
              >
                <option value="">No Disposition</option>
                {campaignDispositions.map((d) => (
                  <option key={d.id || d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="fux-field">
              <span>Follow-Up Date &amp; Time</span>
              <input
                type="datetime-local"
                value={editFollowUpAt}
                onChange={(e) => setEditFollowUpAt(e.target.value)}
                className="fux-control-3"
              />
            </label>
          </div>

          <label className="fux-field">
            <span>Notes / Comment</span>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="fux-control-4"
            />
          </label>

          <div className="fux-row-end">
            <button
              type="button"
              onClick={closeEditFollowUpView}
              className="fux-btn-cancel"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingId === editingLead.id}
              className="fux-btn-save"
            >
              {savingId === editingLead.id ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </section>
    );
  }

  else if (activeCallLead && canCall) {
    const hidePhone = Boolean(projectById[activeCallLead.project_id]?.hide_phone_numbers);
    const isLeadHidden = hiddenLeadIds.has(activeCallLead.id);
    const assignee = userById[activeCallLead.assigned_to];
    const secondaryOpts = Array.isArray(selectedDispositionObj?.secondary_options)
      ? selectedDispositionObj.secondary_options
      : [];

    const dynamicFields = [];
    const seenKeys = new Set();
    for (const fm of matchedForms) {
      for (const ff of fm.fields || []) {
        const k = ff.key || ff.label;
        if (!k || seenKeys.has(k)) continue;
        seenKeys.add(k);
        dynamicFields.push(ff);
      }
    }
    for (const cf of extraCampaignFields) {
      const k = cf.field_key || cf.key || cf.label;
      if (!k || seenKeys.has(k)) continue;
      seenKeys.add(k);
      dynamicFields.push({
        key: k,
        label: cf.label || k,
        field_type: cf.field_type || "text",
        options: cf.options || [],
      });
    }

    detail = (
      <section key={`call:${activeCallLead.id}`} className="fux-stack-16">
        <div
          className="fux-bar-2"
        >
          <div className="fux-row-10">
            <button
              type="button"
              onClick={closeSinglePageCallView}
              className="fux-btn-white"
            >
              ← Back to Follow-Ups
            </button>
            <div>
              <h3 className="fux-title-2">
                Call Workspace — {activeCallLead.name || "Unnamed Prospect"}
              </h3>
              <div className="fux-sub-2">
                Campaign: <strong>{projectNameById[activeCallLead.project_id] || "—"}</strong> ·
                Scheduled Follow-Up:{" "}
                <strong>{new Date(activeCallLead.follow_up_at).toLocaleString()}</strong>
              </div>
            </div>
          </div>

          <div className="fux-row">
            <button
              type="button"
              onClick={() => setHideComments((prev) => !prev)}
              className={`fux-btn-toggle${hideComments ? " is-on" : ""}`}
            >
              {hideComments ? "Show Comment" : "Hide Comment"}
            </button>

            <button
              type="button"
              onClick={() => toggleHideLead(activeCallLead.id)}
              className={`fux-btn-toggle is-blue${isLeadHidden ? " is-on" : ""}`}
            >
              {isLeadHidden ? "Unhide Prospect" : "Hide Prospect"}
            </button>
          </div>
        </div>

        <div
          className="fux-cols"
        >
          <div
            className="fux-card"
          >
            <strong className="fux-strong">Prospect &amp; Call Summary</strong>

            <div className="fux-info">
              <div>
                <span className="fux-muted">Phone: </span>
                <strong className="fux-strong">
                  {hidePhone ? maskPhone(activeCallLead.phone) : activeCallLead.phone || "—"}
                </strong>
              </div>
              {activeCallLead.email && (
                <div>
                  <span className="fux-muted">Email: </span>
                  <span>{activeCallLead.email}</span>
                </div>
              )}
              <div>
                <span className="fux-muted">Assigned Agent: </span>
                <span>
                  {assignee ? assignee.full_name || assignee.email || assignee.user_id : "Unassigned"}
                </span>
              </div>
              <div>
                <span className="fux-muted">Current Disposition: </span>
                <strong>{activeCallLead.disposition || "No Disposition"}</strong>
              </div>
            </div>

            {!hideComments ? (
              <div
                className="fux-note"
              >
                <div className="fux-note-head">
                  Previous Discussion / Notes
                </div>
                {activeCallLead.notes ? (
                  <div className="fux-prewrap">{activeCallLead.notes}</div>
                ) : (
                  <span className="fux-faint">No previous notes recorded.</span>
                )}
              </div>
            ) : (
              <div
                className="fux-hint"
              >
                Comment / notes hidden by agent preference.
              </div>
            )}
          </div>

          <div
            className="fux-card-2"
          >
            <strong className="fux-strong">
              Capture Call Outcome &amp; Relevant Discussion
            </strong>

            <div className="fux-grid-2">
              <label className="fux-field-2">
                <span>Disposition</span>
                <select
                  value={callDisposition}
                  onChange={(e) => {
                    setCallDisposition(e.target.value);
                    setCallSubDisposition("");
                  }}
                  className="fux-control-2"
                >
                  <option value="">Select disposition...</option>
                  {campaignDispositions.map((d) => (
                    <option key={d.id || d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>

              {secondaryOpts.length > 0 && (
                <label className="fux-field-2">
                  <span>Sub-Disposition</span>
                  <select
                    value={callSubDisposition}
                    onChange={(e) => setCallSubDisposition(e.target.value)}
                    className="fux-control-2"
                  >
                    <option value="">Select option...</option>
                    {secondaryOpts.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="fux-field-2">
                <span>Next Follow-Up (Optional)</span>
                <input
                  type="datetime-local"
                  value={nextFollowUpAt}
                  onChange={(e) => setNextFollowUpAt(e.target.value)}
                  className="fux-control-5"
                />
              </label>
            </div>

            {dynamicFields.length > 0 && (
              <div
                className="fux-grid-box"
              >
                {dynamicFields.map((ff) => {
                  const fieldKey = ff.key || ff.label;
                  const val = formResponses[fieldKey] ?? "";
                  const opts = Array.isArray(ff.options) ? ff.options : [];
                  return (
                    <label
                      key={fieldKey}
                      className="fux-field-2"
                    >
                      <span>{ff.label || fieldKey}</span>
                      {ff.field_type === "select" && opts.length > 0 ? (
                        <select
                          value={val}
                          onChange={(e) =>
                            setFormResponses((prev) => ({ ...prev, [fieldKey]: e.target.value }))
                          }
                          className="fux-control-6"
                        >
                          <option value="">Select...</option>
                          {opts.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={ff.field_type === "number" ? "number" : ff.field_type === "date" ? "date" : "text"}
                          value={val}
                          onChange={(e) =>
                            setFormResponses((prev) => ({ ...prev, [fieldKey]: e.target.value }))
                          }
                          className="fux-control-6"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            <label className="fux-field-2">
              <span>Discussion / Call Notes</span>
              <textarea
                rows={4}
                placeholder="Write relevant call discussion, objection, commitment, or next steps..."
                value={callNotes}
                onChange={(e) => setCallNotes(e.target.value)}
                className="fux-textarea"
              />
            </label>

            <div className="fux-row-end-2">
              <button
                type="button"
                disabled={savingId === activeCallLead.id}
                onClick={() => handleSaveCallDiscussion(activeCallLead, { markCompleted: false })}
                className="fux-btn-save-2"
              >
                {savingId === activeCallLead.id ? "Saving..." : "Save Call & Discussion"}
              </button>

              <button
                type="button"
                disabled={savingId === activeCallLead.id}
                onClick={() => handleSaveCallDiscussion(activeCallLead, { markCompleted: true })}
                className="fux-btn-cancel-2"
              >
                Save &amp; Mark Completed
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className={detail ? "pb-split" : undefined}>
    <section className="fux-stack-14 fu-list">
      <div
        className="fux-bar-3"
      >
        <div className="fux-row-10">
          <h3 className="fux-title">
            Scheduled Follow-Ups ({scheduledFollowUps.length})
          </h3>
          <button
            type="button"
            onClick={() => setHideComments((prev) => !prev)}
            className={`fux-btn-toggle is-sm${hideComments ? " is-on" : ""}`}
          >
            {hideComments ? "Show Comment" : "Hide Comment"}
          </button>
          {hiddenLeadIds.size > 0 && (
            <button
              type="button"
              onClick={() => setShowHiddenLeads((prev) => !prev)}
              className={`fux-btn-toggle is-sm is-blue${showHiddenLeads ? " is-on" : ""}`}
            >
              {showHiddenLeads
                ? `Hide Hidden (${hiddenLeadIds.size})`
                : `Show Hidden (${hiddenLeadIds.size})`}
            </button>
          )}
        </div>

        <div className="fux-row-2">
          <button
            type="button"
            onClick={() => setTimingFilter(timingFilter === "overdue" ? "all" : "overdue")}
            className={`fux-pill is-overdue${timingFilter === "overdue" ? " is-active" : ""}`}
          >
            Overdue: {timingCounts.overdue}
          </button>
          <button
            type="button"
            onClick={() => setTimingFilter(timingFilter === "today" ? "all" : "today")}
            className={`fux-pill is-today${timingFilter === "today" ? " is-active" : ""}`}
          >
            Due Today: {timingCounts.today}
          </button>
          <button
            type="button"
            onClick={() => setTimingFilter(timingFilter === "upcoming" ? "all" : "upcoming")}
            className={`fux-pill is-upcoming${timingFilter === "upcoming" ? " is-active" : ""}`}
          >
            Upcoming: {timingCounts.upcoming}
          </button>
        </div>
      </div>

      <div
        className="fux-filters"
      >
        <select aria-label="Campaign filter"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="fux-control-7"
        >
          <option value="">All Active Campaigns</option>
          {(activeProjects || []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select aria-label="Timing filter"
          value={timingFilter}
          onChange={(e) => setTimingFilter(e.target.value)}
          className="fux-control-7"
        >
          <option value="all">All Follow-Up Times</option>
          <option value="overdue">Overdue</option>
          <option value="today">Due Today</option>
          <option value="upcoming">Upcoming</option>
        </select>

        <select aria-label="Disposition filter"
          value={dispositionFilter}
          onChange={(e) => setDispositionFilter(e.target.value)}
          className="fux-control-7"
        >
          <option value="all">All Dispositions</option>
          <option value="__none__">No Disposition</option>
          {(dispositions || []).map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>

        <input aria-label="Search name, phone, user ID, notes..."
          placeholder="Search name, phone, user ID, notes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="fux-search"
        />

        {(projectFilter || timingFilter !== "all" || dispositionFilter !== "all" || search) && (
          <button
            type="button"
            onClick={() => {
              setProjectFilter("");
              setTimingFilter("all");
              setDispositionFilter("all");
              setSearch("");
            }}
            className="fux-btn-white-2"
          >
            Reset
          </button>
        )}
      </div>

      <div
        className="fux-table-wrap"
      >
        <table className="fux-table">
          <thead>
            <tr className="fux-thead">
              <th>Lead</th>
              <th>Phone</th>
              <th>Campaign</th>
              <th>Assigned User</th>
              <th>Disposition</th>
              <th>Follow-Up Schedule</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {scheduledFollowUps.map((l, idx) => {
              const badge = getTimingBadge(l.follow_up_at);
              const hidePhone = Boolean(projectById[l.project_id]?.hide_phone_numbers);
              const assignee = userById[l.assigned_to];
              const isLeadHidden = hiddenLeadIds.has(l.id);

              return (
                <tr
                  key={l.id}
                  data-timing={badge.label}
                  className={`fux-tr${isLeadHidden ? " is-hidden" : ""}${String(l.id) === String(activeCallLeadId ?? editingLeadId) ? " is-open" : ""}`}
                >
                  <td data-label="Lead">
                    <div className="fux-lead">{l.name}</div>
                    {l.email && <div className="fux-meta">{l.email}</div>}
                    {!hideComments && l.notes && (
                      <div className="fux-meta-2">{l.notes}</div>
                    )}
                  </td>
                  <td data-label="Phone" className="fux-nowrap">
                    <strong>{hidePhone ? maskPhone(l.phone) : l.phone}</strong>
                  </td>
                  <td data-label="Campaign">{projectNameById[l.project_id] || "-"}</td>
                  <td data-label="Assigned User">
                    {assignee ? (
                      <div>
                        <div>{assignee.full_name || assignee.email}</div>
                        {assignee.user_id && (
                          <code className="fux-code">{assignee.user_id}</code>
                        )}
                      </div>
                    ) : (
                      <span className="fux-faint">Unassigned</span>
                    )}
                  </td>
                  <td data-label="Disposition">
                    <span
                      className="fux-chip"
                    >
                      {l.disposition || "No Disposition"}
                    </span>
                  </td>
                  <td data-label="Follow-Up Schedule">
                    <span
                      className="fux-badge"
                      style={{ "--fux-bg": badge.bg, "--fux-c": badge.color, "--fux-bd": badge.border }}
                    >
                      {badge.label}
                    </span>
                    <div className="fux-meta-3">
                      {new Date(l.follow_up_at).toLocaleString()}
                    </div>
                  </td>
                  <td data-label="Actions">
                    <div className="fux-row-6">
                      {canCall && !isTenantAdmin && (
                        <button
                          type="button"
                          onClick={() => openSinglePageCallView(l)}
                          className="fux-btn-done"
                        >
                          Call
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={savingId === l.id}
                        onClick={() => handleCompleteFollowUp(l)}
                        className="fux-btn-soft"
                      >
                        {savingId === l.id ? "Saving..." : "Complete"}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditFollowUpView(l)}
                        className="fux-btn-white-3"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleHideLead(l.id)}
                        className="fux-btn-ghost"
                      >
                        {isLeadHidden ? "Unhide" : "Hide"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {scheduledFollowUps.length === 0 && (
              <tr>
                <td colSpan={7} className="fux-empty">
                  No follow-ups match the selected filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
    {detail && <aside className="pb-detail" aria-label="Open follow-up">{detail}</aside>}
    </div>
  );
}
