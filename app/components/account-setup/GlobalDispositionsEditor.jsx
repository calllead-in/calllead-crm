"use client";

import { Fragment, useMemo, useState } from "react";
import { getSecondaryConfig, STATUS_TYPES, cleanCallResult } from "@/lib/dispositionConfig";

// Same look and behaviour as the campaign "Disposition" and "Lead Status"
// screens, but it edits the Global Settings lists in memory. Everything is
// stored by the existing "Save Global Settings" button.

const inputStyle = { padding: "7px 10px", borderRadius: 7, border: "1px solid #cbd5e1", fontSize: 13 };
const smallBtn = { padding: "4px 9px", borderRadius: 6, cursor: "pointer" };
const dangerBtn = { ...smallBtn, border: "1px solid #fecaca", background: "#fef2f2", color: "#991b1b" };
const primaryBtn = {
  padding: "7px 14px",
  borderRadius: 7,
  border: "1px solid #1d4ed8",
  background: "#2563eb",
  color: "#ffffff",
  fontWeight: 600,
  fontSize: 12.5,
  cursor: "pointer",
};
const cardStyle = { padding: 18, border: "1px solid #cbd5e1", borderRadius: 10, background: "#ffffff" };

const MAX_NAME = 80;
const keyOf = (n) => String(n || "").trim().toLowerCase();

function splitNames(text) {
  const seen = new Set();
  const out = [];
  for (const raw of String(text || "").split(",")) {
    const n = raw.trim().slice(0, MAX_NAME);
    if (n && !seen.has(keyOf(n))) {
      seen.add(keyOf(n));
      out.push(n);
    }
  }
  return out.slice(0, 30);
}

function ResultBadge({ value, inherited }) {
  if (!value) return <span style={{ fontSize: 11.5, color: "#94a3b8" }}>Auto</span>;
  const ok = value === "connected";
  return (
    <span
      style={{
        fontSize: 11.5,
        fontWeight: 700,
        padding: "1px 7px",
        borderRadius: 10,
        background: ok ? "#dcfce7" : "#fee2e2",
        color: ok ? "#166534" : "#991b1b",
        opacity: inherited ? 0.7 : 1,
      }}
    >
      {ok ? "Connected" : "Not Connected"}
    </span>
  );
}

function resultSelect(value, onChange, emptyLabel, style = inputStyle) {
  return (
    <select value={value || ""} onChange={(e) => onChange(cleanCallResult(e.target.value))} style={style}>
      <option value="">{emptyLabel}</option>
      <option value="connected">Call result: Connected</option>
      <option value="not_connected">Call result: Not Connected</option>
    </select>
  );
}

function buildSecondaryConfig(names, cfg, primaryFollowUp) {
  return names.map((name) => {
    const c = cfg[keyOf(name)] || {};
    return {
      name,
      requires_followup: typeof c.requires_followup === "boolean" ? c.requires_followup : primaryFollowUp,
      linked_status: c.linked_status || "",
      call_result: cleanCallResult(c.call_result),
    };
  });
}

function cfgFromDisposition(d) {
  const out = {};
  for (const s of getSecondaryConfig(d)) {
    out[keyOf(s.name)] = {
      requires_followup: s.requires_followup === null ? Boolean(d?.requires_followup) : s.requires_followup,
      linked_status: s.linked_status || "",
      call_result: s.call_result || "",
    };
  }
  return out;
}

