"use client";

// Same rows as the table below it, drawn as a chart. Display only: nothing is recalculated on the server.
import { useState } from "react";

const COLORS = ["#1f5fbf", "#047857", "#b45309", "#0f766e", "#c2410c", "#12284c", "#b91c1c", "#52607a"];
const num = (v) => Number(v) || 0;

export default function ReportGraph({ rows = [], label, measures, initialView = "bar" }) {
  const [key, setKey] = useState(measures[0][0]);
  const [view, setView] = useState(initialView);
  if (!rows.length) return null;

  const title = measures.find((m) => m[0] === key)[1];
  const all = rows.map((r) => ({ name: String(label(r) ?? "-"), value: num(r[key]) }));
  const total = all.reduce((s, d) => s + d.value, 0);
  // Columns keep the table's order (time slots). Bars and donut show the biggest first.
  let data = view === "column" ? all : [...all].sort((a, b) => b.value - a.value);
  if (view === "bar") data = data.slice(0, 10);
  if (view === "donut" && data.length > 8) {
    data = [...data.slice(0, 7), { name: "Others", value: data.slice(7).reduce((s, d) => s + d.value, 0) }];
  }
  const max = Math.max(1, ...data.map((d) => d.value));
  const pct = (v) => (total ? Math.round((v / total) * 100) : 0);
  let at = 0;
  const stops = data.map((d, i) => {
    const from = at;
    at += total ? (d.value / total) * 100 : 0;
    return `${COLORS[i % COLORS.length]} ${from}% ${at}%`;
  });

  return (
    <section className="rg" aria-label={`${title} chart`}>
      <div className="rg-tiles" role="group" aria-label="Value to show">
        {measures.map(([k, t]) => {
          const values = rows.map((r) => num(r[k]));
          const peak = k === "logged_in_agents"; // adding agents across hours would count the same person again
          return (
            <button type="button" key={k} className="rg-tile" aria-pressed={key === k} onClick={() => setKey(k)}>
              <strong>{(peak ? Math.max(...values) : values.reduce((x, y) => x + y, 0)).toLocaleString("en-IN")}</strong>
              <span>{peak ? `Peak ${t.toLowerCase()}` : t}</span>
            </button>
          );
        })}
      </div>

      <div className="rg-head">
        <h5>{title}</h5>
        <div className="rg-seg" role="group" aria-label="Chart type">
          {["bar", "column", "donut"].map((v) => (
            <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {!total ? (
        <p className="rg-sub">No {title.toLowerCase()} for these filters.</p>
      ) : view === "bar" ? (
        <ul className="rg-bars">
          {data.map((d, i) => (
            <li key={i}>
              <span className="rg-name">{d.name}</span>
              <span className="rg-val"><strong>{d.value.toLocaleString("en-IN")}</strong> {pct(d.value)}%</span>
              <span className="rg-track"><span style={{ width: `${(d.value / max) * 100}%` }} /></span>
            </li>
          ))}
          {all.length > 10 && <li className="rg-sub">Top 10 of {all.length}. The table shows all.</li>}
        </ul>
      ) : view === "column" ? (
        <div className="rg-cols">
          {data.map((d, i) => (
            <div key={i} className="rg-col" title={`${d.name}: ${d.value}`}>
              <strong>{d.value || ""}</strong>
              <span style={{ height: `${(d.value / max) * 120}px` }} />
              <small>{d.name}</small>
            </div>
          ))}
        </div>
      ) : (
        <div className="rg-donut-wrap">
          <div className="rg-ring">
            <div className="rg-donut" style={{ background: `conic-gradient(${stops.join(",")})` }} aria-hidden="true" />
            <strong>{total.toLocaleString("en-IN")}</strong>
          </div>
          <ul className="rg-legend">
            {data.map((d, i) => (
              <li key={i}>
                <i style={{ background: COLORS[i % COLORS.length] }} />
                <span>{d.name}</span>
                <strong>{d.value} ({pct(d.value)}%)</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
