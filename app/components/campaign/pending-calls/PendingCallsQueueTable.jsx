"use client";

import { PhoneButton } from "@/app/components/ContactActions";
import { memo, useState } from "react";
import {
  getSecondaryDisposition,
  isFollowUpLead,
  maskPhone,
} from "./queueSelectors";

const ROWS_PER_PAGE = 50;

const FILTER_PILLS = [
  { id: "all", key: "total", label: "All" },
  { id: "follow_up", key: "followUps", label: "Follow-Ups" },
  { id: "overdue", key: "overdue", label: "Overdue" },
  { id: "fresh", key: "fresh", label: "Fresh" },
];

// One row. Memoized so typing in the search box only re-renders changed rows.
const QueueRow = memo(function QueueRow({
  lead,
  nowTick,
  handler,
  hidePhoneNumbers,
  onStartCallingQueue,
}) {
  const followUp = isFollowUpLead(lead);
  const isOverdue =
    Boolean(lead.follow_up_at) && new Date(lead.follow_up_at).getTime() <= nowTick;
  const secDisp = getSecondaryDisposition(lead);

  return (
    <tr>
      <td className="pc-td-name" data-label="Customer">
        <strong>{lead.name || "—"}</strong>
      </td>
      <td data-label="Phone">
        <PhoneButton
          shownPhone={hidePhoneNumbers ? maskPhone(lead.phone) : lead.phone}
          onClick={() => onStartCallingQueue(lead)}
        />
      </td>
      <td data-label="Queue type">
        <span
          className={`pc-tag ${
            followUp ? (isOverdue ? "pc-tag--over" : "pc-tag--fu") : "pc-tag--fresh"
          }`}
        >
          {followUp ? (isOverdue ? "Overdue Follow-Up" : "Follow-Up") : "Fresh Lead"}
        </span>
      </td>
      <td data-label="Follow-up">
        {lead.follow_up_at ? (
          <span className={isOverdue ? "pc-late" : undefined}>
            {new Date(lead.follow_up_at).toLocaleString()}
          </span>
        ) : (
          "—"
        )}
      </td>
      <td data-label="Disposition">
        <div>{lead.disposition || "—"}</div>
        {secDisp && <span className="pc-tag pc-tag--sec">{secDisp}</span>}
      </td>
      <td data-label="Assigned to">
        {handler ? (
          <span>
            {handler.full_name || handler.email}
            {handler.user_id ? ` (${handler.user_id})` : ""}
          </span>
        ) : (
          <span className="pc-muted">Unassigned</span>
        )}
      </td>
    </tr>
  );
});

export default function PendingCallsQueueTable({
  campaignName,
  counts,
  isManagerRole,
  filteredPendingLeads,
  tableLeads,
  queueTotalCount,
  queueUnassignedCount,
  queueFilter,
  setQueueFilter,
  filterSlot,
  hidePhoneNumbers,
  nowTick,
  userById,
  onStartCallingQueue,
}) {
  const [visibleRows, setVisibleRows] = useState(ROWS_PER_PAGE);

  // Rows shown in the table: only the user's own assigned leads (unassigned
  // leads are counted and called after them, but not listed).
  const rowLeads = Array.isArray(tableLeads) ? tableLeads : filteredPendingLeads;
  // Total callable queue (own + unassigned) used by "Start Calling".
  const queueTotal =
    typeof queueTotalCount === "number" ? queueTotalCount : filteredPendingLeads.length;
  const unassignedWaiting =
    typeof queueUnassignedCount === "number" ? queueUnassignedCount : 0;

  const shownLeads = rowLeads.slice(0, visibleRows);
  const hiddenCount = rowLeads.length - shownLeads.length;

  return (
    <section className="pc-stack">
      <div className="pc-panel pc-head">
        <div>
          <h3 className="pc-h">Pending Calls Queue — {campaignName || "Campaign"}</h3>
          <p className="pc-sub">
            {counts.total} pending
            {` (${counts.assignedToMe} assigned to you + ${counts.unassigned} unassigned · ${counts.followUps} follow-ups, ${counts.overdue} overdue, ${counts.fresh} fresh)`}
            .
          </p>
        </div>

        <button
          type="button"
          className="cp-btn pc-btn-go"
          onClick={() => onStartCallingQueue(null)}
          disabled={queueTotal === 0}
          title={queueTotal === 0 ? "No pending calls to start" : undefined}
        >
          ▶ Start Calling ({queueTotal})
        </button>
      </div>

      <div className="pc-panel pc-panel--soft pc-filters">
        <div className="pc-pillrow" role="group" aria-label="Queue type">
          {FILTER_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              className="pc-pill"
              aria-pressed={queueFilter === pill.id}
              onClick={() => setQueueFilter(pill.id)}
            >
              {`${pill.label} (${counts[pill.key]})`}
            </button>
          ))}
        </div>

        {filterSlot}
      </div>

      {rowLeads.length === 0 ? (
        <div className="cp-empty" role="status">
          <span className="cp-empty-icon" aria-hidden="true">
            {unassignedWaiting > 0 ? "📥" : "✅"}
          </span>
          <strong>
            {unassignedWaiting > 0 ? "Nothing assigned to you" : "No pending calls"}
          </strong>
          <span>
            {unassignedWaiting > 0
              ? `No leads are assigned to you right now. ${unassignedWaiting} unassigned lead(s) are waiting - click "Start Calling" to take them one by one.`
              : "No pending calls match the selected filter."}
          </span>
        </div>
      ) : (
        <div className="pc-tablewrap">
          <table className="pc-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Queue Type</th>
                <th>Follow-Up Time</th>
                <th>Disposition</th>
                <th>Assigned To</th>
              </tr>
            </thead>
            <tbody>
              {shownLeads.map((lead) => (
                <QueueRow
                  key={lead.id}
                  lead={lead}
                  nowTick={nowTick}
                  handler={userById[lead.assigned_to]}
                  hidePhoneNumbers={hidePhoneNumbers}
                  onStartCallingQueue={onStartCallingQueue}
                />
              ))}
              {unassignedWaiting > 0 && (
                <tr>
                  <td colSpan={6} className="pc-note pc-td-note">
                    + {unassignedWaiting} unassigned lead(s) will come up for calling
                    after your assigned leads. Each one is assigned to you when you
                    call it.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {hiddenCount > 0 && (
            <div className="pc-more">
              <button
                type="button"
                className="cp-btn"
                onClick={() => setVisibleRows((n) => n + ROWS_PER_PAGE)}
              >
                Show {Math.min(ROWS_PER_PAGE, hiddenCount)} more ({hiddenCount} left)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
