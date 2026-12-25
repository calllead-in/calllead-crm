"use client";

import Skeleton from "@/app/components/Skeleton";
import { cleanApproverDisplay, formatApprover } from "@/lib/approverLabel";
import { useCallback, useEffect, useMemo, useState } from "react";
import RecordsToolbar from "@/app/components/billing/RecordsToolbar";
import { DEFAULT_DATE_FILTER, matchesDateFilter, downloadRecords, fullAddress } from "@/lib/billingRecords";
import { confirmDialog, promptDialog } from "@/lib/confirmDialog";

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
    return "CallLead Technologies";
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

  // Name first, never the internal ID: "Sachin (Billing)".
  const cleaned = cleanApproverDisplay(explicitDisplay);
  if (approverName) return formatApprover({ name: approverName, role: roleTitle });
  if (cleaned) return cleaned;
  if (roleTitle) return roleTitle;
  if (/trial/i.test(reason)) return "System Trial";
  return "—";
}

export default function LicenseHistoryTab({
  tenants = [],
  licenseHistory = [],
  isAuditViewer,
  isCustomerView,
  session,
  onNotify,
}) {
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyTenantFilter, setHistoryTenantFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [reminderFilter, setReminderFilter] = useState("all");
  const [remote, setRemote] = useState(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [emailOverride, setEmailOverride] = useState({});
  const token = session?.access_token || "";
  const showAddress = tenants.some((t) => fullAddress(t));

  // Platform staff: load licences of ALL tenants (not just the tenant picked in the header) + reminder state.
  const loadAll = useCallback(async () => {
    if (!isAuditViewer || !token) return;
    setLoadingAll(true);
    try {
      const res = await fetch("/api/license-expiry-reminder?include=licenses", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      setRemote(res.ok && Array.isArray(json.licenses) ? json : null);
    } catch {
      setRemote(null);
    } finally {
      setLoadingAll(false);
    }
  }, [isAuditViewer, token]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const reminderById = useMemo(
    () => new Map((remote?.items || []).map((i) => [String(i.license_period_id), i])),
    [remote]
  );
  const rows = remote?.licenses || licenseHistory;
  const summary = remote?.summary || { needs_action: 0, sent: 0, covered: 0, total: 0 };

  const sendReminder = useCallback(
    async (rem) => {
      const id = String(rem.license_period_id);
      setBusyId(id);
      try {
        const res = await fetch("/api/license-expiry-reminder", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ license_period_id: id, to_email: emailOverride[id] || "" }),
        });
        const json = await res.json().catch(() => ({}));
        onNotify?.(res.ok ? json.message || "Reminder sent." : json.error || "Could not send reminder.");
        await loadAll();
        if (typeof window !== "undefined") window.dispatchEvent(new Event("license-reminders-changed"));
        return res.ok;
      } catch (e) {
        onNotify?.(e?.message || "Could not send reminder.");
        return false;
      } finally {
        setBusyId("");
      }
    },
    [token, emailOverride, onNotify, loadAll]
  );

  const sendAllPending = useCallback(async () => {
    const pending = (remote?.items || []).filter((i) => i.state === "needs" && (emailOverride[i.license_period_id] || i.recipient?.email));
    if (pending.length === 0) return;
    if (!(await confirmDialog(`Send today's reminder to ${pending.length} tenant(s)?`))) return;
    let ok = 0;
    for (const rem of pending) {
      if (await sendReminder(rem)) ok += 1;
    }
    onNotify?.(`Reminders sent: ${ok} of ${pending.length}.`);
  }, [remote, emailOverride, sendReminder, onNotify]);

  const editEmail = async (rem) => {
    const id = String(rem.license_period_id);
    const current = emailOverride[id] || rem.recipient?.email || "";
    const next = await promptDialog("Send the reminder to this email:", current);
    if (next === null) return;
    setEmailOverride((m) => ({ ...m, [id]: next.trim() }));
  };

  const historyTenantOptions = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(rows) ? rows : []) {
      const label = resolveTenantNameFromRecord(item, tenants);
      const key = String(item.tenant_id || label);
      map.set(key, label);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rows, tenants]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const fromMs = periodFrom ? new Date(`${periodFrom}T00:00:00`).getTime() : null;
    const toMs = periodTo ? new Date(`${periodTo}T23:59:59.999`).getTime() : null;

    return (Array.isArray(rows) ? rows : []).filter((item) => {
      if (reminderFilter !== "all") {
        const rem = reminderById.get(String(item.id));
        if (!rem) return false;
        if (reminderFilter !== "expiring" && rem.state !== reminderFilter) return false;
      }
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
  }, [rows, reminderFilter, reminderById, historySearch, historyFilter, historyTenantFilter, dateFilter, periodFrom, periodTo, tenants, isCustomerView]);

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
            <select aria-label="Tenant filter"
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
          <input aria-label="Search tenant, approver, receipt ID..."
            type="text"
            name="license_history_search"
            autoComplete="off"
            placeholder="Search tenant, approver, receipt ID..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            className="s8-control-22"
          />
          <select aria-label="History filter"
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            className="s8-control-21"
          >
            <option value="all">All Validity States</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="scheduled">Scheduled</option>
          </select>
          <span className="s8-text ix-22" title="Shows licences whose validity overlaps these dates">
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

      {isAuditViewer && remote && (
        <div className="rm-panel">
          <div className="rm-chips">
            {[
              ["all", "All licenses", null],
              ["needs", "Reminder pending", summary.needs_action],
              ["sent", "Sent for today's stage", summary.sent],
              ["covered", "Renewed (no reminder)", summary.covered],
              ["expiring", "All expiring in 5 days", summary.total],
            ].map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                className={`rm-chip${reminderFilter === key ? " rm-chip-on" : ""}${key === "needs" && count > 0 ? " rm-chip-warn" : ""}`}
                onClick={() => setReminderFilter(key)}
              >
                {label}{count === null ? "" : ` (${count})`}
              </button>
            ))}
          </div>
          <div className="rm-panel-row">
            <span className="s8-text">
              Auto emails go out at 5 days and in the last 24 hours. Days 4, 3 and 2 can be sent manually. Each day is sent only once per license.
            </span>
            {summary.needs_action > 0 && (
              <button type="button" className="rm-btn" disabled={Boolean(busyId)} onClick={sendAllPending}>
                Send all pending ({summary.needs_action})
              </button>
            )}
          </div>
        </div>
      )}
      {isAuditViewer && loadingAll && !remote && <Skeleton label="Loading licenses of all tenants…" />}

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
              {showAddress && <th className="s8-cell-7">Billing Address</th>}
              <th className="s8-cell-7">Seats</th>
              <th className="s8-cell-7">Validity Status</th>
              <th className="s8-cell-7">Transaction Date</th>
              <th className="s8-cell-7">Valid From</th>
              <th className="s8-cell-7">Valid Till</th>
              <th className="s8-cell-7">Remaining</th>
              <th className="s8-cell-7">{isAuditViewer ? "Approved By (Name & Role)" : "Approval"}</th>
              <th className="s8-cell-7">License / Receipt Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredHistory.length === 0 ? (
              <tr>
                <td colSpan={10} className="s8-cell-8">No license history entries match your filter.</td>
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
                    {showAddress && <td className="s8-cell-7">{fullAddress(tenants.find((t) => String(t.id) === String(item.tenant_id)))}</td>}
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
                      {item.transaction_date ? formatDateTime(item.transaction_date) : <span className="ix-101">{formatDateTime(item.created_at)} *</span>}
                    </td>
                    <td className="s8-cell-11">{formatDateTime(item.starts_at)}</td>
                    <td className="s8-cell-11">{formatDateTime(item.ends_at)}</td>
                    <td className="s8-cell-18">{status.tone === "expired" ? "Expired" : getRemainingDays(item.ends_at)}</td>
                    <td className="s8-cell-17">{approverLabel}</td>
                    <td className="s8-cell-19">
                      {item.reason || "License allocation"}
                      {isAuditViewer && reminderById.get(String(item.id)) && (() => {
                        const rem = reminderById.get(String(item.id));
                        const rid = String(rem.license_period_id);
                        const to = emailOverride[rid] || rem.recipient?.email || "";
                        return (
                          <div className="rm-box">
                            {rem.covered ? (
                              <span className="rm-note">Renewal already added, no reminder needed.</span>
                            ) : (
                              <>
                                <div className="rm-stage">
                                  {rem.stage === 1 ? "Final 24 hours" : `${rem.stage} days left`}
                                </div>
                                {rem.current_stage_sent ? (
                                  <span className="rm-sent">
                                    ✓ Day {rem.stage} reminder sent {formatDateTime(rem.sent_stages.find((x) => x.stage === rem.stage)?.sent_at)}
                                  </span>
                                ) : (
                                  <button type="button" className="rm-btn" disabled={busyId === rid || !to} onClick={() => sendReminder(rem)}>
                                    {busyId === rid ? "Sending…" : rem.stage === 1 ? "Send final reminder" : `Send day-${rem.stage} reminder`}
                                  </button>
                                )}
                                <div className="rm-to">
                                  {to ? `To: ${to}` : "No email on file"}{" "}
                                  <button type="button" className="rm-link" onClick={() => editEmail(rem)}>change</button>
                                </div>
                              </>
                            )}
                            {rem.sent_stages.length > 0 && (
                              <ul className="rm-log">
                                {rem.sent_stages.map((x, i) => (
                                  <li key={i}>Day {x.stage}: {formatDateTime(x.sent_at)} ({x.mode === "auto" ? "auto" : "manual"})</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <p className="s8-text ix-102">
        * No linked payment (manual or trial licence): the date shown is when the licence was created.
      </p>
    </div>
  );
}
