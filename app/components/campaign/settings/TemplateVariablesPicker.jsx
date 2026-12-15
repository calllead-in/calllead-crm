"use client";

import { useMemo, useState } from "react";

export default function TemplateVariablesPicker({
  variables = [],
  defaultPlaceholders = {},
  onChangeDefaultPlaceholder,
  onInsertToken,
  title = "Allowed Template Variables & Default Placeholders",
  subtitle = "Click + Insert to insert a variable into your template. If a lead's value is blank, its default placeholder is used (or left empty if no default is set).",
}) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return variables;
    return (variables || []).filter(
      (v) =>
        v.token.toLowerCase().includes(q) ||
        v.label.toLowerCase().includes(q) ||
        v.source.toLowerCase().includes(q) ||
        String(defaultPlaceholders[v.key] ?? "")
          .toLowerCase()
          .includes(q)
    );
  }, [variables, search, defaultPlaceholders]);

  return (
    <div className="ss-picker">
      <div className="ss-picker-head">
        <div>
          <div className="ss-title">{title}</div>
          <div className="ss-hint">{subtitle}</div>
        </div>
        <input
          className="cp-input"
          type="text"
          placeholder="Search variables..."
          aria-label="Search variables"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="ss-picker-scroll">
        <table className="ss-table">
          <thead>
            <tr>
              <th>Variable</th>
              <th>Field / Source</th>
              <th>Default Placeholder (If Blank)</th>
              <th className="ss-th-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => {
              const placeholderVal = Object.prototype.hasOwnProperty.call(
                defaultPlaceholders,
                item.key
              )
                ? defaultPlaceholders[item.key]
                : item.defaultPlaceholder || "";

              return (
                <tr key={item.key}>
                  <td data-label="Variable">
                    <code className="ss-code">{item.token}</code>
                  </td>
                  <td data-label="Source">
                    <div className="ss-title">{item.label}</div>
                    <div className="ss-hint">{item.source}</div>
                  </td>
                  <td data-label="Default if blank">
                    <input
                      className="cp-input"
                      type="text"
                      placeholder="Leave blank if none"
                      aria-label={`Default placeholder for ${item.label}`}
                      value={placeholderVal}
                      onChange={(e) => onChangeDefaultPlaceholder?.(item.key, e.target.value)}
                    />
                  </td>
                  <td className="ss-td-right">
                    <button
                      type="button"
                      className="cp-btn cp-btn--primary ss-btn-sm"
                      onClick={() => onInsertToken?.(item.token, item.key)}
                    >
                      + Insert
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr className="ss-tr-plain">
                <td colSpan={4} className="ss-empty-row">
                  {variables.length === 0
                    ? "No variables available yet. Add campaign fields first."
                    : "No matching variables found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
