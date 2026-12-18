"use client";

import { useMemo, useState } from "react";
import RecordsToolbar from "@/app/components/billing/RecordsToolbar";
import { DEFAULT_DATE_FILTER, matchesDateFilter, downloadRecords } from "@/lib/billingRecords";

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function getLicenseValidityStatus(period) {
  const now = Date.now();
  const start = period?.starts_at ? new Date(period.starts_at).getTime() : 0;
  const end = period?.ends_at ? new Date(period.ends_at).getTime() : 0;
  if (end && end < now) return { label: "Expired", tone: "expired" };
  if (start && start > now) return { label: "Scheduled", tone: "scheduled" };
  return { label: "Active", tone: "active" };
}

function getRemainingDays(endsAt) {
  if (!endsAt) return "—";
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (diffMs <= 0) return "0 days";
  return `${Math.ceil(diffMs / (1000 * 60 * 60 * 24))} days left`;
}

export function resolveTenantNameFromRecord(item, tenants = []) {
  if (item?.tenant_name) return item.tenant_name;
  const matched = (tenants || []).find((t) => String(t.id) === String(item?.tenant_id));
  if (matched?.name) return matched.name;
  const reasonStr = String(item?.reason || "");
  const parenMatch = reasonStr.match(/\(([^()]+)\)/);
  if (parenMatch?.[1]) return parenMatch[1];
  if (String(item?.tenant_id || "").toLowerCase() === "1d6f9b9e-5a55-4352-a8c2-f5b51c74827e") {
    return "Simple2call";
  }
  return item?.tenant_id ? `Tenant (${String(item.tenant_id).slice(0, 8)})` : "Global / Unassigned";
}

function resolveApproverDisplay(item, { isCustomerView = false } = {}) {
  const explicitDisplay = String(item?.approved_by_display || "").trim();
  const approverName = String(item?.approved_by_name || item?.approved_by_email || "").trim();
  const approverUserId = String(item?.approved_by_user_id || "").trim();
  const approverRole = String(item?.approved_by_role || item?.approver_role || "").trim().toLowerCase();
  const approverId = String(
    item?.approved_by_id || item?.approved_by || item?.changed_by_id || item?.changed_by || ""
  ).trim();
  const reason = String(item?.reason || "");

  const isBillingApprover =
    approverRole === "billing" ||
    approverRole === "billing_admin" ||
    /billing/i.test(explicitDisplay) ||
    /billing/i.test(reason);

  const isSuperAdminApprover =
    approverRole === "super_admin" ||
    /super\s*admin/i.test(explicitDisplay) ||
    /super\s*admin/i.test(reason);

  if (isCustomerView) {
    if (isBillingApprover) return "Approved by Billing Admin";
    if (isSuperAdminApprover) return "Approved by Super Admin";
    if (/noc|support/i.test(reason)) return "Approved by NOC (Support Team)";
    if (/trial/i.test(reason)) return "System Trial";
    return explicitDisplay || approverName || "—";
  }

  const roleTitle = isBillingApprover
    ? "Billing"
    : isSuperAdminApprover
    ? "Super Admin"
    : approverRole || (explicitDisplay ? "Admin" : "");

  const idPart = approverUserId || approverId;
  if (roleTitle && approverName && idPart) return `${roleTitle} — ${approverName} (ID: ${idPart})`;
  if (roleTitle && idPart) return `${roleTitle} (ID: ${idPart})`;
  if (explicitDisplay) return idPart && !explicitDisplay.includes(idPart) ? `${explicitDisplay} (ID: ${idPart})` : explicitDisplay;
  if (approverName && idPart) return `${approverName} (ID: ${idPart})`;
  if (idPart) return `ID: ${idPart}`;
  if (roleTitle) return roleTitle;
  if (/trial/i.test(reason)) return "System Trial";
  return "—";
}

const REMINDER_WINDOW_MS = 5 * 24 * 60 * 60 * 1000;

function isWithinReminderWindow(period) {
  if (!period?.ends_at) return false;
  const diff = new Date(period.ends_at).getTime() - Date.now();
  return diff > 0 && diff <= REMINDER_WINDOW_MS;
}