function SecondaryRows({ names, cfg, setCfg, primaryFollowUp, statusNames }) {
  if (names.length === 0) return null;
  const patch = (name, p) =>
    setCfg((prev) => ({ ...prev, [keyOf(name)]: { ...(prev[keyOf(name)] || {}), ...p } }));
  return (
    <div
      style={{
        width: "100%",
        border: "1px solid #e2e8f0",
        borderRadius: 8,
        background: "#f8fafc",
        padding: "8px 10px",
        display: "grid",
        gap: 6,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, color: "#334155" }}>
        Per secondary disposition: follow-up needed, linked status and call result
      </div>
      {names.map((name) => {
        const c = cfg[keyOf(name)] || {};
        const followUp = typeof c.requires_followup === "boolean" ? c.requires_followup : primaryFollowUp;
        return (
          <div key={name} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ minWidth: 150, fontSize: 13, fontWeight: 600 }}>{name}</span>
            <label style={{ fontSize: 12.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={followUp}
                onChange={(e) => patch(name, { requires_followup: e.target.checked })}
              />{" "}
              Follow-Up
            </label>
            <select
              value={c.linked_status || ""}
              onChange={(e) => patch(name, { linked_status: e.target.value })}
              style={{ ...inputStyle, padding: "5px 8px" }}
            >
              <option value="">Status: same as primary</option>
              {statusNames.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
            {resultSelect(c.call_result, (v) => patch(name, { call_result: v }), "Call result: same as primary", {
              ...inputStyle,
              padding: "5px 8px",
            })}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dispositions
// ---------------------------------------------------------------------------
export function GlobalDispositionsEditor({
  dispositions = [],
  setDispositions,
  statuses = [],
  onRenameDisposition,
  onNotify,
}) {
  const [name, setName] = useState("");
  const [secText, setSecText] = useState("");
  const [followUp, setFollowUp] = useState(false);
  const [linkedStatus, setLinkedStatus] = useState("");
  const [callResult, setCallResult] = useState("");
  const [secCfg, setSecCfg] = useState({});

  const [editIdx, setEditIdx] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", secondaryText: "", requires_followup: false, linked_status: "", call_result: "" });
  const [editSecCfg, setEditSecCfg] = useState({});

  const statusNames = useMemo(
    () => Array.from(new Set((statuses || []).map((s) => s?.name).filter(Boolean))),
    [statuses]
  );
  const addNames = splitNames(secText);
  const editNames = splitNames(editForm.secondaryText);

  const stats = useMemo(() => {
    let connected = 0;
    let notConnected = 0;
    let unset = 0;
    let badLinks = 0;
    for (const d of dispositions) {
      const r = cleanCallResult(d.call_result);
      if (r === "connected") connected += 1;
      else if (r === "not_connected") notConnected += 1;
      else unset += 1;
      if (statusNames.length) {
        if (d.linked_status && !statusNames.includes(d.linked_status)) badLinks += 1;
        for (const s of getSecondaryConfig(d)) {
          if (s.linked_status && !statusNames.includes(s.linked_status)) badLinks += 1;
        }
      }
    }
    return { connected, notConnected, unset, badLinks };
  }, [dispositions, statusNames]);

  function handleAdd(e) {
    e.preventDefault();
    const cleanName = name.trim().slice(0, MAX_NAME);
    if (!cleanName) return;
    if (dispositions.some((d) => keyOf(d.name) === keyOf(cleanName))) {
      onNotify?.(`Disposition "${cleanName}" already exists.`);
      return;
    }
    const secondaryConfig = buildSecondaryConfig(addNames, secCfg, followUp);
    setDispositions((prev) => [
      ...prev,
      {
        name: cleanName,
        secondary_options: addNames,
        secondary_config: secondaryConfig,
        requires_followup: addNames.length > 0 ? secondaryConfig.some((s) => s.requires_followup) : followUp,
        linked_status: linkedStatus,
        call_result: callResult,
      },
    ]);
    setName("");
    setSecText("");
    setFollowUp(false);
    setLinkedStatus("");
    setCallResult("");
    setSecCfg({});
  }

  function startEdit(idx, d) {
    setEditIdx(idx);
    setEditForm({
      name: d.name || "",
      secondaryText: (d.secondary_options || []).join(", "),
      requires_followup: Boolean(d.requires_followup),
      linked_status: d.linked_status || "",
      call_result: cleanCallResult(d.call_result),
    });
    setEditSecCfg(cfgFromDisposition(d));
  }

  function saveEdit(idx) {
    const newName = editForm.name.trim().slice(0, MAX_NAME);
    if (!newName) return;
    if (dispositions.some((d, i) => i !== idx && keyOf(d.name) === keyOf(newName))) {
      onNotify?.(`Disposition "${newName}" already exists.`);
      return;
    }
    const oldName = dispositions[idx]?.name;
    const secondaryConfig = buildSecondaryConfig(editNames, editSecCfg, editForm.requires_followup);
    setDispositions((prev) =>
      prev.map((d, i) =>
        i === idx
          ? {
              ...d,
              name: newName,
              secondary_options: editNames,
              secondary_config: secondaryConfig,
              requires_followup:
                editNames.length > 0 ? secondaryConfig.some((s) => s.requires_followup) : editForm.requires_followup,
              linked_status: editForm.linked_status,
              call_result: editForm.call_result,
            }
          : d
      )
    );
    if (oldName && oldName !== newName) onRenameDisposition?.(oldName, newName);
    setEditIdx(null);
  }

  function remove(idx) {
    const d = dispositions[idx];
    if (typeof window !== "undefined" && !window.confirm(`Delete disposition "${d?.name}"?`)) return;
    setDispositions((prev) => prev.filter((_, i) => i !== idx));
    if (editIdx === idx) setEditIdx(null);
  }

  function move(idx, dir) {
    const to = idx + dir;
    if (to < 0 || to >= dispositions.length) return;
    setDispositions((prev) => {
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
    setEditIdx(null);
  }

  const statusSelect = (value, onChange) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
      <option value="">Linked status: none</option>
      {statusNames.map((s) => (
        <option key={s} value={s}>
          Linked status: {s}
        </option>
      ))}
      {value && !statusNames.includes(value) && <option value={value}>Linked status: {value}</option>}
    </select>
  );

  return (
    <div style={cardStyle}>
      <h4 style={{ marginTop: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
        Disposition (Primary &amp; Secondary — {dispositions.length})
      </h4>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, fontSize: 12 }}>
        <span style={{ padding: "2px 9px", borderRadius: 12, background: "#dcfce7", color: "#166534", fontWeight: 700 }}>
          Connected: {stats.connected}
        </span>
        <span style={{ padding: "2px 9px", borderRadius: 12, background: "#fee2e2", color: "#991b1b", fontWeight: 700 }}>
          Not Connected: {stats.notConnected}
        </span>
        {stats.unset > 0 && (
          <span style={{ padding: "2px 9px", borderRadius: 12, background: "#fef9c3", color: "#854d0e", fontWeight: 700 }}>
            Auto (by name): {stats.unset}
          </span>
        )}
        {stats.badLinks > 0 && (
          <span style={{ padding: "2px 9px", borderRadius: 12, background: "#ffedd5", color: "#9a3412", fontWeight: 700 }}>
            {stats.badLinks} link(s) point to a status that is not in the Lead Status list
          </span>
        )}
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "#475569" }}>
        Call result decides how reports count a call. Calls are made from the agent&apos;s mobile, so the disposition picked
        is the only source. A secondary can override its primary.
      </p>

      <form onSubmit={handleAdd} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <input
          placeholder="Primary disposition (e.g. Interested)"
          value={name}
          maxLength={MAX_NAME}
          onChange={(e) => setName(e.target.value)}
          required
          style={{ ...inputStyle, minWidth: 190 }}
        />
        <input
          placeholder="Secondary dispositions (comma separated)"
          value={secText}
          onChange={(e) => setSecText(e.target.value)}
          style={{ ...inputStyle, minWidth: 230 }}
        />
        {addNames.length === 0 ? (
          <label style={{ fontSize: 12.5, cursor: "pointer" }}>
            <input type="checkbox" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} /> Follow-Up
          </label>
        ) : (
          <span style={{ fontSize: 12, color: "#64748b" }}>Follow-up is set per secondary below</span>
        )}
        {statusSelect(linkedStatus, setLinkedStatus)}
        {resultSelect(callResult, setCallResult, "Call result: auto (by name)")}
        <button type="submit" style={primaryBtn}>
          + Add Disposition
        </button>
        <SecondaryRows names={addNames} cfg={secCfg} setCfg={setSecCfg} primaryFollowUp={followUp} statusNames={statusNames} />
      </form>

      <table border="1" cellPadding="8" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#f8fafc", textAlign: "left" }}>
            <th>Primary Disposition</th>
            <th>Secondary Dispositions</th>
            <th>Call Result</th>
            <th>Linked Status</th>
            <th>Follow-Up</th>
            <th>Modify</th>
          </tr>
        </thead>
        <tbody>
          {dispositions.map((d, idx) => {
            const isEditing = editIdx === idx;
            const secList = getSecondaryConfig(d);
            const primaryResult = cleanCallResult(d.call_result);
            return (
              <Fragment key={`${d.name}-${idx}`}>
                <tr>
                  <td>
                    {isEditing ? (
                      <input
                        value={editForm.name}
                        maxLength={MAX_NAME}
                        onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                        style={{ ...inputStyle, padding: "5px 8px" }}
                      />
                    ) : (
                      <strong>{d.name}</strong>
                    )}
                  </td>
                  <td>
                    {isEditing ? (
                      <input
                        placeholder="Sub1, Sub2"
                        value={editForm.secondaryText}
                        onChange={(e) => setEditForm((f) => ({ ...f, secondaryText: e.target.value }))}
                        style={{ ...inputStyle, padding: "5px 8px", width: "100%", boxSizing: "border-box" }}
                      />
                    ) : secList.length > 0 ? (
                      <div style={{ display: "grid", gap: 3 }}>
                        {secList.map((s) => {
                          const fu = s.requires_followup === null ? Boolean(d.requires_followup) : s.requires_followup;
                          return (
                            <div key={s.name}>
                              {s.name}{" "}
                              <span style={{ fontSize: 11.5, color: fu ? "#b45309" : "#64748b" }}>
                                {fu ? "· Follow-Up" : "· No follow-up"}
                              </span>
                              {s.linked_status && (
                                <span style={{ fontSize: 11.5, color: "#1d4ed8" }}> → {s.linked_status}</span>
                              )}
                              {s.call_result && (
                                <span style={{ marginLeft: 6 }}>
                                  <ResultBadge value={s.call_result} />
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {isEditing ? (
                      resultSelect(editForm.call_result, (v) => setEditForm((f) => ({ ...f, call_result: v })), "Auto (by name)", {
                        ...inputStyle,
                        padding: "5px 8px",
                      })
                    ) : (
                      <ResultBadge value={primaryResult} />
                    )}
                  </td>
                  <td>
                    {isEditing ? statusSelect(editForm.linked_status, (v) => setEditForm((f) => ({ ...f, linked_status: v }))) : d.linked_status || "—"}
                  </td>
                  <td>
                    {isEditing ? (
                      editNames.length === 0 ? (
                        <label style={{ fontSize: 12, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={editForm.requires_followup}
                            onChange={(e) => setEditForm((f) => ({ ...f, requires_followup: e.target.checked }))}
                          />{" "}
                          Follow-Up
                        </label>
                      ) : (
                        <span style={{ fontSize: 12, color: "#64748b" }}>Per secondary</span>
                      )
                    ) : secList.length > 0 ? (
                      "Per secondary"
                    ) : d.requires_followup ? (
                      "Required"
                    ) : (
                      "Standard"
                    )}
                  </td>
                  <td>
                    {isEditing ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" onClick={() => saveEdit(idx)} style={smallBtn}>
                          Save
                        </button>
                        <button type="button" onClick={() => setEditIdx(null)} style={smallBtn}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button type="button" onClick={() => startEdit(idx, d)} style={smallBtn}>
                          Edit
                        </button>
                        <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} style={smallBtn} title="Move up">
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => move(idx, 1)}
                          disabled={idx === dispositions.length - 1}
                          style={smallBtn}
                          title="Move down"
                        >
                          ↓
                        </button>
                        <button type="button" onClick={() => remove(idx)} style={dangerBtn}>
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
                {isEditing && editNames.length > 0 && (
                  <tr>
                    <td colSpan={6}>
                      <SecondaryRows
                        names={editNames}
                        cfg={editSecCfg}
                        setCfg={setEditSecCfg}
                        primaryFollowUp={editForm.requires_followup}
                        statusNames={statusNames}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {dispositions.length === 0 && (
            <tr>
              <td colSpan={6} style={{ color: "#64748b" }}>
                No dispositions added yet. Click &quot;Load New Defaults&quot; for the industry starter set.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lead statuses
// ---------------------------------------------------------------------------
export function GlobalStatusesEditor({ statuses = [], setStatuses, setDispositions, onNotify }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("open");
  const [editIdx, setEditIdx] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", status_type: "open" });

  const typeLabel = (t) => STATUS_TYPES.find((x) => x.id === t)?.label || t;

  // Keep every disposition link in step when a status is renamed or removed.
  function relink(oldName, newName) {
    setDispositions?.((prev) =>
      prev.map((d) => ({
        ...d,
        linked_status: d.linked_status === oldName ? newName : d.linked_status,
        secondary_config: (Array.isArray(d.secondary_config) ? d.secondary_config : []).map((s) =>
          s?.linked_status === oldName ? { ...s, linked_status: newName } : s
        ),
      }))
    );
  }

  function handleAdd(e) {
    e.preventDefault();
    const n = name.trim().slice(0, 40);
    if (!n) return;
    if (statuses.some((s) => keyOf(s.name) === keyOf(n))) {
      onNotify?.(`Status "${n}" already exists.`);
      return;
    }
    setStatuses((prev) => [...prev, { name: n, status_type: type }]);
    setName("");
    setType("open");
  }

  function saveEdit(idx) {
    const n = editForm.name.trim().slice(0, 40);
    if (!n) return;
    if (statuses.some((s, i) => i !== idx && keyOf(s.name) === keyOf(n))) {
      onNotify?.(`Status "${n}" already exists.`);
      return;
    }
    const old = statuses[idx]?.name;
    setStatuses((prev) => prev.map((s, i) => (i === idx ? { ...s, name: n, status_type: editForm.status_type } : s)));
    if (old && old !== n) relink(old, n);
    setEditIdx(null);
  }

  function remove(idx) {
    const s = statuses[idx];
    if (typeof window !== "undefined" && !window.confirm(`Delete status "${s?.name}"? Dispositions linked to it will lose that link.`)) return;
    setStatuses((prev) => prev.filter((_, i) => i !== idx));
    relink(s.name, "");
  }

  function move(idx, dir) {
    const to = idx + dir;
    if (to < 0 || to >= statuses.length) return;
    setStatuses((prev) => {
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
  }

  return (
    <div style={cardStyle}>
      <h4 style={{ marginTop: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>Lead Status ({statuses.length})</h4>
      <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "#475569" }}>
        Statuses a lead moves through. A disposition can be linked to one so the lead status updates automatically after a call.
        Type decides queue behaviour: Open stays workable, Follow-up waits for a callback, Closed gets no more calls.
      </p>
      <form onSubmit={handleAdd} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <input
          placeholder="Status name (e.g. negotiation)"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          required
          style={{ ...inputStyle, minWidth: 220 }}
        />
        <select value={type} onChange={(e) => setType(e.target.value)} style={inputStyle}>
          {STATUS_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <button type="submit" style={primaryBtn}>
          + Add Status
        </button>
      </form>
      <table border="1" cellPadding="8" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#f8fafc", textAlign: "left" }}>
            <th>Status</th>
            <th>Type</th>
            <th>Modify</th>
          </tr>
        </thead>
        <tbody>
          {statuses.map((s, idx) => {
            const isEditing = editIdx === idx;
            return (
              <tr key={`${s.name}-${idx}`}>
                <td>
                  {isEditing ? (
                    <input
                      value={editForm.name}
                      maxLength={40}
                      onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                      style={{ ...inputStyle, padding: "5px 8px" }}
                    />
                  ) : (
                    <strong>{s.name}</strong>
                  )}
                </td>
                <td>
                  {isEditing ? (
                    <select
                      value={editForm.status_type}
                      onChange={(e) => setEditForm((f) => ({ ...f, status_type: e.target.value }))}
                      style={{ ...inputStyle, padding: "5px 8px" }}
                    >
                      {STATUS_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    typeLabel(s.status_type)
                  )}
                </td>
                <td>
                  {isEditing ? (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" onClick={() => saveEdit(idx)} style={smallBtn}>
                        Save
                      </button>
                      <button type="button" onClick={() => setEditIdx(null)} style={smallBtn}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditIdx(idx);
                          setEditForm({ name: s.name, status_type: s.status_type || "open" });
                        }}
                        style={smallBtn}
                      >
                        Edit
                      </button>
                      <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} style={smallBtn}>
                        ↑
                      </button>
                      <button type="button" onClick={() => move(idx, 1)} disabled={idx === statuses.length - 1} style={smallBtn}>
                        ↓
                      </button>
                      <button type="button" onClick={() => remove(idx)} style={dangerBtn}>
                        Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
          {statuses.length === 0 && (
            <tr>
              <td colSpan={3} style={{ color: "#64748b" }}>
                No statuses yet. New campaigns will use the built-in list (new, contacted, follow_up, converted, closed).
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
