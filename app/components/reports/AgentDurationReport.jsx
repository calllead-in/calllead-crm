"use client";

import { useMemo, useState } from "react";
import { BUCKETS, buildDurationReport, fmtTalk } from "@/lib/durationBuckets";
import { exportRowsToCsv } from "@/app/components/reports/reportHelpers";

const FLAG = {
  above: { label: "Above team avg", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
  below: { label: "Below team avg", bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" },
  near: { label: "Near team avg", bg: "#f8fafc", color: "#475569", border: "#e2e8f0" },
  none: { label: "-", bg: "transparent", color: "#94a3b8", border: "transparent" },
};

const pct = (d) => `${d > 0 ? "+" : ""}${Math.round(d * 100)}%`;

export default function AgentDurationReport({ calls, agents, isAgentRole, dateStamp }) {
  const [mode, setMode] = useState("count"); // count | percent
  const { rows, team } = useMemo(() => buildDurationReport(calls, agents), [calls, agents]);
  const withCalls = rows.filter((r) => r.calls > 0);
  const maxCalls = Math.max(1, ...withCalls.map((r) => r.calls));

  const W = 640;
  const labelW = 150;
  const barW = W - labelW - 70;
  const rowH = 30;
  const H = Math.max(60, withCalls.length * rowH + 16);

  const download = () => {
    exportRowsToCsv(
      `agent-duration-report-${dateStamp || "export"}.csv`,
      ["Agent", "Connected calls", "Total talk time (s)", "AHT (s)", "AHT vs team avg", ...BUCKETS.map((b) => b.label)],
      rows.map((r) => [
        r.name, r.calls, r.talk, r.aht,
        r.flag === "none" ? "" : pct(r.diff),
        ...BUCKETS.map((b) => r.buckets[b.key]),
      ])
    );
  };

  const card = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 14, marginTop: 12 };

  return (
    <div>
      <div style={{ ...card, marginTop: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Call duration by agent</div>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              Connected calls only (talk time above 0). AHT = total talk time / connected calls.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div style={{ textAlign: "right", fontSize: 12, color: "#475569" }}>
              {isAgentRole ? "My AHT" : "Team AHT"}: <strong style={{ fontSize: 15 }}>{fmtTalk(team.aht)}</strong>
              <div>{team.calls} connected calls · {fmtTalk(team.talk)} talk</div>
            </div>
            {["count", "percent"].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rpt-toggle${mode === m ? " is-on" : ""}`}
              >
                {m === "count" ? "Calls" : "% share"}
              </button>
            ))}
            <button type="button" onClick={download} className="rpt-btn-white">Download CSV</button>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "12px 0 4px" }}>
          {BUCKETS.map((b) => (
            <span key={b.key} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#334155" }}>
              <span style={{ width: 11, height: 11, borderRadius: 3, background: b.color, display: "inline-block" }} />
              {b.label}
            </span>
          ))}
        </div>

        {withCalls.length === 0 ? (
          <div style={{ padding: 20, color: "#64748b", fontSize: 13 }}>No connected calls with talk time for the current filters.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Call duration buckets per agent" style={{ width: "100%", minWidth: 480, height: "auto" }}>
              {withCalls.map((r, i) => {
                const y = 8 + i * rowH;
                const scale = mode === "percent" ? barW / r.calls : barW / maxCalls;
                let x = labelW;
                return (
                  <g key={r.id}>
                    <text x={labelW - 8} y={y + 15} textAnchor="end" fontSize="11.5" fontWeight="600" fill="#334155">
                      {r.name.length > 20 ? `${r.name.slice(0, 19)}…` : r.name}
                    </text>
                    {BUCKETS.map((b) => {
                      const n = r.buckets[b.key];
                      if (!n) return null;
                      const w = n * scale;
                      const rect = (
                        <rect key={b.key} x={x} y={y} width={Math.max(1, w)} height={20} fill={b.color}>
                          <title>{`${r.name} · ${b.label}: ${n} call(s) (${Math.round((n / r.calls) * 100)}%)`}</title>
                        </rect>
                      );
                      x += w;
                      return rect;
                    })}
                    <text x={x + 6} y={y + 15} fontSize="11" fill="#475569">
                      {mode === "percent" ? "100%" : r.calls}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      <div style={{ ...card, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
              <th style={{ padding: "6px 8px" }}>Agent</th>
              <th style={{ padding: "6px 8px" }}>Connected calls</th>
              <th style={{ padding: "6px 8px" }}>Total talk</th>
              <th style={{ padding: "6px 8px" }}>AHT</th>
              {!isAgentRole && <th style={{ padding: "6px 8px" }}>vs team avg</th>}
              {BUCKETS.map((b) => (
                <th key={b.key} style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>{b.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const f = FLAG[r.flag];
              return (
                <tr key={r.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "6px 8px", fontWeight: 600 }}>{r.name}</td>
                  <td style={{ padding: "6px 8px" }}>{r.calls}</td>
                  <td style={{ padding: "6px 8px" }}>{r.calls ? fmtTalk(r.talk) : "-"}</td>
                  <td style={{ padding: "6px 8px", fontWeight: 600 }}>{r.calls ? fmtTalk(r.aht) : "-"}</td>
                  {!isAgentRole && (
                    <td style={{ padding: "6px 8px" }}>
                      <span style={{ background: f.bg, color: f.color, border: `1px solid ${f.border}`, borderRadius: 999, padding: "2px 8px", fontSize: 12, whiteSpace: "nowrap" }}>
                        {r.flag === "none" ? "-" : `${pct(r.diff)} · ${f.label}`}
                      </span>
                    </td>
                  )}
                  {BUCKETS.map((b) => (
                    <td key={b.key} style={{ padding: "6px 8px" }}>{r.buckets[b.key] || "-"}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>
          Team AHT is total talk time of all listed agents / all their connected calls. "Above" or "below" means more than 5% away from it.
        </div>
      </div>
    </div>
  );
}
