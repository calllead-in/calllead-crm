"use client";

import { useEffect, useState } from "react";
import ReportGraph from "@/app/components/reports/ReportGraph";
import ReportChartsPanel from "@/app/components/reports/ReportChartsPanel";
import { providerLabel } from "@/lib/brand";
import CallSourceBadge, { DirectionPill, StatusPill } from "@/app/components/CallSourceBadge";
import { normalizeCallDirection, normalizeCallStatus, formatDuration as formatCallDuration } from "@/lib/callClassification";
import { exportRowsToCsv, formatDuration } from "@/app/components/reports/reportHelpers";

export default function ReportTablesAndExports({
  originBreakdown = [],
  activeReportTab,
  isAgentRole,
  dateStamp,
  maxDateYmd = "",
  summary,
  dispositions,
  leadStatuses,
  recentCalls,
  campaignBreakdown,
  agentBreakdown,
  inOutBreakdown = [],
  sourceBreakdown,
  dispositionBreakdown,
  hourlyReportRows = [],
  hourlyReportDate = "",
  setHourlyReportDate = () => {},
  handleDownloadHourlyCsv = () => {},
  transactionRows,
  filteredCallLogsForTab,
  callSearch,
  setCallSearch,
  userById,
  projectNameById,
  handleDownloadTransactionsAndFormCsv,
  schedules,
  scheduleName,
  setScheduleName,
  scheduleFrequency,
  setScheduleFrequency,
  scheduleTimeIst,
  setScheduleTimeIst,
  scheduleFormat,
  setScheduleFormat,
  scheduleNotice,
  handleAddSchedule,
  handleRunScheduleNow,
  handleToggleSchedule,
  handleDeleteSchedule,
  canEditLeadStatus = false,
  statusOptionsForProject = () => [],
  onChangeLeadStatus = () => {},
  savingStatusRowId = "",
  statusEditError = "",
}) {
  const [logLimit, setLogLimit] = useState(100);

  // Phones show each table row as a card, so every cell needs its column name.
  useEffect(() => {
    document.querySelectorAll("table.rpt-table").forEach((table) => {
      const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
      table.querySelectorAll("tbody tr").forEach((tr) => [...tr.children].forEach((td, i) => (td.dataset.label = heads[i] || "")));
    });
  });
  if (activeReportTab === "hourly_report") {
    const totalHourlyCalls = hourlyReportRows.reduce(
      (sum, r) => sum + Number(r.calls_made || 0),
      0
    );
    const peakLoggedInAgents = hourlyReportRows.reduce(
      (max, r) => Math.max(max, Number(r.logged_in_agents || 0)),
      0
    );

    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-2"
        >
          <div>
            <h4 className="rpt-heading">
              Hourly Calls &amp; Logged-In Agents Report (12-Hour AM/PM)
            </h4>
            <div className="rpt-text">
              Date: <strong>{hourlyReportDate || dateStamp}</strong> · Total Calls in Day:{" "}
              <strong>{totalHourlyCalls}</strong> · Peak Logged-In Agents in an Hour:{" "}
              <strong>{peakLoggedInAgents}</strong>
            </div>
          </div>

          <div className="rpt-row">
            <label className="rpt-text-5">
              Select Date:
            </label>
            <input aria-label="Report date"
              type="date"
              max={maxDateYmd || undefined}
              value={hourlyReportDate}
              onChange={(e) => setHourlyReportDate(e.target.value)}
              className="rpt-control-2"
            />

            <button
              type="button"
              onClick={handleDownloadHourlyCsv}
              className="rpt-btn-teal-2"
            >
              Download Hourly CSV
            </button>
          </div>
        </div>

        <div className="rpt-scroll">
          <ReportGraph rows={hourlyReportRows} label={(r) => r.slot_label} measures={[["calls_made", "Calls made"], ["connected_calls", "Connected calls"], ["logged_in_agents", "Logged-in agents"]]} initialView="column" />
          <table
            border="1"
            cellPadding="8"
            className="rpt-table"
          >
            <thead>
              <tr className="rpt-thead">
                <th>Hour Slot (12-Hr AM/PM)</th>
                <th>Calls Made</th>
                <th>Connected Calls</th>
                <th>Logged-In Agents</th>
                <th>Logged-In Agent Names</th>
              </tr>
            </thead>
            <tbody>
              {hourlyReportRows.map((slot) => (
                <tr key={slot.hour24}>
                  <td>
                    <strong>{slot.slot_label}</strong>
                  </td>
                  <td>
                    <strong>{slot.calls_made}</strong>
                  </td>
                  <td>{slot.connected_calls}</td>
                  <td>
                    <strong>{slot.logged_in_agents}</strong>
                  </td>
                  <td>
                    {slot.agent_names && slot.agent_names.length > 0
                      ? slot.agent_names.join(", ")
                      : "-"}
                  </td>
                </tr>
              ))}
              {hourlyReportRows.length === 0 && (
                <tr>
                  <td colSpan="5">No hourly records available for this date.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "graphical_charts") {
    return (
      <div className="rpt-block-2">
        <h4 className="rpt-heading-2">
          Graphical Performance &amp; Pipeline Charts
        </h4>
        <ReportChartsPanel
          summary={summary}
          dispositionBreakdown={dispositionBreakdown}
          campaignBreakdown={campaignBreakdown}
          sourceBreakdown={sourceBreakdown}
        />
      </div>
    );
  }

  if (activeReportTab === "scheduled_exports") {
    return (
      <div className="rpt-block">
        <h4 className="rpt-heading-3">Scheduled &amp; Multi-Sheet Report Exports</h4>
        <p className="rpt-text-6">
          Save recurring export schedules (capturing your current 1-month max filter view) or run an immediate Multi-Sheet (.xls) / Transaction + Form CSV export.
        </p>

        <form
          onSubmit={handleAddSchedule}
          className="rpt-row-4"
        >
          <input aria-label="Schedule name (e.g. Daily SV/TL/Agent Pack)"
            type="text"
            placeholder="Schedule name (e.g. Daily SV/TL/Agent Pack)"
            value={scheduleName}
            onChange={(e) => setScheduleName(e.target.value)}
            className="rpt-control-3"
          />

          <select aria-label="Schedule frequency"
            value={scheduleFrequency}
            onChange={(e) => setScheduleFrequency(e.target.value)}
            className="rpt-control"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly (Max 1-Month Window)</option>
          </select>

          <input aria-label="Schedule time (IST)"
            type="time"
            value={scheduleTimeIst}
            onChange={(e) => setScheduleTimeIst(e.target.value)}
            className="rpt-control-2"
          />

          <select aria-label="Schedule format"
            value={scheduleFormat}
            onChange={(e) => setScheduleFormat(e.target.value)}
            className="rpt-control"
          >
            <option value="multisheet_xls">Multi-Sheet Workbook (.xls)</option>
            <option value="csv_transactions_form">Transactions + Custom Form (.csv)</option>
          </select>

          <button
            type="submit"
            className="rpt-btn-blue-2"
          >
            + Save Schedule
          </button>
        </form>

        {scheduleNotice && (
          <div
            className="rpt-card-2"
          >
            {scheduleNotice}
          </div>
        )}

        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Schedule Name</th>
              <th>Frequency</th>
              <th>Time (IST)</th>
              <th>Format</th>
              <th>Status</th>
              <th>Last Exported</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {schedules.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.name}</strong></td>
                <td className="rpt-td">{s.frequency}</td>
                <td>{s.timeIst}</td>
                <td>
                  {s.format === "csv_transactions_form"
                    ? "Transactions + Form CSV"
                    : "Multi-Sheet (.xls)"}
                </td>
                <td>{s.active ? "Active" : "Paused"}</td>
                <td>{s.lastRunAt || "Never"}</td>
                <td>
                  <div className="rpt-row-5">
                    <button
                      type="button"
                      onClick={() => handleRunScheduleNow(s)}
                      className="rpt-btn-teal-3"
                    >
                      Run &amp; Download
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSchedule(s.id)}
                      className="rpt-btn-white-2"
                    >
                      {s.active ? "Pause" : "Resume"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSchedule(s.id)}
                      className="rpt-btn-danger"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {schedules.length === 0 && (
              <tr>
                <td colSpan="7">No scheduled exports configured yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "transactions") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-3"
        >
          <div>
            <h4 className="rpt-heading">
              Call Transaction, Disposition &amp; Custom Form Detail ({transactionRows.length})
            </h4>
            <div className="rpt-text">
              Each row preserves an individual call transaction with its disposition outcome and captured custom form fields.
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadTransactionsAndFormCsv(transactionRows)}
            className="rpt-btn-teal-2"
          >
            Export All Transactions + Form Fields CSV
          </button>
        </div>

        <div className="rpt-scroll">
          <table border="1" cellPadding="8" className="rpt-table">
            <thead>
              <tr className="rpt-thead">
                <th>Transaction ID</th>
                <th>Call Time</th>
                <th>Lead</th>
                <th>Phone</th>
                <th>Campaign</th>
                <th>User</th>
                <th>Disposition Outcome</th>
                <th>Duration</th>
                <th>Custom Form Fields &amp; Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactionRows.slice(0, 100).map((row) => {
                const formEntries = Object.entries(row.custom_form_data || {});
                return (
                  <tr key={row.transaction_id}>
                    <td>{row.transaction_id}</td>
                    <td>{row.call_time}</td>
                    <td>{row.lead_name}</td>
                    <td><strong>{row.phone}</strong></td>
                    <td>{row.campaign_name}</td>
                    <td>{row.user_name}</td>
                    <td><strong>{row.disposition_outcome}</strong></td>
                    <td>{row.duration_seconds}s</td>
                    <td>
                      {formEntries.length > 0 ? (
                        <div>
                          {formEntries.map(([k, v]) => (
                            <div key={k}>
                              <strong>{k}:</strong> {v}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span>-</span>
                      )}
                      {row.notes && row.notes !== "-" && (
                        <div className="rpt-text-7">
                          <strong>Notes:</strong> {row.notes}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {transactionRows.length === 0 && (
                <tr>
                  <td colSpan="9">No call transactions available for the selected filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "campaign") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-4"
        >
          <h4 className="rpt-heading">Campaign-Wise Performance Report</h4>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `campaign-report-${dateStamp}.csv`,
                [
                  "Campaign",
                  "Total Leads",
                  "Today Added",
                  "Yesterday Added",
                  "Assigned",
                  "Unassigned",
                  "Open",
                  "Pending",
                  "Completed",
                  "Total Calls",
                  "Connected Calls",
                ],
                campaignBreakdown.map((r) => [
                  r.campaign_name,
                  r.total_leads,
                  r.today_added,
                  r.yesterday_added,
                  r.assigned_leads,
                  r.unassigned_leads,
                  r.open_leads,
                  r.pending_leads,
                  r.completed_leads,
                  r.total_calls,
                  r.connected_calls,
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Campaign CSV
          </button>
        </div>
        <ReportGraph rows={campaignBreakdown} label={(r) => r.campaign_name} measures={[["total_calls", "Calls"], ["connected_calls", "Connected"], ["total_leads", "Total leads"], ["pending_leads", "Pending leads"], ["completed_leads", "Completed leads"]]} />
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Campaign</th>
              <th>Total Leads</th>
              <th>Today Added</th>
              <th>Yesterday Added</th>
              <th>Assigned</th>
              <th>Unassigned</th>
              <th>Open</th>
              <th>Pending</th>
              <th>Completed</th>
              <th>Calls</th>
              <th>Connected</th>
            </tr>
          </thead>
          <tbody>
            {campaignBreakdown.map((row) => (
              <tr key={row.project_id}>
                <td><strong>{row.campaign_name}</strong></td>
                <td><strong>{row.total_leads}</strong></td>
                <td>{row.today_added}</td>
                <td>{row.yesterday_added}</td>
                <td>{row.assigned_leads}</td>
                <td>{row.unassigned_leads}</td>
                <td>{row.open_leads}</td>
                <td>{row.pending_leads}</td>
                <td>{row.completed_leads}</td>
                <td>{row.total_calls}</td>
                <td>{row.connected_calls}</td>
              </tr>
            ))}
            {campaignBreakdown.length === 0 && (
              <tr>
                <td colSpan="11">No campaign report data available yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "agent") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-4"
        >
          <h4 className="rpt-heading">
            {isAgentRole
              ? "My Performance & Calling Summary"
              : "Hierarchy Productivity & Calling Detail"}
          </h4>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `hierarchy-performance-${dateStamp}.csv`,
                [
                  "User ID",
                  "Name",
                  "Role",
                  "Assigned Leads",
                  "Open",
                  "Pending",
                  "Completed",
                  "Total Calls",
                  "Unique Calls",
                  "Connected Calls",
                  "Connect Rate %",
                  "Total Talk Time (s)",
                  "Avg Duration (s)",
                ],
                agentBreakdown.map((r) => [
                  r.user_code,
                  r.name,
                  r.role,
                  r.assigned_leads,
                  r.open_leads,
                  r.pending_leads,
                  r.completed_leads,
                  r.total_calls,
                  r.unique_calls ?? r.total_calls,
                  r.connected_calls,
                  `${r.connect_rate}%`,
                  r.total_duration,
                  r.avg_duration,
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Performance CSV
          </button>
        </div>
        <ReportGraph rows={agentBreakdown} label={(r) => r.name} measures={[["total_calls", "Total calls"], ["connected_calls", "Connected"], ["completed_leads", "Completed leads"], ["pending_leads", "Pending leads"]]} />
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>User ID</th>
              <th>Name</th>
              <th>Role</th>
              <th>Assigned Leads</th>
              <th>Open</th>
              <th>Pending</th>
              <th>Completed</th>
              <th>Total Calls</th>
              <th>Unique Calls</th>
              <th>Connected</th>
              <th>Connect %</th>
              <th>Talk Time</th>
              <th>Avg Duration</th>
            </tr>
          </thead>
          <tbody>
            {agentBreakdown.map((row) => (
              <tr key={row.user_id}>
                <td>{row.user_code}</td>
                <td><strong>{row.name}</strong></td>
                <td>{row.role}</td>
                <td><strong>{row.assigned_leads}</strong></td>
                <td>{row.open_leads}</td>
                <td>{row.pending_leads}</td>
                <td>{row.completed_leads}</td>
                <td><strong>{row.total_calls}</strong></td>
                <td><strong>{row.unique_calls ?? row.total_calls}</strong></td>
                <td>{row.connected_calls}</td>
                <td>{row.connect_rate}%</td>
                <td>{formatDuration(row.total_duration)}</td>
                <td>{row.avg_duration}s</td>
              </tr>
            ))}
            {agentBreakdown.length === 0 && (
              <tr>
                <td colSpan="13">No performance data available in your hierarchy scope.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "in_out") {
    const NOT_TRACKED = "Not tracked (no Android app)";
    return (
      <div className="rpt-block">
        <div className="rpt-bar-4">
          <h4 className="rpt-heading">Inbound / Outbound Calls by Agent</h4>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `inbound-outbound-${dateStamp}.csv`,
                ["User ID", "Name", "Role", "Outbound", "Inbound", "Connected", "Not Connected", "Duration"],
                inOutBreakdown.map((r) => [
                  r.user_code,
                  r.name,
                  r.role,
                  r.outbound,
                  r.has_android ? r.inbound : NOT_TRACKED,
                  r.status_known ? r.connected : "",
                  r.status_known ? r.not_connected : "",
                  r.duration_known ? formatDuration(r.duration) : "",
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Inbound/Outbound CSV
          </button>
        </div>
        <ReportGraph rows={inOutBreakdown} label={(r) => r.name} measures={[["outbound", "Outbound calls"], ["inbound", "Inbound calls"]]} />
        <div className="rpt-table-wrap">
          <table border="1" cellPadding="8" className="rpt-table">
            <thead>
              <tr className="rpt-thead">
                <th>User ID</th>
                <th>Agent</th>
                <th>Role</th>
                <th>Outbound</th>
                <th>Inbound</th>
                <th>Connected</th>
                <th>Not Connected</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {inOutBreakdown.map((r) => (
                <tr key={r.user_id}>
                  <td>{r.user_code}</td>
                  <td><strong>{r.name}</strong></td>
                  <td>{r.role}</td>
                  <td><strong>{r.outbound}</strong></td>
                  <td>
                    {r.has_android ? <strong>{r.inbound}</strong> : <span className="ix-56">{NOT_TRACKED}</span>}
                  </td>
                  <td>{r.status_known ? r.connected : ""}</td>
                  <td>{r.status_known ? r.not_connected : ""}</td>
                  <td>{r.duration_known ? formatDuration(r.duration) : ""}</td>
                </tr>
              ))}
              {inOutBreakdown.length === 0 && (
                <tr>
                  <td colSpan="8">No agents available in your hierarchy scope.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "source") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-4"
        >
          <h4 className="rpt-heading">Source-Wise Lead Intake Report</h4>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `source-intake-report-${dateStamp}.csv`,
                [
                  "Source",
                  "Today Added",
                  "Yesterday Added",
                  "Previous Day",
                  "Selected Period",
                  "Total Leads",
                  "Assigned",
                  "Unassigned",
                  "Open",
                  "Pending",
                  "Completed",
                ],
                sourceBreakdown.map((r) => [
                  r.source,
                  r.today_added,
                  r.yesterday_added,
                  r.previous_day_added,
                  r.filtered_leads,
                  r.total_leads,
                  r.assigned_leads,
                  r.unassigned_leads,
                  r.open_leads,
                  r.pending_leads,
                  r.completed_leads,
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Source CSV
          </button>
        </div>
        <h5 className="rpt-heading-4">How leads were added (Lead Origin)</h5>
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table-2">
          <thead>
            <tr className="rpt-thead">
              <th>Origin</th>
              <th>Today</th>
              <th>Selected Period</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {(originBreakdown || []).map((r) => (
              <tr key={r.origin}>
                <td><strong>{r.label}</strong></td>
                <td>{r.today}</td>
                <td>{r.selected_period}</td>
                <td><strong>{r.total}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <h5 className="rpt-heading-4">Lead Source (website, Facebook, ...)</h5>
        <ReportGraph rows={sourceBreakdown} label={(r) => r.source} measures={[["total_leads", "Total leads"], ["filtered_leads", "Leads in selected period"], ["completed_leads", "Completed leads"]]} initialView="donut" />
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Source</th>
              <th>Today Added</th>
              <th>Yesterday Added</th>
              <th>Previous Day</th>
              <th>Selected Period</th>
              <th>Total Leads</th>
              <th>Assigned</th>
              <th>Unassigned</th>
              <th>Open</th>
              <th>Pending</th>
              <th>Completed</th>
            </tr>
          </thead>
          <tbody>
            {sourceBreakdown.map((row) => (
              <tr key={row.source}>
                <td><strong>{row.source}</strong></td>
                <td>{row.today_added}</td>
                <td>{row.yesterday_added}</td>
                <td>{row.previous_day_added}</td>
                <td>{row.filtered_leads}</td>
                <td><strong>{row.total_leads}</strong></td>
                <td>{row.assigned_leads}</td>
                <td>{row.unassigned_leads}</td>
                <td>{row.open_leads}</td>
                <td>{row.pending_leads}</td>
                <td>{row.completed_leads}</td>
              </tr>
            ))}
            {sourceBreakdown.length === 0 && (
              <tr>
                <td colSpan="11">No source-wise lead data available yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "disposition") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-4"
        >
          <h4 className="rpt-heading">Full Disposition &amp; Outcome Report</h4>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `disposition-report-${dateStamp}.csv`,
                [
                  "Disposition",
                  "Total Calls",
                  "Share %",
                  "Connected Calls",
                  "Not Connected Calls",
                  "Avg Duration (s)",
                ],
                dispositionBreakdown.map((r) => [
                  r.disposition,
                  r.total_calls,
                  `${r.share_pct}%`,
                  r.connected_calls,
                  r.not_connected_calls,
                  r.avg_duration,
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Disposition CSV
          </button>
        </div>
        <ReportGraph rows={dispositionBreakdown} label={(r) => r.disposition} measures={[["total_calls", "Calls"], ["connected_calls", "Connected"], ["not_connected_calls", "Not connected"]]} initialView="donut" />
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Disposition</th>
              <th>Total Calls</th>
              <th>Share %</th>
              <th>Connected</th>
              <th>Not Connected</th>
              <th>Avg Duration</th>
            </tr>
          </thead>
          <tbody>
            {dispositionBreakdown.map((row) => (
              <tr key={row.disposition}>
                <td><strong>{row.disposition}</strong></td>
                <td><strong>{row.total_calls}</strong></td>
                <td>{row.share_pct}%</td>
                <td>{row.connected_calls}</td>
                <td>{row.not_connected_calls}</td>
                <td>{row.avg_duration}s</td>
              </tr>
            ))}
            {dispositionBreakdown.length === 0 && (
              <tr>
                <td colSpan="6">No disposition records available yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (activeReportTab === "call_logs") {
    return (
      <div className="rpt-block">
        <div
          className="rpt-bar-3"
        >
          <h4 className="rpt-heading">Detailed Call Logs ({filteredCallLogsForTab.length})</h4>
          <div className="rpt-row-6">
            <input aria-label="Search phone, lead, disposition, user..."
              type="text"
              placeholder="Search phone, lead, disposition, user..."
              value={callSearch}
              onChange={(e) => setCallSearch(e.target.value)}
              className="rpt-control-4"
            />
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  `call-logs-${dateStamp}.csv`,
                  [
                    "Time",
                    "Lead Name",
                    "Phone",
                    "Campaign",
                    "Source",
                    "Direction",
                    "Call Direction",
                    "Call Status",
                    "Call Outcome",
                    "User",
                    "Provider",
                    "Status",
                    "Lead Status",
                    "Disposition",
                    "Duration (s)",
                    "Notes",
                  ],
                  filteredCallLogsForTab.map((c) => {
                    const u = c.user_id ? userById[c.user_id] : null;
                    return [
                      c.created_at ? new Date(c.created_at).toLocaleString() : "-",
                      c.lead_name || "-",
                      c.phone || "-",
                      c.project_id ? projectNameById[c.project_id] || c.project_id : "-",
                      c.source || "-",
                      c.direction || "-",
                      normalizeCallDirection(c),
                      normalizeCallStatus(c),
                      c.call_outcome || "-",
                      u ? u.full_name || u.user_id || u.email : "-",
                      providerLabel(c.provider),
                      c.status || "-",
                      c.lead_status || "-",
                      c.disposition || "-",
                      c.duration_seconds || 0,
                      c.notes || "-",
                    ];
                  })
                )
              }
              className="rpt-btn-teal-2"
            >
              Export Call Logs CSV
            </button>
          </div>
        </div>
        {statusEditError && (
          <div
            className="rpt-card-3"
          >
            {statusEditError}
          </div>
        )}
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Time</th>
              <th>Lead</th>
              <th>Phone</th>
              <th>Campaign</th>
              <th>Source</th>
              <th>Call Type</th>
              <th>Direction</th>
              <th>Call Status</th>
              <th>User</th>
              <th>Status</th>
              <th>Lead Status</th>
              <th>Disposition</th>
              <th>Duration</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {filteredCallLogsForTab.slice(0, logLimit).map((c) => {
              const u = c.user_id ? userById[c.user_id] : null;
              return (
                <tr key={c.id}>
                  <td>{c.created_at ? new Date(c.created_at).toLocaleString() : "-"}</td>
                  <td>{c.lead_name || "-"}</td>
                  <td><strong>{c.phone}</strong></td>
                  <td>{c.project_id ? projectNameById[c.project_id] || "-" : "-"}</td>
                  <td>{c.source === "android_app" ? "Android App" : c.source || "-"}</td>
                  <td><CallSourceBadge source={c.source} direction={c.direction} call_outcome={c.call_outcome} /></td>
                  <td><DirectionPill row={c} /></td>
                  <td><StatusPill row={c} /></td>
                  <td>{u ? u.full_name || u.user_id || u.email : "-"}</td>
                  <td>{c.status}</td>
                  <td>
                    {canEditLeadStatus && c.lead_id ? (
                      <select aria-label="Lead status"
                        value={c.lead_status || ""}
                        disabled={String(savingStatusRowId) === String(c.id)}
                        onChange={(e) => onChangeLeadStatus(c, e.target.value)}
                        className="rpt-control-5"
                      >
                        {!c.lead_status && <option value="">-</option>}
                        {statusOptionsForProject(c.project_id, c.lead_status).map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      c.lead_status || "-"
                    )}
                  </td>
                  <td>{c.disposition || "-"}</td>
                  <td title={`${c.duration_seconds || 0}s`}>{formatCallDuration(c.duration_seconds)}</td>
                  <td>{c.notes || "-"}</td>
                </tr>
              );
            })}
            {filteredCallLogsForTab.length === 0 && (
              <tr>
                <td colSpan="14">No call records match the current filters.</td>
              </tr>
            )}
          </tbody>
        </table>
          {filteredCallLogsForTab.length > logLimit && (
            <button type="button" className="cp-btn" onClick={() => setLogLimit((n) => n + 100)}>
              Show more ({filteredCallLogsForTab.length - logLimit} left)
            </button>
          )}
        </div>
      </div>
    );
  }

  if (activeReportTab === "workload") {
    return (
      <div className="rpt-block">
        <h4>Lead Workload &amp; Funnel Summary</h4>
        <div
          className="rpt-grid-2"
        >
          {[
            { label: "Total Leads Added", val: summary.total_leads },
            { label: "Assigned Leads", val: summary.assigned_leads },
            { label: "Unassigned Leads", val: summary.unassigned_leads },
            { label: "Open Leads", val: summary.open_leads },
            { label: "Pending / Follow-Up", val: summary.pending_leads },
            { label: "Completed / Closed", val: summary.completed_leads },
          ].map((item) => (
            <div
              key={item.label}
              className="rpt-card-4"
            >
              <div className="rpt-text-8">{item.label}</div>
              <strong className="rpt-text-9">{item.val}</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <ReportChartsPanel
        summary={summary}
        dispositionBreakdown={dispositionBreakdown}
        campaignBreakdown={campaignBreakdown}
        sourceBreakdown={sourceBreakdown}
      />

      <div className="rpt-block">
        <h4>Source-Wise Lead Intake Report</h4>
        <div className="rpt-table-wrap">
        <table border="1" cellPadding="8" className="rpt-table">
          <thead>
            <tr className="rpt-thead">
              <th>Source</th>
              <th>Today Added</th>
              <th>Yesterday Added</th>
              <th>Previous Day</th>
              <th>Selected Period</th>
              <th>Total Leads</th>
              <th>Assigned</th>
              <th>Unassigned</th>
              <th>Completed</th>
            </tr>
          </thead>
          <tbody>
            {sourceBreakdown.map((row) => (
              <tr key={row.source}>
                <td><strong>{row.source}</strong></td>
                <td>{row.today_added}</td>
                <td>{row.yesterday_added}</td>
                <td>{row.previous_day_added}</td>
                <td>{row.filtered_leads}</td>
                <td><strong>{row.total_leads}</strong></td>
                <td>{row.assigned_leads}</td>
                <td>{row.unassigned_leads}</td>
                <td>{row.completed_leads}</td>
              </tr>
            ))}
            {sourceBreakdown.length === 0 && (
              <tr>
                <td colSpan="9">No source-wise lead data available yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <div
        className="rpt-grid-3"
      >
        <div className="rpt-card-5">
          <h4 className="rpt-heading-3">Calls by Disposition</h4>
          <ul className="rpt-block-3">
            {Object.entries(dispositions).map(([k, v]) => (
              <li key={k}>
                {k}: <strong>{v}</strong>
              </li>
            ))}
            {Object.keys(dispositions).length === 0 && <li>No disposition data yet.</li>}
          </ul>
        </div>

        <div className="rpt-card-5">
          <h4 className="rpt-heading-3">Leads by Status</h4>
          <ul className="rpt-block-3">
            {Object.entries(leadStatuses).map(([k, v]) => (
              <li key={k}>
                {k}: <strong>{v}</strong>
              </li>
            ))}
            {Object.keys(leadStatuses).length === 0 && <li>No lead status data yet.</li>}
          </ul>
        </div>
      </div>

      <h4>Recent Call Activity</h4>
      <div className="rpt-table-wrap">
      <table border="1" cellPadding="8" className="rpt-table">
        <thead>
          <tr className="rpt-thead">
            <th>Time</th>
            <th>Phone</th>
            <th>User</th>
            <th>Provider</th>
            <th>Status</th>
            <th>Disposition</th>
            <th>Duration</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {recentCalls.slice(0, 25).map((c) => {
            const u = c.user_id ? userById[c.user_id] : null;
            return (
              <tr key={c.id}>
                <td>{c.created_at ? new Date(c.created_at).toLocaleString() : "-"}</td>
                <td><strong>{c.phone}</strong></td>
                <td>{u ? u.full_name || u.user_id || u.email : "-"}</td>
                <td>{providerLabel(c.provider)}</td>
                <td>{c.status}</td>
                <td>{c.disposition || "-"}</td>
                <td>{c.duration_seconds || 0}s</td>
                <td>{c.notes || "-"}</td>
              </tr>
            );
          })}
          {recentCalls.length === 0 && (
            <tr>
              <td colSpan="8">No call records available yet.</td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
    </>
  );
}
