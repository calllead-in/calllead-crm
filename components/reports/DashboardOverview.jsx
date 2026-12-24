"use client";
import { fmtTalk } from "@/lib/durationBuckets";

const pc = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "-");

function Card({ title, onMore, children }) {
  return (
    <div className="rpt-card-5">
      <div className="rpt-dash-head">
        <h4>{title}</h4>
        {onMore && <button type="button" onClick={onMore}>View all</button>}
      </div>
      {children}
    </div>
  );
}

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <small>No data for these filters.</small>;
  return rows.map(([label, value, note]) => (
    <div key={label} className="rpt-dash-row">
      <span>{label}</span>
      <span className="rpt-dash-track"><i style={{ width: `${(value / max) * 100}%` }} /></span>
      <strong>{value}{note ? ` · ${note}` : ""}</strong>
    </div>
  ));
}

function Table({ head, rows }) {
  if (!rows.length) return <small>No data for these filters.</small>;
  return (
    <div className="rpt-scroll">
      <table className="rpt-table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(([key, ...cells]) => <tr key={key}>{cells.map((c, i) => <td key={head[i]}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function DashboardOverview({ summary, leads, calls, range, campaigns, agents, dispositions, recentCalls, userById, onOpen }) {
  const now = Date.now();
  const overdue = leads.filter((l) => l.follow_up_at && new Date(l.follow_up_at).getTime() < now).length;

  // Speed to first call: median wait for leads created in the selected range.
  const firstCall = new Map();
  for (const c of calls) {
    const t = new Date(c.created_at).getTime();
    const id = String(c.lead_id || "");
    if (id && (!firstCall.has(id) || t < firstCall.get(id))) firstCall.set(id, t);
  }
  const waits = [];
  for (const l of leads) {
    const made = new Date(l.created_at).getTime();
    const first = firstCall.get(String(l.id));
    if (first >= made && made >= range.start.getTime() && made <= range.end.getTime()) waits.push((first - made) / 1000);
  }
  waits.sort((a, b) => a - b);
  const median = waits.length ? fmtTalk(waits[Math.floor((waits.length - 1) / 2)]) : "-";

  const total = summary.total_leads || 0;
  const funnel = [
    ["Total leads", total],
    ["Assigned", summary.assigned_leads || 0],
    ["Follow-up", summary.pending_leads || 0],
    ["Completed", summary.completed_leads || 0],
  ].map(([l, v]) => [l, v, pc(v, total)]);
  const outcomes = [...dispositions].sort((a, b) => b.total_calls - a.total_calls).slice(0, 5).map((d) => [d.disposition, d.total_calls]);
  const top = (list) => [...list].sort((a, b) => b.total_calls - a.total_calls).slice(0, 5);

  return (
    <div className="rpt-dash">
      <Card title="Lead funnel">
        <Bars rows={funnel} />
        <small>Overdue follow-ups now: <strong>{overdue}</strong> · Median time to first call: <strong>{median}</strong></small>
      </Card>
      <Card title="Top dispositions" onMore={() => onOpen("disposition")}><Bars rows={outcomes} /></Card>
      <Card title="Campaign comparison" onMore={() => onOpen("campaign")}>
        <Table head={["Campaign", "Leads", "Calls", "Connect", "Done"]}
          rows={top(campaigns).map((c) => [c.project_id, c.campaign_name, c.filtered_leads ?? c.total_leads, c.total_calls, pc(c.connected_calls, c.total_calls), c.completed_leads])} />
      </Card>
      <Card title="Top agents" onMore={() => onOpen("agent")}>
        <Table head={["Agent", "Calls", "Connect", "Talk"]}
          rows={top(agents).map((a) => [a.user_id, a.name, a.total_calls, pc(a.connected_calls, a.total_calls), fmtTalk(a.total_duration)])} />
      </Card>
      <div className="rpt-dash-wide">
        <Card title="Recent calls" onMore={() => onOpen("call_logs")}>
          <Table head={["Time", "Phone", "Agent", "Disposition", "Talk"]}
            rows={recentCalls.slice(0, 5).map((c) => [c.id, new Date(c.created_at).toLocaleString(), c.phone, userById[c.user_id]?.full_name || "-", c.disposition || "-", fmtTalk(c.duration_seconds)])} />
        </Card>
      </div>
    </div>
  );
}
