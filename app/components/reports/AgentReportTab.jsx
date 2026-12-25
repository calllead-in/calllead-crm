"use client";

import Skeleton from "@/app/components/Skeleton";
import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { fmtTalk } from "@/lib/durationBuckets";
import { guardDownload } from "@/lib/downloadGuard";
import { triggerDownload } from "@/app/components/reports/reportHelpers";

const time = (v) => (v === null || v === undefined ? "—" : fmtTalk(v));
const num = (v) => v ?? "—";
const percent = (v) => (v === null || v === undefined ? "—" : `${v}%`);

const COLUMNS = [
  ["#", "rank"], ["Agent", "name"], ["Login", "login", time], ["Calls", "calls"], ["In", "inbound"], ["Out", "outbound"],
  ["Answered", "answered"], ["Missed", "missed"], ["No answer", "no_answer"], ["AHT", "aht", time],
  ["Voicemail", "voicemail"], ["Non-call", "non_call", time], ["Avg wrap", "wrap_avg", time],
  ["Talk : wrap", "talk_to_wrap", num], ["Utilisation", "utilisation", percent],
  ["Follow-ups on time", "fu_met", num], ["Follow-ups late", "fu_late", num], ["Follow-ups missed", "fu_missed", num],
  ["Follow-ups on time %", "fu_sla", percent],
];

export default function AgentReportTab({ session, tenantId, rangeStart, rangeEnd, userId, projectId }) {
  const [state, setState] = useState({ loading: true, rows: [], ready: true, error: "" });
  const [busy, setBusy] = useState(false);
  const token = session?.access_token;

  const query = new URLSearchParams({ start: rangeStart.toISOString(), end: rangeEnd.toISOString() });
  if (tenantId) query.set("tenant_id", tenantId);
  if (userId && userId !== "all") query.set("user_id", userId);
  if (projectId && projectId !== "all") query.set("project_id", projectId);
  // The range end moves with the clock for "today", so reload on the day, not the millisecond.
  const reloadKey = [token, tenantId, userId, projectId, rangeStart.getTime(), rangeEnd.toDateString()].join("|");

  useEffect(() => {
    if (!token) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    safeJsonFetch(`/api/reports/agents?${query}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (!live) return;
        setState(
          res.ok
            ? { loading: false, rows: res.data?.rows || [], ready: res.data?.follow_ups_ready !== false, error: "" }
            : { loading: false, rows: [], ready: true, error: res.data?.error || res.error || "Could not load the report." }
        );
      })
      .catch(() => live && setState({ loading: false, rows: [], ready: true, error: "Could not load the report." }));
    return () => {
      live = false;
    };
  }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    if (!guardDownload()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/agents?${query}&format=csv`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error();
      triggerDownload(await res.blob(), "agent-report.csv");
    } catch {
      setState((s) => ({ ...s, error: "Could not download the CSV. Please try again." }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ar-card">
      <div className="ar-head">
        <div>
          <strong>Agent report and leaderboard</strong>
          <div className="ar-note">Uses the date, campaign and agent filters. Ranked by utilisation.</div>
        </div>
        <button type="button" className="rpt-btn-white" onClick={download} disabled={busy || state.loading}>
          {busy ? "Preparing..." : "Download CSV"}
        </button>
      </div>

      {state.error && <div className="ar-error" role="alert">{state.error}</div>}
      {!state.ready && <div className="ar-note">Follow-up columns need the database migration 20261230_01_agent_reports.sql.</div>}

      {state.loading ? (
        <Skeleton className="ar-note" />
      ) : state.rows.length === 0 ? (
        !state.error && <div className="ar-note">No agents for these filters.</div>
      ) : (
        <div className="ar-wrap">
          <table className="ar-table">
            <thead>
              <tr>{COLUMNS.map(([label]) => <th key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {state.rows.map((r) => (
                <tr key={r.id}>
                  {COLUMNS.map(([label, key, format]) => <td key={label}>{format ? format(r[key]) : r[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="ar-note">
        <summary>How these are calculated</summary>
        <ul>
          <li>Login: web and mobile sessions in the date range, overlaps counted once.</li>
          <li>Non-call: login minus talk and wrap. It is not measured break time.</li>
          <li>Wrap: call end to first disposition, up to 30 minutes. Needs the phone app&apos;s call record.</li>
          <li>Calls without a phone record use the dialer timer for talk time.</li>
          <li>Utilisation: (talk + wrap) / login. Login and utilisation cover all campaigns.</li>
          <li>Follow-ups: on time means called by the due time plus 30 minutes; late means called after that; missed means not called.</li>
          <li>Follow-ups on time %: on time out of all three. A dash means none were due. History starts at installation.</li>
          <li>Voicemail: calls where the agent picked a voicemail disposition.</li>
        </ul>
      </details>
    </div>
  );
}
