"use client";

// Small badges for a call: where it came from (Android App) + direction + call status.
// Used in Prospect history, Pending Calls history and the Call Logs report.
// New fields: call_direction (incoming | outgoing | missed | outbound), call_status (connected | not_connected | dropped).
import { normalizeCallDirection, normalizeCallStatus } from "@/lib/callClassification";

export const DIRECTION_LABEL = { incoming: "↙ Incoming", outgoing: "↗ Outgoing", missed: "✕ Missed", outbound: "↗ Outbound" };
export const STATUS_LABEL = { connected: "Connected", not_connected: "Not connected", dropped: "Dropped" };

export function callBadgeInfo(row = {}) {
  const hasDirectionInfo = row.call_direction || row.direction || row.call_outcome || row.callOutcome;
  const call_outcome = row.call_outcome || row.callOutcome;
  const callDirection = hasDirectionInfo
    ? normalizeCallDirection({ call_direction: row.call_direction, direction: row.direction, call_outcome, status: row.status })
    : "";
  const hasStatusInfo = row.call_status || call_outcome || row.status;
  const callStatus = hasStatusInfo
    ? normalizeCallStatus({ call_status: row.call_status, status: row.status, call_outcome, duration_seconds: row.duration_seconds })
    : "";
  return {
    isAndroid: String(row.source || "").toLowerCase() === "android_app",
    callDirection,
    callStatus,
    direction: DIRECTION_LABEL[callDirection] || "",
    outcome: STATUS_LABEL[callStatus] || "",
    bad: callStatus === "not_connected" || callStatus === "dropped" || callDirection === "missed",
  };
}

const pill = (bg, fg) => ({
  display: "inline-block", padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 600,
  background: bg, color: fg, marginLeft: 6, whiteSpace: "nowrap", verticalAlign: "middle",
});

export function DirectionPill({ row }) {
  const { direction, callDirection } = callBadgeInfo(row);
  if (!direction) return "-";
  return <span style={{ ...pill(callDirection === "missed" ? "#fee2e2" : "#e0f2fe", callDirection === "missed" ? "#991b1b" : "#075985"), marginLeft: 0 }}>{direction}</span>;
}

export function StatusPill({ row }) {
  const { outcome, callStatus } = callBadgeInfo(row);
  if (!outcome) return "-";
  const style = callStatus === "connected" ? pill("#dcfce7", "#166534") : callStatus === "dropped" ? pill("#fef3c7", "#92400e") : pill("#fee2e2", "#991b1b");
  return <span style={{ ...style, marginLeft: 0 }}>{outcome}</span>;
}

export default function CallSourceBadge(props) {
  const b = callBadgeInfo(props || {});
  if (!b.isAndroid && !b.direction && !b.outcome) return null;
  return (
    <span className="s2c-call-badges">
      {b.isAndroid && <span style={pill("#dcfce7", "#166534")}>📱 Android App</span>}
      {b.direction && <span style={pill(b.callDirection === "missed" ? "#fee2e2" : "#e0f2fe", b.callDirection === "missed" ? "#991b1b" : "#075985")}>{b.direction}</span>}
      {b.outcome && <span style={b.bad ? pill("#fee2e2", "#991b1b") : pill("#f1f5f9", "#334155")}>{b.outcome}</span>}
    </span>
  );
}
