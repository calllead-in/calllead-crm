"use client";

import { useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  buildAuthHeaders,
  normalizeOptionsList,
  tenantPayloadExtra,
  toKey,
} from "./settingsHelpers";
import { confirmDialog } from "@/lib/confirmDialog";

export default function CampaignFieldsSection({
  session,
  profile,
  selectedTenantScope,
  campaign,
  effectiveCanManage,
  callFields = [],
  onFieldsChange,
  onReloadAll,
  onNotify,
}) {
  const [fieldForm, setFieldForm] = useState({
    label: "",
    field_key: "",
    field_type: "text",
    optionsText: "",
    is_editable: true,
    is_displayed: true,
  });
  const [fieldDraftFlags, setFieldDraftFlags] = useState({});
  const [editingFieldId, setEditingFieldId] = useState(null);
  const [editingFieldForm, setEditingFieldForm] = useState({
    label: "",
    field_key: "",
    field_type: "text",
    optionsText: "",
    is_editable: true,
    is_displayed: true,
  });

  const [busy, setBusy] = useState(false); // UI only: disables buttons while a request runs

  // Runs a handler once at a time; keeps default form submit from reloading the page.
  const run =
    (fn) =>
    async (...args) => {
      args[0]?.preventDefault?.();
      if (busy) return;
      setBusy(true);
      try {
        return await fn(...args);
      } finally {
        setBusy(false);
      }
    };

  useEffect(() => {
    setEditingFieldId(null);
    setFieldForm({
      label: "",
      field_key: "",
      field_type: "text",
      optionsText: "",
      is_editable: true,
      is_displayed: true,
    });
  }, [campaign?.id]);

  useEffect(() => {
    const nextFlags = {};
    for (const cf of callFields || []) {
      nextFlags[cf.id] = {
        is_editable: cf.is_editable !== false,
        is_displayed: cf.is_displayed !== false,
      };
    }
    setFieldDraftFlags(nextFlags);
  }, [callFields]);

  const hasToFieldInCampaign = useMemo(() => {
    return (callFields || []).some(
      (cf) =>
        String(cf?.field_key || "").trim().toLowerCase() === "to" ||
        String(cf?.label || "").trim().toLowerCase() === "to"
    );
  }, [callFields]);

  // Same label or key (ignoring case / spaces / punctuation) = duplicate.
  function findDuplicateField(label, key, excludeId = "") {
    const norm = (v) => toKey(String(v || "")).toLowerCase();
    const wanted = [norm(label), norm(key)].filter(Boolean);
    return (callFields || []).find((cf) => {
      if (!cf || (excludeId && String(cf.id) === String(excludeId))) return false;
      const names = [norm(cf.label), norm(cf.field_key), norm(cf.key)];
      return names.some((n) => n && wanted.includes(n));
    });
  }

  async function createCampaignFieldRecord({
    label,
    fieldKey,
    fieldType = "text",
    options = [],
    isEditable = true,
    isDisplayed = true,
  }) {
    const cleanLabel = String(label || "").trim();
    if (!cleanLabel || !campaign?.id) return;
    const cleanKey = toKey(fieldKey || cleanLabel) || `field_${Date.now()}`;
    const parsedOptions = normalizeOptionsList(options);

    if (findDuplicateField(cleanLabel, cleanKey)) {
      onNotify?.(`Field name "${cleanLabel}" already exists in this campaign.`);
      return false;
    }

    let createdField = {
      id: `fld-${Date.now()}`,
      label: cleanLabel,
      field_key: cleanKey,
      field_type: fieldType,
      options: ["select", "radio"].includes(fieldType) ? parsedOptions : [],
      is_editable: Boolean(isEditable),
      is_displayed: Boolean(isDisplayed),
      campaign_id: campaign.id,
      project_id: campaign.id,
    };

    if (session?.access_token) {
      const res = await safeJsonFetch("/api/call-config", {
        method: "POST",
        headers: buildAuthHeaders(session),
        body: JSON.stringify({
          kind: "field",
          label: cleanLabel,
          field_key: cleanKey,
          field_type: fieldType,
          options: createdField.options,
          is_editable: createdField.is_editable,
          is_displayed: createdField.is_displayed,
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to add campaign field.");
        return;
      }
      if (res.data?.call_field || res.data?.field) {
        createdField = {
          ...(res.data.call_field || res.data.field),
          options: normalizeOptionsList(
            (res.data.call_field || res.data.field)?.options || createdField.options
          ),
        };
      }
    }

    onFieldsChange?.([...(callFields || []), createdField]);
    onNotify?.(`Added campaign field "${cleanLabel}".`);
    await onReloadAll?.();
    return true;
  }

  async function handleAddCampaignField(e) {
    e.preventDefault();
    if (!effectiveCanManage || !fieldForm.label.trim()) return;
    const created = await createCampaignFieldRecord({
      label: fieldForm.label.trim(),
      fieldKey: fieldForm.field_key || fieldForm.label.trim(),
      fieldType: fieldForm.field_type,
      options: fieldForm.optionsText,
      isEditable: fieldForm.is_editable,
      isDisplayed: fieldForm.is_displayed,
    });
    if (created === false) return;
    setFieldForm({
      label: "",
      field_key: "",
      field_type: "text",
      optionsText: "",
      is_editable: true,
      is_displayed: true,
    });
  }

  async function handleQuickAddToField() {
    if (!effectiveCanManage) return;
    if (hasToFieldInCampaign) {
      onNotify?.('"To" field already exists in this campaign.');
      return;
    }
    await createCampaignFieldRecord({
      label: "To",
      fieldKey: "to",
      fieldType: "text",
      options: [],
      isEditable: true,
      isDisplayed: true,
    });
  }

  function startEditCampaignField(cf) {
    setEditingFieldId(cf.id);
    setEditingFieldForm({
      label: cf.label || "",
      field_key: cf.field_key || toKey(cf.label || ""),
      field_type: cf.field_type || "text",
      optionsText: normalizeOptionsList(cf.options).join(", "),
      is_editable: cf.is_editable !== false,
      is_displayed: cf.is_displayed !== false,
    });
  }

  async function handleSaveCampaignFieldEdit(e, cf) {
    e.preventDefault();
    if (!effectiveCanManage || !cf?.id || !editingFieldForm.label.trim() || !campaign?.id) return;
    const cleanLabel = editingFieldForm.label.trim();
    const cleanKey = toKey(editingFieldForm.field_key || cleanLabel) || cf.field_key;
    const parsedOptions = ["select", "radio"].includes(editingFieldForm.field_type)
      ? normalizeOptionsList(editingFieldForm.optionsText)
      : [];

    if (findDuplicateField(cleanLabel, cleanKey, cf.id)) {
      onNotify?.(`Field name "${cleanLabel}" already exists in this campaign.`);
      return;
    }

    const patchPayload = {
      kind: "field",
      id: cf.id,
      label: cleanLabel,
      field_key: cleanKey,
      field_type: editingFieldForm.field_type,
      options: parsedOptions,
      is_editable: Boolean(editingFieldForm.is_editable),
      is_displayed: Boolean(editingFieldForm.is_displayed),
      campaign_id: campaign.id,
      project_id: campaign.id,
      ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
    };

    if (session?.access_token) {
      const res = await safeJsonFetch("/api/call-config", {
        method: "PATCH",
        headers: buildAuthHeaders(session),
        body: JSON.stringify(patchPayload),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to update campaign field.");
        return;
      }
    }

    onFieldsChange?.(
      (callFields || []).map((item) =>
        item.id === cf.id
          ? {
              ...item,
              label: cleanLabel,
              field_key: cleanKey,
              field_type: editingFieldForm.field_type,
              options: parsedOptions,
              is_editable: Boolean(editingFieldForm.is_editable),
              is_displayed: Boolean(editingFieldForm.is_displayed),
            }
          : item
      )
    );
    setEditingFieldId(null);
    onNotify?.(`Updated campaign field "${cleanLabel}".`);
    await onReloadAll?.();
  }

  async function handleApplyFieldFlags() {
    if (!effectiveCanManage || !campaign?.id) return;
    const updatedFields = (callFields || []).map((cf) => {
      const draft = fieldDraftFlags[cf.id] || {
        is_editable: cf.is_editable !== false,
        is_displayed: cf.is_displayed !== false,
      };
      return {
        ...cf,
        is_editable: Boolean(draft.is_editable),
        is_displayed: Boolean(draft.is_displayed),
      };
    });

    onFieldsChange?.(updatedFields);

    if (session?.access_token) {
      for (const uf of updatedFields) {
        const res = await safeJsonFetch("/api/call-config", {
          method: "PATCH",
          headers: buildAuthHeaders(session),
          body: JSON.stringify({
            kind: "field",
            id: uf.id,
            is_editable: uf.is_editable,
            is_displayed: uf.is_displayed,
            campaign_id: campaign.id,
            project_id: campaign.id,
            ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || `Failed to save flags for "${uf.label}".`);
          return;
        }
      }
    }

    onNotify?.("Applied Editable & Display field settings.");
  }

  async function handleDeleteCampaignField(field) {
    if (!effectiveCanManage || !field?.id || !campaign?.id) return;
    const confirmed =
      await confirmDialog(`Delete campaign field "${field.label}"?`);
    if (!confirmed) return;

    if (session?.access_token) {
      const params = new URLSearchParams({
        kind: "field",
        id: field.id,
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
        onNotify?.(res.data?.error || "Failed to delete field.");
        return;
      }
    }

    onFieldsChange?.((callFields || []).filter((f) => f.id !== field.id));
    if (editingFieldId === field.id) setEditingFieldId(null);
    onNotify?.(`Deleted field "${field.label}".`);
    await onReloadAll?.();
  }

  return (
    <section className="ss-panel ss-stack" aria-busy={busy}>
      <div className="ss-head">
        <div>
          <h4 className="ss-h">Campaign Field — Custom Call Capture ({callFields.length})</h4>
          <div className="ss-hint">
            Custom fields displayed while talking on a call to capture customer details.
          </div>
        </div>
        <div className="ss-actions">
          {effectiveCanManage && !hasToFieldInCampaign && (
            <button
              type="button"
              className="cp-btn"
              disabled={busy}
              onClick={run(handleQuickAddToField)}
            >
              + Add &ldquo;To&rdquo; Field
            </button>
          )}
          {effectiveCanManage && (callFields || []).length > 0 && (
            <button
              type="button"
              className="cp-btn cp-btn--primary"
              disabled={busy}
              onClick={run(handleApplyFieldFlags)}
            >
              {busy ? "Working…" : "Apply Field Settings"}
            </button>
          )}
        </div>
      </div>

      {effectiveCanManage && (
        <form className="ss-form" onSubmit={run(handleAddCampaignField)}>
          <input
            className="cp-input"
            placeholder="Field label (e.g. To, City, Budget)"
            aria-label="Field label"
            value={fieldForm.label}
            onChange={(e) => setFieldForm((f) => ({ ...f, label: e.target.value }))}
            required
            disabled={busy}
          />
          <select
            className="cp-select"
            aria-label="Field type"
            value={fieldForm.field_type}
            onChange={(e) => setFieldForm((f) => ({ ...f, field_type: e.target.value }))}
            disabled={busy}
          >
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="select">Dropdown</option>
            <option value="radio">Radio</option>
            <option value="date">Date</option>
          </select>
          {["select", "radio"].includes(fieldForm.field_type) && (
            <input
              className="cp-input"
              placeholder="Options (comma separated)"
              aria-label="Options"
              value={fieldForm.optionsText}
              onChange={(e) => setFieldForm((f) => ({ ...f, optionsText: e.target.value }))}
              disabled={busy}
            />
          )}
          <div className="ss-actions">
            <label className="ss-check">
              <input
                type="checkbox"
                checked={fieldForm.is_editable}
                disabled={busy}
                onChange={(e) => setFieldForm((f) => ({ ...f, is_editable: e.target.checked }))}
              />
              Editable
            </label>
            <label className="ss-check">
              <input
                type="checkbox"
                checked={fieldForm.is_displayed}
                disabled={busy}
                onChange={(e) => setFieldForm((f) => ({ ...f, is_displayed: e.target.checked }))}
              />
              Display
            </label>
          </div>
          <button
            type="submit"
            className="cp-btn cp-btn--primary"
            disabled={busy || !fieldForm.label.trim()}
          >
            {busy ? "Working…" : "+ Add Field"}
          </button>
        </form>
      )}

      <div className="ss-tablewrap">
        <table className="ss-table">
          <thead>
            <tr>
              <th>Field Label</th>
              <th>Type</th>
              <th>Editable</th>
              <th>Display</th>
              {effectiveCanManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {(callFields || []).map((cf) => {
              const isEditingThis = editingFieldId === cf.id;
              const draft = fieldDraftFlags[cf.id] || {
                is_editable: cf.is_editable !== false,
                is_displayed: cf.is_displayed !== false,
              };
              const editableVal = isEditingThis ? editingFieldForm.is_editable : draft.is_editable;
              const displayVal = isEditingThis ? editingFieldForm.is_displayed : draft.is_displayed;
              return (
                <tr key={cf.id}>
                  <td data-label="Field">
                    {isEditingThis ? (
                      <input
                        className="cp-input"
                        aria-label="Field label"
                        value={editingFieldForm.label}
                        disabled={busy}
                        onChange={(e) =>
                          setEditingFieldForm((f) => ({ ...f, label: e.target.value }))
                        }
                      />
                    ) : (
                      <>
                        <strong>{cf.label}</strong>{" "}
                        {cf.field_key && <span className="ss-hint">({cf.field_key})</span>}
                      </>
                    )}
                  </td>
                  <td data-label="Type">
                    {isEditingThis ? (
                      <div className="ss-cell-stack">
                        <select
                          className="cp-select"
                          aria-label="Field type"
                          value={editingFieldForm.field_type}
                          disabled={busy}
                          onChange={(e) =>
                            setEditingFieldForm((f) => ({ ...f, field_type: e.target.value }))
                          }
                        >
                          <option value="text">Text</option>
                          <option value="number">Number</option>
                          <option value="select">Dropdown</option>
                          <option value="radio">Radio</option>
                          <option value="date">Date</option>
                        </select>
                        {["select", "radio"].includes(editingFieldForm.field_type) && (
                          <input
                            className="cp-input"
                            placeholder="Options (comma separated)"
                            aria-label="Options"
                            value={editingFieldForm.optionsText}
                            disabled={busy}
                            onChange={(e) =>
                              setEditingFieldForm((f) => ({ ...f, optionsText: e.target.value }))
                            }
                          />
                        )}
                      </div>
                    ) : (
                      <code>{cf.field_type || "text"}</code>
                    )}
                  </td>
                  <td data-label="Editable">
                    <label className={`ss-check${effectiveCanManage ? "" : " ss-check--off"}`}>
                      <input
                        type="checkbox"
                        disabled={!effectiveCanManage || busy}
                        checked={Boolean(editableVal)}
                        onChange={(e) => {
                          if (isEditingThis) {
                            setEditingFieldForm((f) => ({ ...f, is_editable: e.target.checked }));
                          } else {
                            setFieldDraftFlags((prev) => ({
                              ...prev,
                              [cf.id]: { ...draft, is_editable: e.target.checked },
                            }));
                          }
                        }}
                      />
                      {editableVal ? "Editable" : "Read-Only"}
                    </label>
                  </td>
                  <td data-label="Display">
                    <label className={`ss-check${effectiveCanManage ? "" : " ss-check--off"}`}>
                      <input
                        type="checkbox"
                        disabled={!effectiveCanManage || busy}
                        checked={Boolean(displayVal)}
                        onChange={(e) => {
                          if (isEditingThis) {
                            setEditingFieldForm((f) => ({ ...f, is_displayed: e.target.checked }));
                          } else {
                            setFieldDraftFlags((prev) => ({
                              ...prev,
                              [cf.id]: { ...draft, is_displayed: e.target.checked },
                            }));
                          }
                        }}
                      />
                      {displayVal ? "Display" : "Hidden"}
                    </label>
                  </td>
                  {effectiveCanManage && (
                    <td data-label="Actions">
                      {isEditingThis ? (
                        <div className="ss-actions">
                          <button
                            type="button"
                            className="cp-btn cp-btn--primary ss-btn-sm"
                            disabled={busy || !editingFieldForm.label.trim()}
                            onClick={(e) => run(handleSaveCampaignFieldEdit)(e, cf)}
                          >
                            {busy ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            className="cp-btn ss-btn-sm"
                            disabled={busy}
                            onClick={() => setEditingFieldId(null)}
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
                            onClick={() => startEditCampaignField(cf)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="cp-btn cp-btn--danger ss-btn-sm"
                            disabled={busy}
                            onClick={() => run(handleDeleteCampaignField)(cf)}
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
            {(callFields || []).length === 0 && (
              <tr className="ss-tr-plain">
                <td colSpan={effectiveCanManage ? 5 : 4} className="ss-empty-row">
                  No campaign fields added yet.
                  {effectiveCanManage ? " Add one above to capture details during calls." : ""}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
