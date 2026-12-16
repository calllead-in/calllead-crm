"use client";

// Small badges for a call: where it came from (Android App) + direction + outcome.
// Used in Prospect history, Pending Calls history and the Call Logs report.
const OUTCOME_LABEL = {
  outgoing_connected: "Connected",
  outgoing_not_connected: "Not connected",
  incoming_connected: "Connected",
  incoming_missed: "Missed",
};

export function callBadgeInfo({ source, direction, call_outcome, callOutcome }) {
  const out = String(call_outcome || callOutcome || "").toLowerCase();
  const dir = String(direction || "").toLowerCase();
  const isAndroid = String(source || "").toLowerCase() === "android_app";
  const isIncoming = dir === "inbound" || dir === "incoming" || out.startsWith("incoming");
  const isOutgoing = !isIncoming && (dir === "outbound" || dir === "outgoing" || out.startsWith("outgoing"));
  return {
    isAndroid,
    direction: isIncoming ? "Incoming" : isOutgoing ? "Outgoing" : "",
    outcome: OUTCOME_LABEL[out] || "",
    missed: out === "incoming_missed",
    notConnected: out === "outgoing_not_connected",
  };
}

const pill = (bg, fg) => ({
  display: "inline-block", padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 600,
  background: bg, color: fg, marginLeft: 6, whiteSpace: "nowrap", verticalAlign: "middle",
});

export default function CallSourceBadge(props) {
  const b = callBadgeInfo(props || {});
  if (!b.isAndroid && !b.direction && !b.outcome) return null;
  return (
    <span className="s2c-call-badges">
      {b.isAndroid && <span style={pill("#dcfce7", "#166534")}>📱 Android App</span>}
      {b.direction && <span style={pill("#e0f2fe", "#075985")}>{b.direction === "Incoming" ? "↙ Incoming" : "↗ Outgoing"}</span>}
      {b.outcome && (
        <span style={b.missed || b.notConnected ? pill("#fee2e2", "#991b1b") : pill("#f1f5f9", "#334155")}>{b.outcome}</span>
      )}
    </span>
  );
}
