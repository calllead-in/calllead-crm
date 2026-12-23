"use client";

import { useCallback, useEffect, useState } from "react";
import { chatApi } from "@/lib/chatClient";

const istDay = (ms) => new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const fmtSec = (s) => {
  if (s === null || s === undefined) return "-";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
};

// Website chat report (supervisors and admins). Shows nothing for people who may not see it.
export default function ChatReport({ tenantId = "" }) {
  const [from, setFrom] = useState(() => istDay(Date.now() - 6 * 86400000));
  const [to, setTo] = useState(() => istDay(Date.now()));
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setErr("");
    const r = await chatApi(`/api/chat/reports?from=${from}&to=${to}${tenantId ? `&tenant_id=${tenantId}` : ""}`).catch(() => null);
    setBusy(false);
    if (!r) return;
    if (r.status === 403 || r.status === 401) { setDenied(true); return; }
    if (r.ok) setData(r.data);
    else setErr(r.data?.error || "Could not load the chat report.");
  }, [from, to, tenantId]);

  useEffect(() => { load(); }, [load]);

  if (denied) return null;

  function download() {
    if (!data) return;
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Agent", "Chats", "Open", "No response", "Closed", "Answered", "Not answered", "Moved to another agent", "Avg first reply (sec)", "Avg chat time (sec)"];
    const lines = [head.map(q).join(",")];
    data.agents.forEach((a) => lines.push([a.agent, a.chats, a.open, a.no_response, a.closed, a.answered, a.unanswered, a.reassigned, a.avg_first_reply_sec ?? "", a.avg_duration_sec ?? ""].map(q).join(",")));
    lines.push("");
    lines.push(["Day", "Chats", "Open", "No response", "Closed", "Answered", "Not answered", "Moved", "Avg first reply (sec)", "Avg chat time (sec)"].map(q).join(","));
    data.days.forEach((d) => lines.push([d.day, d.chats, d.open, d.no_response, d.closed, d.answered, d.unanswered, d.reassigned, d.avg_first_reply_sec ?? "", d.avg_duration_sec ?? ""].map(q).join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `chat-report-${data.from}-to-${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const t = data?.totals;
  const card = (label, value) => (
    <div className="ix-161">
      <div className="ix-71">{label}</div>
      <div className="ix-162">{value}</div>
    </div>
  );
  const th = { textAlign: "left", padding: "6px 10px", fontSize: 12, color: "#475569", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" };
  const td = { padding: "6px 10px", fontSize: 13, borderBottom: "1px solid #f1f5f9", whiteSpace: "nowrap" };
  const table = (rows, first, key) => (
    <div className="ix-83">
      <table className="ix-163">
        <thead>
          <tr>
            {[first, "Chats", "Open", "No response", "Closed", "Answered", "Not answered", "Moved", "Avg first reply", "Avg chat time"].map((h) => <th key={h} style={th}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[key]}>
              <td style={td}>{r[key]}</td><td style={td}>{r.chats}</td><td style={td}>{r.open}</td><td style={td}>{r.no_response}</td><td style={td}>{r.closed}</td><td style={td}>{r.answered}</td><td style={td}>{r.unanswered}</td>
              <td style={td}>{r.reassigned}</td><td style={td}>{fmtSec(r.avg_first_reply_sec)}</td><td style={td}>{fmtSec(r.avg_duration_sec)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td style={td} colSpan={10}>No chats in this period.</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="ix-164">
      <div className="ix-165">
        <h3 className="ix-38">Website Chat Report</h3>
        <span className="ix-52" />
        <label className="ix-116">From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="ix-116">To <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <button type="button" onClick={load} disabled={busy} className="ix-166">
          {busy ? "Loading..." : "Refresh"}
        </button>
        <button type="button" onClick={download} disabled={!data} className="ix-167">
          Download CSV
        </button>
      </div>
      {err && <div className="ix-168">{err}</div>}
      {t && (
        <>
          <div className="ix-169">
            {card("Chats started", t.chats)}
            {card("Open now", t.open)}
            {card("No response", t.no_response)}
            {card("Closed", t.closed)}
            {card("Answered by an agent", t.answered)}
            {card("Not answered", t.unanswered)}
            {card("Moved to another agent", t.reassigned)}
            {card("Avg first reply", fmtSec(t.avg_first_reply_sec))}
            {card("Avg chat time", fmtSec(t.avg_duration_sec))}
          </div>
          <h4 className="ix-170">By agent</h4>
          {table(data.agents, "Agent", "agent")}
          <h4 className="ix-171">By day</h4>
          {table(data.days, "Day", "day")}
          <p className="ix-172">
            Shows chats of your own team (your reporting hierarchy); tenant admin and admin see everyone. Times are India time. &quot;Avg first reply&quot; is from the visitor starting the chat to the agent&apos;s first message; it is counted only for answered chats.
            {data.truncated ? " Only the first 3000 chats of this period are counted." : ""}
          </p>
        </>
      )}
    </section>
  );
}
