"use client";

import { LEAD_ORIGINS } from "@/lib/leadOrigin";
import { useState } from "react";
import { buildOptions, prune, withCampaignNames } from "@/lib/leadFilters";

export function FilterChips({ chips, onRemove, onClear }) {
  if (!chips.length) return null;
  return (
    <div className="lf-chips">
      {chips.map((c) => (
        <button type="button" key={c.label} className="cp-btn" aria-label={`Remove filter ${c.label}`} onClick={() => onRemove(c.patch)}>{c.label} ✕</button>
      ))}
      <button type="button" className="cp-btn" onClick={onClear}>Clear all</button>
    </div>
  );
}

export default function LeadFilterPanel({ draft, setDraft, data, users, isAgent, onApply, onClear, onClose }) {
  const [note, setNote] = useState("");
  const { campaigns } = data;
  const opts = buildOptions({ ...data, filters: draft });
  const set = (key) => (e) => setDraft((f) => ({ ...f, [key]: e.target.value, ...(key === "disposition" ? { secondary: "all" } : {}) }));
  const ids = campaigns.map((c) => String(c.id));
  const picked = draft.campaignIds.length ? draft.campaignIds : ids;

  function pick(list) {
    if (list.length === ids.length) list = [];
    const changed = { ...draft, campaignIds: list };
    const { next, dropped } = data.loading ? { next: changed, dropped: [] } : prune(changed, buildOptions({ ...data, filters: changed }));
    setDraft(next);
    setNote(dropped.length ? `Cleared ${dropped.join(", ")}: not in the selected campaigns.` : "");
  }
  function toggle(id) {
    const list = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    if (list.length) pick(list);
  }

  const input = (label, key, type = "text") => (
    <label className="dl-label">{label}
      <input className="cp-input" type={type} value={draft[key]} onChange={set(key)} />
    </label>
  );
  const select = (label, key, first, list, disabled) => (
    <label className="dl-label">{label}
      <select className="cp-select" value={draft[key]} onChange={set(key)} disabled={disabled}>
        {first.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        {list.map((o) => <option key={o.key} value={o.key}>{withCampaignNames(o, campaigns)}</option>)}
      </select>
    </label>
  );
  const subs = [...(opts.disp.get(draft.disposition)?.subs?.values() || [])];

  return (
    <form className="lf-panel" aria-label="Filters" onSubmit={(e) => { e.preventDefault(); onApply(); }} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="lf-head"><strong>Filters</strong><button type="button" className="cp-btn" onClick={onClose}>Close</button></div>
      <div className="lf-scroll">
        {campaigns.length > 1 && (
          <fieldset className="lf-campaigns">
            <legend>Campaigns ({picked.length} of {ids.length})</legend>
            <label className="lf-camp">
              <input type="checkbox" checked={!draft.campaignIds.length} onChange={() => pick([])} /> All campaigns
            </label>
            {campaigns.map((c) => (
              <span className="lf-camp" key={c.id}>
                <label><input type="checkbox" checked={picked.includes(String(c.id))} onChange={() => toggle(String(c.id))} /> {c.name}</label>
                <button type="button" aria-label={`Only ${c.name}`} onClick={() => pick([String(c.id)])}>Only</button>
              </span>
            ))}
          </fieldset>
        )}
        {data.loading && <p role="status">Loading options…</p>}
        <div className="lf-grid">
          {input("Name or serial", "search")}
          {input("Phone or email", "contact")}
          {select("Lead type", "leadType", [["all", "All"], ["fresh", "Fresh"], ["followup", "Follow-up"], ["overdue", "Overdue"], ...(data.queue ? [["fresh_followup", "Fresh + follow-up"]] : [])], [])}
          {select("Disposition", "disposition", [["all", "All"], ["__none__", "No disposition"]], [...opts.disp.values()])}
          {select("Secondary disposition", "secondary", [["all", "All"], ["__none__", "None"]], subs, ["all", "__none__"].includes(draft.disposition))}
        </div>
        {note && <p role="status">{note}</p>}
        <details>
          <summary>More filters</summary>
          <div className="lf-grid">
            {select("Status", "status", [["all", "All"]], [...opts.status.values()])}
            {!isAgent && select("Handler", "assignee", [["all", "All"], ["__unassigned__", "Unassigned"]], users.map((u) => ({ key: u.id, label: u.full_name || u.email, campaigns: new Set() })))}
            {input("Lead Source", "source")}
            {select("Upload Type", "uploadType", [["all", "All"], ...LEAD_ORIGINS.map((o) => [o.label, o.label])], [])}
            {input("Follow-up due date", "dueDate", "date")}
            <div className="lf-dates">{input("Created from", "createdFrom", "date")}{input("Created to", "createdTo", "date")}</div>
            <div className="lf-dates">{input("Last called from", "calledFrom", "date")}{input("Last called to", "calledTo", "date")}</div>
            {[...opts.fields.values()].map((o) => (
              <label key={o.key} className="dl-label">{withCampaignNames(o, campaigns)}
                <input className="cp-input" value={draft.fields[o.key] || ""} onChange={(e) => setDraft((f) => ({ ...f, fields: { ...f.fields, [o.key]: e.target.value } }))} />
              </label>
            ))}
          </div>
        </details>
      </div>
      <div className="lf-foot">
        <button type="submit" className="cp-btn">Apply filter</button>
        <button type="button" className="cp-btn" onClick={() => { setNote(""); onClear(); }}>Clear</button>
      </div>
    </form>
  );
}
