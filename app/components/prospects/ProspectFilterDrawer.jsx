"use client";

import { useState } from "react";

// One collapsible group of filters.
function Group({ id, title, open, onToggle, children }) {
  return (
    <div className="pf-group">
      <button
        type="button"
        className="pf-group-head"
        aria-expanded={open}
        aria-controls={`pf-${id}`}
        onClick={() => onToggle(id)}
      >
        <span>{title}</span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="pf-body" id={`pf-${id}`}>
          {children}
        </div>
      )}
    </div>
  );
}

export default function ProspectFilterDrawer({
  draftFilters,
  setDraftFilters,
  isAgent,
  allocationUsers = [],
  activeProjects = [],
  campaignDispositions = [],
  allSecondaryDispositionChoices = [],
  otherFieldOptions = [],
  onApply,
  onClear,
}) {
  const [openGroups, setOpenGroups] = useState({
    basic: true,
    dates: true,
    callState: true,
    otherData: true,
  });

  function toggleGroup(groupKey) {
    setOpenGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  }

  // onChange handler that writes one key of the draft filters.
  const set = (key) => (e) => setDraftFilters((f) => ({ ...f, [key]: e.target.value }));
  const setChecked = (key) => (e) => setDraftFilters((f) => ({ ...f, [key]: e.target.checked }));

  return (
    <form className="pf-form" onSubmit={onApply}>
      <Group
        id="basic"
        title="Prospect, Contact, Handler & Source"
        open={openGroups.basic}
        onToggle={toggleGroup}
      >
        <div className="pf-grid">
          <label className="dl-label">
            Name / Serial / Keyword
            <input
              className="cp-input"
              placeholder="Customer name or SN..."
              value={draftFilters.search}
              onChange={set("search")}
            />
          </label>

          <label className="dl-label">
            Contact (Phone or Email)
            <input
              className="cp-input"
              placeholder="Phone or email..."
              value={draftFilters.contact}
              onChange={set("contact")}
            />
          </label>

          <label className="dl-label">
            Source
            <input
              className="cp-input"
              placeholder="e.g. online, referral..."
              value={draftFilters.source}
              onChange={set("source")}
            />
          </label>

          {!isAgent && (
            <label className="dl-label">
              Handler / Assignee
              <select className="cp-select" value={draftFilters.assignee} onChange={set("assignee")}>
                <option value="all">All Handlers</option>
                <option value="__unassigned__">Unassigned</option>
                {allocationUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name || u.email} {u.user_id ? `(${u.user_id})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          {activeProjects.length > 1 && (
            <label className="dl-label">
              Campaign
              <select className="cp-select" value={draftFilters.project_id} onChange={set("project_id")}>
                <option value="">All Campaigns</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </Group>

      <Group
        id="dates"
        title="Created Date, Last Called & Due Date"
        open={openGroups.dates}
        onToggle={toggleGroup}
      >
        <div className="pf-grid">
          <label className="dl-label">
            Created From
            <input className="cp-input" type="date" value={draftFilters.createdFrom} onChange={set("createdFrom")} />
          </label>
          <label className="dl-label">
            Created To
            <input className="cp-input" type="date" value={draftFilters.createdTo} onChange={set("createdTo")} />
          </label>
          <label className="dl-label">
            Last Called From
            <input
              className="cp-input"
              type="date"
              value={draftFilters.lastCalledFrom}
              onChange={set("lastCalledFrom")}
            />
          </label>
          <label className="dl-label">
            Last Called To
            <input
              className="cp-input"
              type="date"
              value={draftFilters.lastCalledTo}
              onChange={set("lastCalledTo")}
            />
          </label>
          <label className="dl-label">
            Follow-Up Due Date
            <input className="cp-input" type="date" value={draftFilters.dueDate} onChange={set("dueDate")} />
          </label>
        </div>
      </Group>

      <Group
        id="callState"
        title="Status, Dispositions & Fresh Lead Flags"
        open={openGroups.callState}
        onToggle={toggleGroup}
      >
        <div className="pf-grid">
          <label className="dl-label">
            Status
            <select className="cp-select" value={draftFilters.status} onChange={set("status")}>
              <option value="all">All Statuses</option>
              <option value="new">new</option>
              <option value="contacted">contacted</option>
              <option value="follow_up">follow_up</option>
              <option value="converted">converted</option>
              <option value="closed">closed</option>
            </select>
          </label>

          <label className="dl-label">
            Disposition
            <select className="cp-select" value={draftFilters.disposition} onChange={set("disposition")}>
              <option value="all">All Dispositions</option>
              <option value="__none__">No Disposition</option>
              {campaignDispositions.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="dl-label">
            Secondary Disposition
            <select
              className="cp-select"
              value={draftFilters.secondaryDisposition}
              onChange={set("secondaryDisposition")}
            >
              <option value="all">All Secondary Dispositions</option>
              <option value="__none__">No Secondary Disposition</option>
              {allSecondaryDispositionChoices.map((secOpt) => (
                <option key={secOpt} value={secOpt}>
                  {secOpt}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="pf-checks">
          <label className="ss-check">
            <input
              type="checkbox"
              checked={draftFilters.onlyFreshCalls}
              onChange={setChecked("onlyFreshCalls")}
            />
            Only Fresh Leads (Uncalled)
          </label>
          <label className="ss-check">
            <input
              type="checkbox"
              checked={draftFilters.onlyFollowUps}
              onChange={setChecked("onlyFollowUps")}
            />
            Scheduled Follow-Ups Only
          </label>
        </div>
      </Group>

      <Group
        id="otherData"
        title="Other Data & Custom Fields"
        open={openGroups.otherData}
        onToggle={toggleGroup}
      >
        <div className="pf-grid">
          <label className="dl-label">
            Field / Parameter
            <select className="cp-select" value={draftFilters.otherKey} onChange={set("otherKey")}>
              <option value="">Select field...</option>
              {otherFieldOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="dl-label">
            Field Value
            <input
              className="cp-input"
              placeholder="Enter value to match..."
              value={draftFilters.otherValue}
              onChange={set("otherValue")}
            />
          </label>
        </div>
        {otherFieldOptions.length === 0 && (
          <div className="ss-hint">No custom fields available to filter on yet.</div>
        )}
      </Group>

      <div className="pf-actions">
        <button type="submit" className="cp-btn pf-apply">
          Apply Filter
        </button>
        <button type="button" className="cp-btn" onClick={onClear}>
          Clear
        </button>
      </div>
    </form>
  );
}
