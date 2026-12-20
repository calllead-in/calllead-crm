"use client";

import { useState } from "react";

// Tabbed feature tour for the home page.
export default function FeatureExplorer({ tabs = [] }) {
  const [id, setId] = useState(tabs[0]?.id);
  const cur = tabs.find((t) => t.id === id) || tabs[0];
  if (!cur) return null;
  return (
    <div className="xp">
      <div className="xp-tabs" role="tablist" aria-label="Product features">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={t.id === cur.id} aria-controls={`panel-${t.id}`}
            className={`xp-tab${t.id === cur.id ? " on" : ""}`} onClick={() => setId(t.id)}>
            <span aria-hidden="true">{t.icon}</span> {t.title}
          </button>
        ))}
      </div>
      <div className="xp-panel card" role="tabpanel" id={`panel-${cur.id}`} aria-labelledby={`tab-${cur.id}`}>
        <h3>{cur.title}</h3>
        <p className="lead" style={{ marginBottom: 14 }}>{cur.blurb}</p>
        <ul className="list">
          {cur.points.map((p) => <li key={p}>{p}</li>)}
        </ul>
      </div>
    </div>
  );
}
