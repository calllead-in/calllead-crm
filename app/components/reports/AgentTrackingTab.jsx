"use client";

import {
  exportRowsToCsv,
  formatClock,
  formatDateTimeAmPm,
  formatHhMmSs,
} from "@/app/components/reports/reportHelpers";

function StatusIndicator({ active, activeLabel = "Active", inactiveLabel = "Inactive" }) {
  return (
    <span
      className={`rpt-status${active ? " is-on" : ""}`}
    >
      <span
        className={`rpt-status-dot${active ? " is-on" : ""}`}
      />
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

function SessionStatusBadge({ status }) {
  const normalized = String(status || "active").toLowerCase();
  const isActive = normalized === "active" || normalized === "online";
  const isTakeover =
    normalized.includes("kick") ||
    normalized.includes("terminat") ||
    normalized.includes("replaced") ||
    normalized.includes("superseded");

  const bg = isActive ? "#dcfce7" : isTakeover ? "#fef3c7" : "#f1f5f9";
  const color = isActive ? "#166534" : isTakeover ? "#92400e" : "#334155";
  const border = isActive ? "#86efac" : isTakeover ? "#fcd34d" : "#cbd5e1";

  return (
    <span
      className="rpt-pill"
      style={{ "--rpt-bg": bg, "--rpt-c": color, "--rpt-bd": border }}
    >
      {status || "Logged Out"}
    </span>
  );
}

export default function AgentTrackingTab({
  agentTrackingReport,
  filteredTrackingRows,
  trackingFilter,
  setTrackingFilter,
  trackingSearch,
  setTrackingSearch,
  sessionRows = [],
  sessionDateYmd = "",
  setSessionDateYmd = () => {},
  maxDateYmd = "",
  sessionSearch = "",
  setSessionSearch = () => {},
  dateStamp,
}) {
  const trackingChartSeries = [
    { label: "Logged In Today", count: agentTrackingReport.loggedInCount, color: "#2563eb" },
    { label: "Active (15m)", count: agentTrackingReport.active15Count, color: "#16a34a" },
    { label: "Active (1h)", count: agentTrackingReport.active1hCount, color: "#0d9488" },
    { label: "Inactive (1h)", count: agentTrackingReport.inactive1hCount, color: "#dc2626" },
    { label: "Not Logged In", count: agentTrackingReport.notLoggedInCount, color: "#64748b" },
  ];
  const trackingMax = Math.max(1, agentTrackingReport.totalCount);

  return (
    <div className="rpt-block-2">
      <div
        className="rpt-bar-2"
      >
        <div>
          <h4 className="rpt-heading">
            Graphical Agent Tracking &amp; Daily Calling Activity Report (12-Hour AM/PM)
          </h4>
          <div className="rpt-text">
            Agents logged in today: <strong>{agentTrackingReport.loggedInCount}</strong> of{" "}
            <strong>{agentTrackingReport.totalCount}</strong> · Green = active within window · Red = inactive / not active
          </div>
        </div>

        <div className="rpt-row">
          <input aria-label="Search agent name or email..."
            type="text"
            placeholder="Search agent name or email..."
            value={trackingSearch}
            onChange={(e) => setTrackingSearch(e.target.value)}
            className="rpt-control-6"
          />
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `agent-tracking-${dateStamp}.csv`,
                [
                  "User ID",
                  "Name",
                  "Email",
                  "Role",
                  "Logged In Today",
                  "Last 15 Mins",
                  "Last 1 Hour",
                  "First Call Time",
                  "Last Call Time",
                  "Connected Calls",
                  "Not Connected Calls",
                  "Total Talktime",
                ],
                filteredTrackingRows.map((r) => [
                  r.user_code,
                  r.name,
                  r.email,
                  r.role,
                  r.loggedInToday ? "Yes" : "No",
                  r.active15Min ? "Green" : "Red",
                  r.active1Hour ? "Green" : "Red",
                  r.firstCallAt ? formatClock(r.firstCallAt) : "-",
                  r.lastCallAt ? formatClock(r.lastCallAt) : "-",
                  r.connectedCalls,
                  r.notConnectedCalls,
                  formatHhMmSs(r.totalTalktime),
                ])
              )
            }
            className="rpt-btn-teal-2"
          >
            Export Tracking CSV
          </button>
        </div>
      </div>

      <div className="rpt-row-11">
        {[
          { id: "all", label: `Displaying all ${agentTrackingReport.totalCount} users` },
          { id: "logged_in", label: `Logged In Today (${agentTrackingReport.loggedInCount})` },
          { id: "active_15m", label: `Active Last 15m (${agentTrackingReport.active15Count})` },
          { id: "active_1h", label: `Active Last 1h (${agentTrackingReport.active1hCount})` },
          { id: "inactive", label: `Not Active 1h (${agentTrackingReport.inactive1hCount})` },
          { id: "not_logged_in", label: `Not Logged In (${agentTrackingReport.notLoggedInCount})` },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setTrackingFilter(chip.id)}
            className={`rpt-toggle${trackingFilter === chip.id ? " is-on" : ""}`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div
        className="rpt-card-7"
      >
        <div className="rpt-text-16">
          Agent Login &amp; Activity Summary Graph ({agentTrackingReport.loggedInCount} /{" "}
          {agentTrackingReport.totalCount} Logged In Today)
        </div>
        <svg
          viewBox="0 0 620 210"
          role="img"
          aria-label="Graphical agent login and activity report"
          className="rpt-svg-3"
        >
          <line x1="145" y1="14" x2="145" y2="188" stroke="#cbd5e1" strokeWidth="1.5" />
          <line x1="145" y1="188" x2="590" y2="188" stroke="#cbd5e1" strokeWidth="1.5" />
          {trackingChartSeries.map((item, index) => {
            const y = 20 + index * 34;
            const width = Math.max(4, Math.round((item.count / trackingMax) * 365));
            return (
              <g key={item.label}>
                <text
                  x="135"
                  y={y + 13}
                  textAnchor="end"
                  fontSize="12"
                  fontWeight="600"
                  fill="#334155"
                >
                  {item.label}
                </text>
                <rect x="152" y={y} width={width} height="18" rx="4" fill={item.color} />
                <text
                  x={160 + width}
                  y={y + 13}
                  fontSize="12"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {item.count} / {agentTrackingReport.totalCount}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="rpt-scroll-2">
        <table
          border="1"
          cellPadding="8"
          className="rpt-table"
        >
          <thead>
            <tr className="rpt-thead">
              <th>User / Email</th>
              <th>Role</th>
              <th>Today Login</th>
              <th>Call Activity in Last 15 Mins</th>
              <th>Call Activity in Last 1 Hour</th>
              <th>First Call Time</th>
              <th>Last Call Time</th>
              <th>Connected Calls</th>
              <th>Not-Connected Calls</th>
              <th>Total Talktime</th>
            </tr>
          </thead>
          <tbody>
            {filteredTrackingRows.map((row) => (
              <tr key={row.user_id}>
                <td>
                  <div>
                    <strong>{row.name}</strong>
                  </div>
                  <div className="rpt-text-17">{row.email}</div>
                </td>
                <td>{row.role}</td>
                <td>
                  <StatusIndicator
                    active={row.loggedInToday}
                    activeLabel="Logged In"
                    inactiveLabel="Not Logged In"
                  />
                </td>
                <td>
                  <StatusIndicator
                    active={row.active15Min}
                    activeLabel="Active (15m)"
                    inactiveLabel="Inactive"
                  />
                </td>
                <td>
                  <StatusIndicator
                    active={row.active1Hour}
                    activeLabel="Active (1h)"
                    inactiveLabel="Inactive"
                  />
                </td>
                <td>{formatClock(row.firstCallAt)}</td>
                <td>{formatClock(row.lastCallAt)}</td>
                <td>{row.connectedCalls}</td>
                <td>{row.notConnectedCalls}</td>
                <td>{formatHhMmSs(row.totalTalktime)}</td>
              </tr>
            ))}
            {filteredTrackingRows.length === 0 && (
              <tr>
                <td colSpan="10">No users match the selected tracking filter.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Dedicated Agent Login / Logout Session Report */}
      <div
        className="rpt-card-6"
      >
        <div
          className="rpt-bar-6"
        >
          <div>
            <h4 className="rpt-heading">
              Agent Login &amp; Logout Session Report ({sessionRows.length})
            </h4>
            <div className="rpt-text">
              Tracks when each agent logged in and logged out on the portal for the selected date.
            </div>
          </div>

          <div className="rpt-row">
            <input aria-label="Session date"
              type="date"
              max={maxDateYmd || undefined}
              value={sessionDateYmd}
              onChange={(e) => setSessionDateYmd(e.target.value)}
              className="rpt-control-7"
            />
            <input aria-label="Filter agent, status, device..."
              type="text"
              placeholder="Filter agent, status, device..."
              value={sessionSearch}
              onChange={(e) => setSessionSearch(e.target.value)}
              className="rpt-control-6"
            />
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  `agent-login-logout-sessions-${sessionDateYmd || dateStamp}.csv`,
                  [
                    "User ID",
                    "Agent Name",
                    "Email",
                    "Role",
                    "Login Time",
                    "Logout Time",
                    "Session Duration",
                    "Status",
                    "Device / Info",
                  ],
                  sessionRows.map((s) => [
                    s.user_code,
                    s.user_name,
                    s.email,
                    s.role,
                    s.login_at ? formatDateTimeAmPm(s.login_at) : "-",
                    s.logout_at ? formatDateTimeAmPm(s.logout_at) : "Still Logged In",
                    s.duration_label,
                    s.status,
                    s.device_info,
                  ])
                )
              }
              className="rpt-btn-teal-2"
            >
              Download Session CSV
            </button>
          </div>
        </div>

        <div className="rpt-scroll">
          <table
            border="1"
            cellPadding="8"
            className="rpt-table"
          >
            <thead>
              <tr className="rpt-thead">
                <th>Agent / Email</th>
                <th>Role</th>
                <th>Logged In At</th>
                <th>Logged Out At</th>
                <th>Session Duration</th>
                <th>Status</th>
                <th>Device / Details</th>
              </tr>
            </thead>
            <tbody>
              {sessionRows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div>
                      <strong>{s.user_name}</strong>
                    </div>
                    <div className="rpt-text-17">{s.email}</div>
                  </td>
                  <td>{s.role}</td>
                  <td>{s.login_at ? formatDateTimeAmPm(s.login_at) : "-"}</td>
                  <td>
                    {s.logout_at ? (
                      formatDateTimeAmPm(s.logout_at)
                    ) : (
                      <span className="rpt-text-18">Still Logged In</span>
                    )}
                  </td>
                  <td>{s.duration_label}</td>
                  <td>
                    <SessionStatusBadge status={s.status} />
                  </td>
                  <td>{s.device_info || "-"}</td>
                </tr>
              ))}
              {sessionRows.length === 0 && (
                <tr>
                  <td colSpan="7">No login/logout session records found for the selected date.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
