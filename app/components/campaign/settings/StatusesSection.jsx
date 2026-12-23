"use client";

import { useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { STATUS_TYPES } from "@/lib/dispositionConfig";
import { buildAuthHeaders } from "./settingsHelpers";
import { confirmDialog } from "@/lib/confirmDialog";

const TYPE_LABEL = {
  open: "Open",
  follow_up: "Follow-up",
  closed: "Closed",
};

export default function StatusesSection({
  session,
  campaign,
  effectiveCanManage,
  statuses = [],
  usingDefaults = false,
  tableMissing = false,
  onReload,
  onNotify,
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState("open");
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", status_type: "open" });
  const [busy, setBusy] = useState(false);

  async function call(method, body, query = "") {
    return safeJsonFetch(`/api/campaign-statuses${query}`, {
      method,
      headers: buildAuthHeaders(session),
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!effectiveCanManage || !name.trim() || !campaign?.id || busy) return;
    setBusy(true);
    const res = await call("POST", {
      name: name.trim(),
      status_type: type,
      project_id: campaign.id,
      campaign_id: campaign.id,
    });
    setBusy(false);
    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to add status.");
      return;
    }
    setName("");
    setType("open");
    onNotify?.(`Added status "${res.data?.status?.name || name.trim()}".`);
    await onReload?.();
  }

  // The built-in list is only a fallback. The first edit/delete turns it into
  // a real, editable list for this campaign.
  async function copyDefaultsIntoCampaign() {
    for (const [idx, s] of statuses.entries()) {
      await call("POST", {
        name: s.name,
        status_type: s.status_type,
        sort_order: idx + 1,
        project_id: campaign.id,
        campaign_id: campaign.id,
      });
    }
    await onReload?.();
  }

  // Move a status up / down; saved as sort_order so every screen uses the same order.
  async function handleMove(idx, dir) {
    const j = idx + dir;
    if (busy || j < 0 || j >= statuses.length) return;
    const list = [...statuses];
    [list[idx], list[j]] = [list[j], list[idx]];
    setBusy(true);
    for (const [i, s] of list.entries()) {
      if (Number(s.sort_order) !== i + 1) {
        await call("PATCH", { id: s.id, sort_order: i + 1 });
      }
    }
    setBusy(false);
    await onReload?.();
  }

  async function handleSave(s) {
    if (!editForm.name.trim() || busy) return;
    setBusy(true);
    const res = await call("PATCH", {
      id: s.id,
      name: editForm.name.trim(),
      status_type: editForm.status_type,
    });
    setBusy(false);
    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to update status.");
      return;
    }
    setEditingId(null);
    onNotify?.("Status updated.");
    await onReload?.();
  }

  async function handleDelete(s) {
    if (busy) return;
    const ok =
      await confirmDialog(
            `Delete status "${s.name}"? Leads already on this status keep the name.`
          );
    if (!ok) return;
    setBusy(true);
    const res = await call("DELETE", null, `?id=${encodeURIComponent(s.id)}`);
    setBusy(false);
    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to delete status.");
      return;
    }
    onNotify?.(`Deleted status "${s.name}".`);
    await onReload?.();
  }

  return (
    <section className="ss-panel" aria-busy={busy}>
      <h4 className="ss-h">Lead Status ({statuses.length})</h4>
      <p className="ss-sub">
        Create the stages a lead moves through (for example New, Follow Up, Closed
        Won, Closed Lost). Then link each disposition to a status under
        Disposition settings. &quot;Closed&quot; statuses leave the pending-call queue.
      </p>

      {tableMissing && (
        <div className="ss-alert ss-alert--err" role="alert">
          The statuses table is not created yet. Run
          migrations/001_campaign_statuses_and_disposition_links.sql in Supabase,
          then reload.
        </div>
      )}

      {effectiveCanManage && (
        <form className="ss-form" onSubmit={handleAdd}>
          <input
            className="cp-input"
            placeholder="Status name (e.g. Closed Won)"
            aria-label="Status name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={busy}
          />
          <select
            className="cp-select"
            aria-label="Status type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            disabled={busy}
          >
            {STATUS_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="cp-btn cp-btn--primary"
            disabled={busy || !name.trim()}
          >
            {busy ? "Working…" : "+ Add Status"}
          </button>
        </form>
      )}

      {usingDefaults && effectiveCanManage && !tableMissing && (
        <div className="ss-alert">
          This campaign uses the built-in statuses below.
          <button
            type="button"
            className="cp-btn ss-btn-sm"
            disabled={busy}
            onClick={copyDefaultsIntoCampaign}
          >
            Customize this list
          </button>
        </div>
      )}

      <div className="ss-tablewrap">
        <table className="ss-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Type</th>
              {effectiveCanManage && <th>Modify</th>}
            </tr>
          </thead>
          <tbody>
            {statuses.length === 0 && (
              <tr className="ss-tr-plain">
                <td colSpan={effectiveCanManage ? 3 : 2} className="ss-empty-row">
                  No statuses yet.
                  {effectiveCanManage ? " Add your first one above." : ""}
                </td>
              </tr>
            )}
            {statuses.map((s, idx) => {
              const isEditing = editingId === s.id;
              const isBuiltIn = usingDefaults || String(s.id).startsWith("default-");
              return (
                <tr key={s.id}>
                  <td data-label="Status">
                    {isEditing ? (
                      <input
                        className="cp-input"
                        aria-label="Status name"
                        value={editForm.name}
                        onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                        disabled={busy}
                      />
                    ) : (
                      <strong>{s.name}</strong>
                    )}
                  </td>
                  <td data-label="Type">
                    {isEditing ? (
                      <select
                        className="cp-select"
                        aria-label="Status type"
                        value={editForm.status_type}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, status_type: e.target.value }))
                        }
                        disabled={busy}
                      >
                        {STATUS_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      TYPE_LABEL[s.status_type] || s.status_type
                    )}
                  </td>
                  {effectiveCanManage && (
                    <td data-label="Modify">
                      {isBuiltIn ? (
                        <span className="ss-hint">Built-in</span>
                      ) : isEditing ? (
                        <div className="ss-actions">
                          <button
                            type="button"
                            className="cp-btn cp-btn--primary ss-btn-sm"
                            disabled={busy || !editForm.name.trim()}
                            onClick={() => handleSave(s)}
                          >
                            {busy ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            className="cp-btn ss-btn-sm"
                            disabled={busy}
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="ss-actions">
                          <button
                            type="button"
                            className="cp-btn ss-btn-sm"
                            disabled={busy}
                            onClick={() => {
                              setEditingId(s.id);
                              setEditForm({ name: s.name || "", status_type: s.status_type || "open" });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="cp-btn ss-btn-sm"
                            title="Move up"
                            aria-label={`Move ${s.name} up`}
                            disabled={busy || idx === 0}
                            onClick={() => handleMove(idx, -1)}
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            className="cp-btn ss-btn-sm"
                            title="Move down"
                            aria-label={`Move ${s.name} down`}
                            disabled={busy || idx === statuses.length - 1}
                            onClick={() => handleMove(idx, 1)}
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            className="cp-btn cp-btn--danger ss-btn-sm"
                            disabled={busy}
                            onClick={() => handleDelete(s)}
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