export default function LicenseHistoryTab({
  tenants = [],
  licenseHistory = [],
  isAuditViewer,
  isCustomerView,
  session,
  onNotify,
}) {
  const [remindingId, setRemindingId] = useState(null);
  const [reminderNote, setReminderNote] = useState({});
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyTenantFilter, setHistoryTenantFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");

  const historyTenantOptions = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(licenseHistory) ? licenseHistory : []) {
      const label = resolveTenantNameFromRecord(item, tenants);
      const key = String(item.tenant_id || label);
      map.set(key, label);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [licenseHistory, tenants]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const fromMs = periodFrom ? new Date(`${periodFrom}T00:00:00`).getTime() : null;
    const toMs = periodTo ? new Date(`${periodTo}T23:59:59.999`).getTime() : null;

    return (Array.isArray(licenseHistory) ? licenseHistory : []).filter((item) => {
      const status = getLicenseValidityStatus(item);
      if (historyFilter !== "all" && status.tone !== historyFilter) return false;
      const tenantName = resolveTenantNameFromRecord(item, tenants);
      const tenantKey = String(item.tenant_id || tenantName);
      if (historyTenantFilter !== "all" && tenantKey !== historyTenantFilter) return false;

      const txDate = item.transaction_date || item.starts_at || item.created_at;
      if (!matchesDateFilter(txDate, dateFilter)) return false;

      if (fromMs || toMs) {
        const s = item.starts_at ? new Date(item.starts_at).getTime() : -Infinity;
        const e = item.ends_at ? new Date(item.ends_at).getTime() : Infinity;
        if (fromMs && e < fromMs) return false;
        if (toMs && s > toMs) return false;
      }

      if (!q) return true;
      const approverText = resolveApproverDisplay(item, { isCustomerView });
      const hay = [tenantName, approverText, item.reason, item.id, item.tenant_id, item.seat_count]
        .filter((v) => v !== undefined && v !== null)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [licenseHistory, historySearch, historyFilter, historyTenantFilter, dateFilter, periodFrom, periodTo, tenants, isCustomerView]);

  async function sendExpiryReminder(period) {
    if (!session?.access_token || remindingId) return;
    setRemindingId(period.id);
    try {
      const res = await fetch("/api/license-expiry-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ license_period_id: period.id }),
      });
      const data = await res.json().catch(() => ({}));
      const msg = res.ok ? data.message || "Reminder sent." : data.error || "Could not send reminder.";
      setReminderNote((prev) => ({ ...prev, [period.id]: { ok: res.ok, skipped: !!data.skipped, msg } }));
      onNotify?.(msg);
    } catch (e) {
      const msg = e?.message || "Could not send reminder.";
      setReminderNote((prev) => ({ ...prev, [period.id]: { ok: false, msg } }));
      onNotify?.(msg);
    } finally {
      setRemindingId(null);
    }
  }

  return (
    <div className="s8-card-17">
      <div className="s8-bar-4">
        <div>
          <h3 className="s8-heading-8">License History &amp; Validity ({filteredHistory.length})</h3>
          <p className="s8-text">
            {isAuditViewer
              ? "Inspect tenant name, seat allocations, transaction dates, validity periods, approver details, and receipt/tracking IDs."
              : "Inspect your tenant seat allocations, transaction dates, validity periods, approval status, and receipt/tracking IDs."}
          </p>
        </div>

        <div className="s8-row-2">
          {isAuditViewer && historyTenantOptions.length > 0 && (
            <select
              value={historyTenantFilter}
              onChange={(e) => setHistoryTenantFilter(e.target.value)}
              className="s8-control-21"
            >
              <option value="all">All Tenants</option>
              {historyTenantOptions.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          <input
            type="text"
            name="license_history_search"
            autoComplete="off"
            placeholder="Search tenant, approver, receipt ID..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            className="s8-control-22"
          />
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            className="s8-control-21"
          >
            <option value="all">All Validity States</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="scheduled">Scheduled</option>
          </select>
          <span className="s8-text" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} title="Shows licences whose validity overlaps these dates">
            <span>License period:</span>
            <input type="date" aria-label="License period from" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} className="s8-control-21" />
            <span>to</span>
            <input type="date" aria-label="License period to" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} className="s8-control-21" />
            {(periodFrom || periodTo) && (
              <button type="button" className="s8-btn-29" onClick={() => { setPeriodFrom(""); setPeriodTo(""); }}>Clear</button>
            )}
          </span>
        </div>
      </div>

      {isAuditViewer && (
        <RecordsToolbar
          filter={dateFilter}
          onFilter={setDateFilter}
          totalCount={filteredHistory.length}
          downloadLabel="Download CSV"
          onDownload={() =>
            downloadRecords({
              kind: "license",
              items: filteredHistory,
              tenants,
              resolveApprover: (item) => resolveApproverDisplay(item, { isCustomerView }),
            })
          }
        />
      )}

      <div className="s8-scroll">
        <table className="s8-table-2">
          <thead>
            <tr className="s8-thead-2">
              <th className="s8-cell-7">Tenant</th>
              <th className="s8-cell-7">Seats</th>
              <th className="s8-cell-7">Validity Status</th>
              <th className="s8-cell-7">Transaction Date</th>
              <th className="s8-cell-7">Valid From</th>
              <th className="s8-cell-7">Valid Till</th>
              <th className="s8-cell-7">Remaining</th>
              <th className="s8-cell-7">{isAuditViewer ? "Approved By (ID, Name & Role)" : "Approval"}</th>
              <th className="s8-cell-7">License / Receipt Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredHistory.length === 0 ? (
              <tr>
                <td colSpan={9} className="s8-cell-8">No license history entries match your filter.</td>
              </tr>
            ) : (
              filteredHistory.map((item, idx) => {
                const status = getLicenseValidityStatus(item);
                const seats = Number(item.seat_count ?? item.seats_added ?? 0);
                const tenantName = resolveTenantNameFromRecord(item, tenants);
                const approverLabel = resolveApproverDisplay(item, { isCustomerView });
                return (
                  <tr key={item.id || idx} className="s8-thead-5">
                    <td className="s8-cell-15">{tenantName}</td>
                    <td className="s8-cell-15">{seats >= 0 ? `+${seats}` : seats} seats</td>
                    <td className="s8-cell-7">
                      <span
                        className="s8-text-13"
                        style={{
                          "--s8-background": status.tone === "active" ? "#dcfce7" : status.tone === "expired" ? "#fee2e2" : "#fef9c3",
                          "--s8-color": status.tone === "active" ? "#166534" : status.tone === "expired" ? "#991b1b" : "#854d0e",
                        }}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td className="s8-cell-11" title={item.transaction_date ? "Payment / transaction date" : "No linked payment (manual or trial licence) - showing when this licence was created"}>
                      {item.transaction_date ? formatDateTime(item.transaction_date) : <span style={{ opacity: 0.6 }}>{formatDateTime(item.created_at)} *</span>}
                    </td>
                    <td className="s8-cell-11">{formatDateTime(item.starts_at)}</td>
                    <td className="s8-cell-11">{formatDateTime(item.ends_at)}</td>
                    <td className="s8-cell-18">{status.tone === "expired" ? "Expired" : getRemainingDays(item.ends_at)}</td>
                    <td className="s8-cell-17">{approverLabel}</td>
                    <td className="s8-cell-19">
                      {item.reason || "License allocation"}
                      {isAuditViewer && isWithinReminderWindow(item) && (
                        <div className="lh-remind">
                          <button
                            type="button"
                            className="lh-remind-btn"
                            disabled={remindingId === item.id}
                            onClick={() => sendExpiryReminder(item)}
                          >
                            {remindingId === item.id ? "Sending…" : "Send Expiry Reminder"}
                          </button>
                          {reminderNote[item.id] && (
                            <span className={`lh-remind-note ${reminderNote[item.id].ok ? "is-ok" : "is-err"}`}>
                              {reminderNote[item.id].msg}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <p className="s8-text" style={{ marginTop: 8, fontSize: 12 }}>
        * No linked payment (manual or trial licence): the date shown is when the licence was created.
      </p>
    </div>
  );
}
