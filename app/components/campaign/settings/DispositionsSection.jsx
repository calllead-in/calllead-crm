"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { getSecondaryConfig, cleanCallResult } from "@/lib/dispositionConfig";
import {
  buildAuthHeaders,
  normalizeSecondaryList,
  tenantPayloadExtra,
} from "./settingsHelpers";
import { confirmDialog } from "@/lib/confirmDialog";

function splitNames(text) {
  const seen = new Set();
  const out = [];
  for (const raw of String(text || "").split(",")) {
    const n = raw.trim();
    if (n && !seen.has(n.toLowerCase())) {
      seen.add(n.toLowerCase());
      out.push(n);
    }
  }
  return out;
}

const keyOf = (n) => String(n || "").trim().toLowerCase();

// Connected / Not Connected picker. "" = decided automatically from the name.
const resultSelect = (value, onChange, emptyLabel = "Call result: auto", disabled = false) => (
  <select
    className="cp-select"
    aria-label="Call result"
    value={value || ""}
    onChange={(e) => onChange(e.target.value)}
    disabled={disabled}
  >
    <option value="">{emptyLabel}</option>
    <option value="connected">Call result: Connected</option>
    <option value="not_connected">Call result: Not Connected</option>
  </select>
);

function ResultBadge({ value }) {
  const v = cleanCallResult(value);
  if (!v) return null;
  const ok = v === "connected";
  return (
    <span className={`ss-badge ${ok ? "ss-badge--ok" : "ss-badge--bad"}`}>
      {ok ? "Connected" : "Not Connected"}
    </span>
  );
}

// Build the saved config. Every secondary gets an explicit follow-up value.
function buildSecondaryConfig(names, cfg, primaryFollowUp) {
  return names.map((name) => {
    const c = cfg[keyOf(name)] || {};
    return {
      name,
      requires_followup:
        typeof c.requires_followup === "boolean" ? c.requires_followup : primaryFollowUp,
      linked_status: c.linked_status || "",
      call_result: cleanCallResult(c.call_result),
    };
  });
}

