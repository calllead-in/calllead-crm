"use client";

// Date filter (Today / Yesterday / one day / range) + download button, shared by KYC, Payments and License history.
// With rows ticked it downloads only those; with nothing ticked it downloads everything the filters show.
export default function RecordsToolbar({ filter, onFilter, selectedCount = 0, totalCount = 0, busy = false, progress = "", onDownload, downloadLabel = "Download" }) {
  const set = (patch) => onFilter({ ...filter, ...patch });
  const inputStyle = { padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 13 };
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "8px 0" }}>
      <select value={filter.mode} onChange={(e) => set({ mode: e.target.value })} style={inputStyle} aria-label="Date filter">
        <option value="all">All dates</option>
        <option value="today">Today</option>
        <option value="yesterday">Yesterday</option>
        <option value="day">Specific day</option>
        <option value="range">Date range</option>
      </select>
      {filter.mode === "day" && <input type="date" value={filter.day} onChange={(e) => set({ day: e.target.value })} style={inputStyle} />}
      {filter.mode === "range" && (
        <>
          <input type="date" value={filter.from} onChange={(e) => set({ from: e.target.value })} style={inputStyle} aria-label="From" />
          <span style={{ fontSize: 13 }}>to</span>
          <input type="date" value={filter.to} onChange={(e) => set({ to: e.target.value })} style={inputStyle} aria-label="To" />
        </>
      )}
      <span style={{ flex: 1 }} />
      <button type="button" className="cp-btn" disabled={busy || totalCount === 0} onClick={onDownload}
        title="Ticked rows only. If nothing is ticked, everything shown by the filters is downloaded.">
        {busy ? progress || "Preparing…" : selectedCount ? `${downloadLabel} selected (${selectedCount})` : `${downloadLabel} all (${totalCount})`}
      </button>
    </div>
  );
}