// One row per secondary: its own follow-up switch and its own linked status.
function SecondaryRows({ names, cfg, setCfg, primaryFollowUp, statusNames, disabled }) {
  if (names.length === 0) return null;
  const patch = (name, change) =>
    setCfg((prev) => ({
      ...prev,
      [keyOf(name)]: { ...(prev[keyOf(name)] || {}), ...change },
    }));
  return (
    <div className="ss-sec ss-span">
      <div className="ss-title">
        Per secondary disposition: follow-up, linked status and call result
      </div>
      {names.map((name) => {
        const c = cfg[keyOf(name)] || {};
        const followUp =
          typeof c.requires_followup === "boolean" ? c.requires_followup : primaryFollowUp;
        return (
          <div key={name} className="ss-sec-row">
            <span className="ss-sec-name">{name}</span>
            <label className="ss-check">
              <input
                type="checkbox"
                checked={followUp}
                disabled={disabled}
                onChange={(e) => patch(name, { requires_followup: e.target.checked })}
              />
              Follow-Up
            </label>
            <select
              className="cp-select"
              aria-label={`Linked status for ${name}`}
              value={c.linked_status || ""}
              disabled={disabled}
              onChange={(e) => patch(name, { linked_status: e.target.value })}
            >
              <option value="">Status: same as primary</option>
              {statusNames.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
            {resultSelect(
              c.call_result,
              (v) => patch(name, { call_result: v }),
              "Result: same as primary",
              disabled
            )}
          </div>
        );
      })}
    </div>
  );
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

export default function DispositionsSection({
  session,
  profile,
  selectedTenantScope,
  campaign,
  effectiveCanManage,
  dispositions = [],
  statuses = [],
  onDispositionsChange,
  onReloadAll,
  onNotify,
}) {
  const [primaryDispName, setPrimaryDispName] = useState("");
  const [secondaryDispInput, setSecondaryDispInput] = useState("");
  const [requiresFollowup, setRequiresFollowup] = useState(false);
  const [linkedStatus, setLinkedStatus] = useState("");
  const [callResult, setCallResult] = useState("");
  const [secCfg, setSecCfg] = useState({});
  const [editingDispId, setEditingDispId] = useState(null);
  const [editingDispForm, setEditingDispForm] = useState({
    name: "",
    secondaryText: "",
    requires_followup: false,
    linked_status: "",
    call_result: "",
  });
  const [editSecCfg, setEditSecCfg] = useState({});
  const [saving, setSaving] = useState(false); // UI only: disables buttons during save/delete
  const [moving, setMoving] = useState(false);

  const statusNames = useMemo(() => {
    const names = (statuses || []).map((s) => s?.name).filter(Boolean);
    return Array.from(new Set(names));
  }, [statuses]);

  useEffect(() => {
    setEditingDispId(null);
    setPrimaryDispName("");
    setSecondaryDispInput("");
    setRequiresFollowup(false);
    setLinkedStatus("");
    setCallResult("");
    setSecCfg({});
  }, [campaign?.id]);

  const addNames = useMemo(() => splitNames(secondaryDispInput), [secondaryDispInput]);
  const editNames = useMemo(
    () => splitNames(editingDispForm.secondaryText),
    [editingDispForm.secondaryText]
  );
  const locked = saving || moving;

  // Warn when the database has no columns for the new fields yet.
  function warnIfNotPersisted(sent, row) {
    const wantsLink =
      sent.linked_status || (sent.secondary_config || []).some((s) => s.linked_status);
    const hasColumns =
      row && ("linked_status" in row || "secondary_config" in row) &&
      (!sent.call_result || "call_result" in row);
    if ((wantsLink || (sent.secondary_config || []).length > 0) && row && !hasColumns) {
      onNotify?.(
        "Saved, but status links and per-secondary follow-up were not stored. Run migrations/001_campaign_statuses_and_disposition_links.sql and migrations/002_disposition_call_result.sql in Supabase."
      );
    }
  }

  async function handleAddDisposition(e) {
    e.preventDefault();
    if (!effectiveCanManage || !primaryDispName.trim() || !campaign?.id || locked) return;
    setSaving(true);
    try {
      const cleanPrimary = primaryDispName.trim();
      const secondaryList = addNames;
      const secondaryConfig = buildSecondaryConfig(secondaryList, secCfg, requiresFollowup);
      // With secondaries, follow-up is decided per secondary.
      const primaryFlag =
        secondaryList.length > 0
          ? secondaryConfig.some((s) => s.requires_followup)
          : requiresFollowup;

      const sent = {
        name: cleanPrimary,
        secondary_options: secondaryList,
        sub_dispositions: secondaryList,
        requires_followup: primaryFlag,
        linked_status: linkedStatus,
        call_result: callResult,
        secondary_config: secondaryConfig,
      };

      let savedDisp = {
        id: `disp-${Date.now()}`,
        ...sent,
        campaign_id: campaign.id,
        project_id: campaign.id,
      };

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/call-config", {
          method: "POST",
          headers: buildAuthHeaders(session),
          body: JSON.stringify({
            kind: "disposition",
            ...sent,
            campaign_id: campaign.id,
            project_id: campaign.id,
            ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to save disposition.");
          return;
        }
        const row = res.data?.item || res.data?.data || res.data?.disposition || null;
        if (row?.id) {
          const list = normalizeSecondaryList(row);
          savedDisp = { ...savedDisp, ...row, secondary_options: list, sub_dispositions: list };
          warnIfNotPersisted(sent, row);
        }
      }

      onDispositionsChange?.([...(dispositions || []), savedDisp]);
      setPrimaryDispName("");
      setSecondaryDispInput("");
      setRequiresFollowup(false);
      setLinkedStatus("");
      setCallResult("");
      setSecCfg({});
      onNotify?.(`Added primary disposition "${cleanPrimary}".`);
      await onReloadAll?.();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDispositionEdit(e, disp) {
    e.preventDefault();
    if (!effectiveCanManage || !disp?.id || !editingDispForm.name.trim() || !campaign?.id || locked) return;
    setSaving(true);
    try {
      const updatedName = editingDispForm.name.trim();
      const updatedSecondary = editNames;
      const secondaryConfig = buildSecondaryConfig(
        updatedSecondary,
        editSecCfg,
        editingDispForm.requires_followup
      );
      const primaryFlag =
        updatedSecondary.length > 0
          ? secondaryConfig.some((s) => s.requires_followup)
          : editingDispForm.requires_followup;

      const sent = {
        name: updatedName,
        secondary_options: updatedSecondary,
        sub_dispositions: updatedSecondary,
        requires_followup: primaryFlag,
        linked_status: editingDispForm.linked_status,
        call_result: editingDispForm.call_result || "",
        secondary_config: secondaryConfig,
      };

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/call-config", {
          method: "PATCH",
          headers: buildAuthHeaders(session),
          body: JSON.stringify({
            kind: "disposition",
            id: disp.id,
            ...sent,
            campaign_id: campaign.id,
            project_id: campaign.id,
            ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to update disposition.");
          return;
        }
        warnIfNotPersisted(sent, res.data?.item || res.data?.data || null);
      }

      onDispositionsChange?.(
        (dispositions || []).map((item) => (item.id === disp.id ? { ...item, ...sent } : item))
      );
      setEditingDispId(null);
      onNotify?.("Disposition updated.");
      await onReloadAll?.();
    } finally {
      setSaving(false);
    }
  }

  const orderedDisps = useMemo(
    () =>
      [...(dispositions || [])].sort(
        (a, b) =>
          (Number.isFinite(Number(a?.sort_order)) ? Number(a.sort_order) : 1e9) -
          (Number.isFinite(Number(b?.sort_order)) ? Number(b.sort_order) : 1e9)
      ),
    [dispositions]
  );

  // Move a disposition up / down. Order is saved so every screen uses it.
  async function handleMove(idx, dir) {
    const j = idx + dir;
    if (locked || !campaign?.id || j < 0 || j >= orderedDisps.length) return;
    const list = [...orderedDisps];
    [list[idx], list[j]] = [list[j], list[idx]];
    const next = list.map((d, i) => ({ ...d, sort_order: i + 1 }));
    onDispositionsChange?.(next);
    setMoving(true);
    for (const [i, d] of list.entries()) {
      if (Number(d.sort_order) === i + 1 || !session?.access_token) continue;
      await safeJsonFetch("/api/call-config", {
        method: "PATCH",
        headers: buildAuthHeaders(session),
        body: JSON.stringify({
          kind: "disposition",
          id: d.id,
          sort_order: i + 1,
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });
    }
    setMoving(false);
    await onReloadAll?.();
  }

  async function handleDeleteDisposition(disp) {
    if (!effectiveCanManage || !disp?.id || !campaign?.id || locked) return;
    const confirmed =
      await confirmDialog(`Delete disposition "${disp.name}"?`);
    if (!confirmed) return;

    setSaving(true);
    try {
      if (session?.access_token) {
        const params = new URLSearchParams({
          kind: "disposition",
          id: disp.id,
          campaign_id: campaign.id,
          project_id: campaign.id,
        });
        if (profile?.role === "super_admin" && selectedTenantScope) {
          params.set("tenant_id", selectedTenantScope);
        }
        const res = await safeJsonFetch(`/api/call-config?${params.toString()}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to delete disposition.");
          return;
        }
      }

      onDispositionsChange?.((dispositions || []).filter((item) => item.id !== disp.id));
      if (editingDispId === disp.id) setEditingDispId(null);
      onNotify?.(`Deleted disposition "${disp.name}".`);
      await onReloadAll?.();
    } finally {
      setSaving(false);
    }
  }

  const statusSelect = (value, onChange) => (
    <select
      className="cp-select"
      aria-label="Linked status"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={locked}
    >
      <option value="">Linked status: none</option>
      {statusNames.map((s) => (
        <option key={s} value={s}>
          Linked status: {s}
        </option>
      ))}
      {value && !statusNames.includes(value) && <option value={value}>Linked status: {value}</option>}
    </select>
  );

  const colCount = effectiveCanManage ? 5 : 4;

  return (
    <section className="ss-panel" aria-busy={locked}>
      <h4 className="ss-h">Disposition (Primary &amp; Secondary — {dispositions.length})</h4>
      <p className="ss-sub">
        Primary dispositions are what agents pick after a call. Add comma-separated
        secondary options to refine each one.
      </p>

      {effectiveCanManage && (
        <form className="ss-form ss-form--4" onSubmit={handleAddDisposition}>
          <input
            className="cp-input"
            placeholder="Primary disposition (e.g. Interested)"
            aria-label="Primary disposition"
            value={primaryDispName}
            onChange={(e) => setPrimaryDispName(e.target.value)}
            required
            disabled={locked}
          />
          <input
            className="cp-input"
            placeholder="Secondary dispositions (comma separated)"
            aria-label="Secondary dispositions"
            value={secondaryDispInput}
            onChange={(e) => setSecondaryDispInput(e.target.value)}
            disabled={locked}
          />
          {statusSelect(linkedStatus, setLinkedStatus)}
          {resultSelect(callResult, setCallResult, "Call result: auto", locked)}
          {addNames.length === 0 ? (
            <label className="ss-check">
              <input
                type="checkbox"
                checked={requiresFollowup}
                disabled={locked}
                onChange={(e) => setRequiresFollowup(e.target.checked)}
              />
              Follow-Up
            </label>
          ) : (
            <span className="ss-hint">Follow-up is set per secondary below</span>
          )}
          <button
            type="submit"
            className="cp-btn cp-btn--primary"
            disabled={locked || !primaryDispName.trim()}
          >
            {saving ? "Saving…" : "+ Add Disposition"}
          </button>
          <SecondaryRows
            names={addNames}
            cfg={secCfg}
            setCfg={setSecCfg}
            primaryFollowUp={requiresFollowup}
            statusNames={statusNames}
            disabled={locked}
          />
        </form>
      )}

      <div className="ss-tablewrap">
        <table className="ss-table">
          <thead>
            <tr>
              <th>Primary Disposition</th>
              <th>Secondary Dispositions</th>
              <th>Linked Status / Call Result</th>
              <th>Follow-Up</th>
              {effectiveCanManage && <th>Modify</th>}
            </tr>
          </thead>
          <tbody>
            {orderedDisps.map((d, dIdx) => {
              const isEditing = editingDispId === d.id;
              const secCfgList = getSecondaryConfig(d);
              const hasSecondary = secCfgList.length > 0;
              return (
                <Fragment key={d.id}>
                  <tr>
                    <td data-label="Primary">
                      {isEditing ? (
                        <input
                          className="cp-input"
                          aria-label="Primary disposition name"
                          value={editingDispForm.name}
                          disabled={locked}
                          onChange={(e) => setEditingDispForm((f) => ({ ...f, name: e.target.value }))}
                        />
                      ) : (
                        <strong>{d.name}</strong>
                      )}
                    </td>
                    <td data-label="Secondary">
                      {isEditing ? (
                        <input
                          className="cp-input"
                          placeholder="Sub1, Sub2"
                          aria-label="Secondary dispositions"
                          value={editingDispForm.secondaryText}
                          disabled={locked}
                          onChange={(e) =>
                            setEditingDispForm((f) => ({ ...f, secondaryText: e.target.value }))
                          }
                        />
                      ) : hasSecondary ? (
                        <div className="ss-cell-stack">
                          {secCfgList.map((s) => {
                            const fu = s.requires_followup === null ? Boolean(d.requires_followup) : s.requires_followup;
                            return (
                              <div key={s.name}>
                                {s.name}{" "}
                                <span className={`ss-fu${fu ? " ss-fu--on" : ""}`}>
                                  {fu ? "· Follow-Up" : "· No follow-up"}
                                </span>{" "}
                                <ResultBadge value={s.call_result} />
                                {s.linked_status && (
                                  <span className="ss-arrow"> → {s.linked_status}</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label="Status / Result">
                      {isEditing ? (
                        <div className="ss-cell-stack">
                          {statusSelect(editingDispForm.linked_status, (v) =>
                            setEditingDispForm((f) => ({ ...f, linked_status: v }))
                          )}
                          {resultSelect(
                            editingDispForm.call_result,
                            (v) => setEditingDispForm((f) => ({ ...f, call_result: v })),
                            "Call result: auto",
                            locked
                          )}
                        </div>
                      ) : (
                        <div className="ss-cell-stack">
                          <span>{d.linked_status || "—"}</span>
                          <span>
                            <ResultBadge value={d.call_result} />
                          </span>
                        </div>
                      )}
                    </td>
                    <td data-label="Follow-Up">
                      {isEditing ? (
                        editNames.length === 0 ? (
                          <label className="ss-check">
                            <input
                              type="checkbox"
                              checked={editingDispForm.requires_followup}
                              disabled={locked}
                              onChange={(e) =>
                                setEditingDispForm((f) => ({ ...f, requires_followup: e.target.checked }))
                              }
                            />
                            Follow-Up
                          </label>
                        ) : (
                          <span className="ss-hint">Per secondary</span>
                        )
                      ) : hasSecondary ? (
                        "Per secondary"
                      ) : d.requires_followup ? (
                        "Required"
                      ) : (
                        "Standard"
                      )}
                    </td>
                    {effectiveCanManage && (
                      <td data-label="Modify">
                        {isEditing ? (
                          <div className="ss-actions">
                            <button
                              type="button"
                              className="cp-btn cp-btn--primary ss-btn-sm"
                              disabled={locked || !editingDispForm.name.trim()}
                              onClick={(e) => handleSaveDispositionEdit(e, d)}
                            >
                              {saving ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              className="cp-btn ss-btn-sm"
                              disabled={locked}
                              onClick={() => setEditingDispId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="ss-actions">
                            <button
                              type="button"
                              className="cp-btn ss-btn-sm"
                              disabled={locked}
                              onClick={() => {
                                setEditingDispId(d.id);
                                setEditingDispForm({
                                  name: d.name || "",
                                  secondaryText: normalizeSecondaryList(d).join(", "),
                                  requires_followup: Boolean(d.requires_followup),
                                  linked_status: d.linked_status || "",
                                  call_result: cleanCallResult(d.call_result),
                                });
                                setEditSecCfg(cfgFromDisposition(d));
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="cp-btn ss-btn-sm"
                              title="Move up"
                              aria-label={`Move ${d.name} up`}
                              disabled={locked || dIdx === 0}
                              onClick={() => handleMove(dIdx, -1)}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="cp-btn ss-btn-sm"
                              title="Move down"
                              aria-label={`Move ${d.name} down`}
                              disabled={locked || dIdx === orderedDisps.length - 1}
                              onClick={() => handleMove(dIdx, 1)}
                            >
                              ▼
                            </button>
                            <button
                              type="button"
                              className="cp-btn cp-btn--danger ss-btn-sm"
                              disabled={locked}
                              onClick={() => handleDeleteDisposition(d)}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                  {isEditing && editNames.length > 0 && (
                    <tr className="ss-tr-plain">
                      <td colSpan={colCount}>
                        <SecondaryRows
                          names={editNames}
                          cfg={editSecCfg}
                          setCfg={setEditSecCfg}
                          primaryFollowUp={editingDispForm.requires_followup}
                          statusNames={statusNames}
                          disabled={locked}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {(dispositions || []).length === 0 && (
              <tr className="ss-tr-plain">
                <td colSpan={colCount} className="ss-empty-row">
                  No dispositions added yet.
                  {effectiveCanManage ? " Add a primary disposition above to get started." : ""}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
