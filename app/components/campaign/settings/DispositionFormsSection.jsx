"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  buildAuthHeaders,
  normalizeFormFields,
  normalizeOptionsList,
  tenantPayloadExtra,
  toKey,
} from "./settingsHelpers";
import { confirmDialog } from "@/lib/confirmDialog";

function TypeOptions() {
  return (
    <>
      <option value="text">Text</option>
      <option value="number">Number</option>
      <option value="select">Dropdown</option>
      <option value="radio">Radio</option>
      <option value="date">Date</option>
    </>
  );
}

export default function DispositionFormsSection({
  session,
  profile,
  selectedTenantScope,
  campaign,
  effectiveCanManage,
  dispositions = [],
  forms = [],
  onFormsChange,
  onReloadAll,
  onNotify,
}) {
  const [formName, setFormName] = useState("");
  const [linkedDispositions, setLinkedDispositions] = useState([]);
  const [newFormField, setNewFormField] = useState({
    label: "",
    field_type: "text",
    optionsText: "",
  });
  const [draftFormFields, setDraftFormFields] = useState([]);

  const [editingFormId, setEditingFormId] = useState(null);
  const [editFormName, setEditFormName] = useState("");
  const [editFormLinkedDisps, setEditFormLinkedDisps] = useState([]);
  const [editFormFields, setEditFormFields] = useState([]);
  const [editAddField, setEditAddField] = useState({
    label: "",
    field_type: "text",
    optionsText: "",
  });

  const [busy, setBusy] = useState(false); // UI only: disables buttons while a request runs

  // Runs a handler one at a time; also stops the browser's default form submit.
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

  const [selectedTestDisposition, setSelectedTestDisposition] = useState("");
  const [formValues, setFormValues] = useState({
    customer_name: "",
    phone: "",
    dynamic: {},
  });

  useEffect(() => {
    setFormName("");
    setLinkedDispositions([]);
    setDraftFormFields([]);
    setEditingFormId(null);
    setSelectedTestDisposition("");
    setFormValues({ customer_name: "", phone: "", dynamic: {} });
  }, [campaign?.id]);

  function buildFormFieldFromInput(input, fallbackIndex = 0) {
    const label = String(input?.label || "").trim();
    if (!label) return null;
    const key = toKey(label) || `form_field_${fallbackIndex + 1}`;
    const opts = normalizeOptionsList(input?.optionsText);
    return {
      key,
      label,
      field_type: input?.field_type || "text",
      options: ["select", "radio"].includes(input?.field_type) ? opts : [],
    };
  }

  function handleAddFieldToFormDraft(e) {
    e.preventDefault();
    const built = buildFormFieldFromInput(newFormField, draftFormFields.length);
    if (!built) return;
    setDraftFormFields((prev) => [...prev, built]);
    setNewFormField({ label: "", field_type: "text", optionsText: "" });
  }

  function handleQuickAddToIntoDraftForm() {
    setDraftFormFields((prev) => [
      ...prev,
      { key: "to", label: "To", field_type: "text", options: [] },
    ]);
  }

  function handleRemoveFieldFromDraftForm(idx) {
    setDraftFormFields((prev) => prev.filter((_, i) => i !== idx));
  }

  function toggleLinkedDisposition(dispName) {
    setLinkedDispositions((prev) =>
      prev.includes(dispName) ? prev.filter((d) => d !== dispName) : [...prev, dispName]
    );
  }

  async function handleSaveCreatedForm(e) {
    e.preventDefault();
    if (!effectiveCanManage || !formName.trim() || !campaign?.id) return;

    const extraDraft = buildFormFieldFromInput(newFormField, draftFormFields.length);
    const finalFields = extraDraft ? [...draftFormFields, extraDraft] : [...draftFormFields];

    let createdForm = {
      id: `form-${Date.now()}`,
      name: formName.trim(),
      linked_dispositions: [...linkedDispositions],
      fields: finalFields,
      campaign_id: campaign.id,
      project_id: campaign.id,
    };

    if (session?.access_token) {
      const res = await safeJsonFetch("/api/call-config", {
        method: "POST",
        headers: buildAuthHeaders(session),
        body: JSON.stringify({
          kind: "form",
          name: createdForm.name,
          linked_dispositions: createdForm.linked_dispositions,
          fields: createdForm.fields,
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to save form.");
        return;
      }
      if (res.data?.form) {
        createdForm = res.data.form;
      }
    }

    onFormsChange?.([...(forms || []), createdForm]);
    setFormName("");
    setLinkedDispositions([]);
    setDraftFormFields([]);
    setNewFormField({ label: "", field_type: "text", optionsText: "" });
    onNotify?.(`Saved form "${createdForm.name}" with ${createdForm.fields.length} field(s).`);
    await onReloadAll?.();
  }

  function startEditForm(fm) {
    setEditingFormId(fm.id);
    setEditFormName(fm.name || "");
    setEditFormLinkedDisps(
      Array.isArray(fm.linked_dispositions) ? [...fm.linked_dispositions] : []
    );
    setEditFormFields(normalizeFormFields(fm.fields));
    setEditAddField({ label: "", field_type: "text", optionsText: "" });
  }

  function toggleEditFormLinkedDisp(dispName) {
    setEditFormLinkedDisps((prev) =>
      prev.includes(dispName) ? prev.filter((d) => d !== dispName) : [...prev, dispName]
    );
  }

  function handleUpdateEditFormField(idx, patch) {
    setEditFormFields((prev) =>
      prev.map((f, i) => {
        if (i !== idx) return f;
        const next = { ...f, ...patch };
        if (patch.label !== undefined) {
          next.key = toKey(patch.label) || f.key || `field_${i + 1}`;
        }
        return next;
      })
    );
  }

  function handleRemoveEditFormField(idx) {
    setEditFormFields((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleAddFieldIntoEditedForm() {
    const built = buildFormFieldFromInput(editAddField, editFormFields.length);
    if (!built) return;
    setEditFormFields((prev) => [...prev, built]);
    setEditAddField({ label: "", field_type: "text", optionsText: "" });
  }

  function handleQuickAddToIntoEditedForm() {
    setEditFormFields((prev) => [
      ...prev,
      { key: "to", label: "To", field_type: "text", options: [] },
    ]);
  }

  async function handleSaveEditedForm(e, fm) {
    e.preventDefault();
    if (!effectiveCanManage || !fm?.id || !editFormName.trim() || !campaign?.id) return;

    const extraField = buildFormFieldFromInput(editAddField, editFormFields.length);
    const mergedFields = normalizeFormFields(
      extraField ? [...editFormFields, extraField] : editFormFields
    );

    const updatedPayload = {
      kind: "form",
      id: fm.id,
      name: editFormName.trim(),
      linked_dispositions: [...editFormLinkedDisps],
      fields: mergedFields,
      campaign_id: campaign.id,
      project_id: campaign.id,
      ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
    };

    if (session?.access_token) {
      const res = await safeJsonFetch("/api/call-config", {
        method: "PATCH",
        headers: buildAuthHeaders(session),
        body: JSON.stringify(updatedPayload),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to update form.");
        return;
      }
    }

    onFormsChange?.(
      (forms || []).map((item) =>
        item.id === fm.id
          ? {
              ...item,
              name: updatedPayload.name,
              linked_dispositions: updatedPayload.linked_dispositions,
              fields: updatedPayload.fields,
            }
          : item
      )
    );

    setEditingFormId(null);
    setEditAddField({ label: "", field_type: "text", optionsText: "" });
    onNotify?.(`Updated form "${updatedPayload.name}".`);
    await onReloadAll?.();
  }

  async function handleDeleteForm(fm) {
    if (!effectiveCanManage || !fm?.id || !campaign?.id) return;
    const confirmed =
      await confirmDialog(`Delete form "${fm.name}"?`);
    if (!confirmed) return;

    if (session?.access_token) {
      const params = new URLSearchParams({
        kind: "form",
        id: fm.id,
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
        onNotify?.(res.data?.error || "Failed to delete form.");
        return;
      }
    }

    onFormsChange?.((forms || []).filter((item) => item.id !== fm.id));
    if (editingFormId === fm.id) setEditingFormId(null);
    onNotify?.(`Deleted form "${fm.name}".`);
    await onReloadAll?.();
  }

  async function handleSubmitLinkedForm(e, activeForm) {
    e.preventDefault();
    if (!campaign?.id) return;

    const cleanedDynamic = Object.fromEntries(
      Object.entries(formValues.dynamic || {}).filter(
        ([k, v]) => Boolean(k) && v !== undefined && v !== null && String(v).trim() !== ""
      )
    );

    if (session?.access_token) {
      const res = await safeJsonFetch("/api/leads", {
        method: "POST",
        headers: buildAuthHeaders(session),
        body: JSON.stringify({
          name: formValues.customer_name,
          phone: formValues.phone,
          disposition: selectedTestDisposition || null,
          custom_fields: {
            form_name: activeForm.name,
            call_form_data: cleanedDynamic,
            form_responses: cleanedDynamic,
            ...cleanedDynamic,
          },
          source: "linked_campaign_form",
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });
      if (!res.ok) {
        onNotify?.(res.data?.error || `Failed to submit "${activeForm.name}".`);
        return;
      }
    }

    setFormValues({ customer_name: "", phone: "", dynamic: {} });
    onNotify?.(
      `Saved "${activeForm.name}" submission under disposition "${selectedTestDisposition}".`
    );
    await onReloadAll?.();
  }

  const visibleFormsForDisposition = (forms || []).filter((fm) => {
    if (!selectedTestDisposition) return false;
    const linked = Array.isArray(fm.linked_dispositions) ? fm.linked_dispositions : [];
    return linked.some(
      (item) => String(item || "").trim().toLowerCase() === selectedTestDisposition.toLowerCase()
    );
  });

  return (
    <section className="ss-panel ss-stack" aria-busy={busy}>
      <div>
        <h4 className="ss-h">Disposition Forms ({forms.length})</h4>
        <div className="ss-hint">
          Build a form with custom fields and link it to one or more dispositions.
        </div>
      </div>

      {effectiveCanManage && (
        <form className="ss-stack" onSubmit={run(handleSaveCreatedForm)}>
          <label className="pc-field ss-maxw">
            Form Name *
            <input
              className="cp-input"
              required
              placeholder="e.g. Customer info"
              value={formName}
              disabled={busy}
              onChange={(e) => setFormName(e.target.value)}
            />
          </label>

          <div className="ss-stack" style={{ gap: 6 }}>
            <span className="ss-title">Link Form to Disposition(s):</span>
            {(dispositions || []).length === 0 ? (
              <div className="ss-hint">Add dispositions first to link a form to them.</div>
            ) : (
              <div className="ss-chips">
                {(dispositions || []).map((d) => (
                  <label key={d.id} className="ss-check">
                    <input
                      type="checkbox"
                      checked={linkedDispositions.includes(d.name)}
                      disabled={busy}
                      onChange={() => toggleLinkedDisposition(d.name)}
                    />
                    {d.name}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="ss-sec">
            <div className="ss-head">
              <strong className="ss-title">Add Field to &ldquo;{formName || "Form"}&rdquo;</strong>
              <button
                type="button"
                className="cp-btn ss-btn-sm"
                disabled={busy}
                onClick={handleQuickAddToIntoDraftForm}
              >
                + Add &ldquo;To&rdquo; Field
              </button>
            </div>

            <div className="ss-form" style={{ marginBottom: 0 }}>
              <input
                className="cp-input"
                placeholder="Field label (e.g. To, Remark, City)"
                aria-label="Field label"
                value={newFormField.label}
                disabled={busy}
                onChange={(e) => setNewFormField((f) => ({ ...f, label: e.target.value }))}
              />
              <select
                className="cp-select"
                aria-label="Field type"
                value={newFormField.field_type}
                disabled={busy}
                onChange={(e) => setNewFormField((f) => ({ ...f, field_type: e.target.value }))}
              >
                <TypeOptions />
              </select>
              {["select", "radio"].includes(newFormField.field_type) && (
                <input
                  className="cp-input"
                  placeholder="Options (comma separated)"
                  aria-label="Options"
                  value={newFormField.optionsText}
                  disabled={busy}
                  onChange={(e) => setNewFormField((f) => ({ ...f, optionsText: e.target.value }))}
                />
              )}
              <button
                type="button"
                className="cp-btn"
                disabled={busy || !newFormField.label.trim()}
                onClick={handleAddFieldToFormDraft}
              >
                + Add Field
              </button>
            </div>

            {draftFormFields.length > 0 ? (
              <div className="ss-actions">
                {draftFormFields.map((df, i) => (
                  <span key={`${df.key}-${i}`} className="ss-chip">
                    <span>
                      <strong>{df.label}</strong> ({df.field_type}
                      {df.options?.length ? `: ${df.options.join(", ")}` : ""})
                    </span>
                    <button
                      type="button"
                      className="ss-chip-x"
                      aria-label={`Remove ${df.label}`}
                      disabled={busy}
                      onClick={() => handleRemoveFieldFromDraftForm(i)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="ss-hint">No fields added to this form yet.</div>
            )}
          </div>

          <div>
            <button
              type="submit"
              className="cp-btn cp-btn--primary"
              disabled={busy || !formName.trim()}
            >
              {busy ? "Saving..." : "Save Form"}
            </button>
          </div>
        </form>
      )}

      {(forms || []).length === 0 ? (
        <div className="cp-empty" role="status">
          <span className="cp-empty-icon" aria-hidden="true">📝</span>
          No forms created for this campaign yet.
        </div>
      ) : (
        <div className="ss-grid">
          {(forms || []).map((fm) => {
            const isEditingThisForm = editingFormId === fm.id;
            const linkedList = Array.isArray(fm.linked_dispositions) ? fm.linked_dispositions : [];
            const fieldsList = normalizeFormFields(fm.fields);

            return (
              <div key={fm.id} className={`ss-tplcard${isEditingThisForm ? " ss-span" : ""}`}>
                {isEditingThisForm ? (
                  <form className="ss-stack" onSubmit={run((e) => handleSaveEditedForm(e, fm))}>
                    <label className="pc-field ss-maxw">
                      Form Name *
                      <input
                        className="cp-input"
                        required
                        value={editFormName}
                        disabled={busy}
                        onChange={(e) => setEditFormName(e.target.value)}
                      />
                    </label>

                    <div className="ss-stack" style={{ gap: 6 }}>
                      <strong className="ss-title">Linked Dispositions:</strong>
                      <div className="ss-chips">
                        {(dispositions || []).map((d) => (
                          <label key={d.id} className="ss-check">
                            <input
                              type="checkbox"
                              checked={editFormLinkedDisps.includes(d.name)}
                              disabled={busy}
                              onChange={() => toggleEditFormLinkedDisp(d.name)}
                            />
                            {d.name}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="ss-sec">
                      <div className="ss-head">
                        <strong className="ss-title">Form Fields ({editFormFields.length})</strong>
                        <button
                          type="button"
                          className="cp-btn ss-btn-sm"
                          disabled={busy}
                          onClick={handleQuickAddToIntoEditedForm}
                        >
                          + Add &ldquo;To&rdquo; Field
                        </button>
                      </div>

                      {editFormFields.length === 0 && (
                        <div className="ss-hint">No fields yet. Add one below.</div>
                      )}

                      {editFormFields.map((ff, idx) => (
                        <div key={`${ff.key}-${idx}`} className="ss-frow">
                          <input
                            className="cp-input"
                            aria-label="Field label"
                            value={ff.label}
                            disabled={busy}
                            onChange={(e) => handleUpdateEditFormField(idx, { label: e.target.value })}
                            placeholder="Field label"
                          />
                          <select
                            className="cp-select"
                            aria-label="Field type"
                            value={ff.field_type}
                            disabled={busy}
                            onChange={(e) => handleUpdateEditFormField(idx, { field_type: e.target.value })}
                          >
                            <TypeOptions />
                          </select>
                          {["select", "radio"].includes(ff.field_type) ? (
                            <input
                              className="cp-input"
                              aria-label="Options"
                              value={(ff.options || []).join(", ")}
                              disabled={busy}
                              onChange={(e) =>
                                handleUpdateEditFormField(idx, {
                                  options: normalizeOptionsList(e.target.value),
                                })
                              }
                              placeholder="Options (comma separated)"
                            />
                          ) : (
                            <span className="ss-hint" aria-hidden="true" />
                          )}
                          <button
                            type="button"
                            className="cp-btn cp-btn--danger ss-btn-sm"
                            disabled={busy}
                            onClick={() => handleRemoveEditFormField(idx)}
                          >
                            Remove
                          </button>
                        </div>
                      ))}

                      <div className="ss-form" style={{ marginBottom: 0 }}>
                        <input
                          className="cp-input"
                          placeholder="New field label..."
                          aria-label="New field label"
                          value={editAddField.label}
                          disabled={busy}
                          onChange={(e) => setEditAddField((f) => ({ ...f, label: e.target.value }))}
                        />
                        <select
                          className="cp-select"
                          aria-label="New field type"
                          value={editAddField.field_type}
                          disabled={busy}
                          onChange={(e) => setEditAddField((f) => ({ ...f, field_type: e.target.value }))}
                        >
                          <TypeOptions />
                        </select>
                        {["select", "radio"].includes(editAddField.field_type) && (
                          <input
                            className="cp-input"
                            placeholder="Options (comma separated)"
                            aria-label="Options"
                            value={editAddField.optionsText}
                            disabled={busy}
                            onChange={(e) =>
                              setEditAddField((f) => ({ ...f, optionsText: e.target.value }))
                            }
                          />
                        )}
                        <button
                          type="button"
                          className="cp-btn"
                          disabled={busy || !editAddField.label.trim()}
                          onClick={handleAddFieldIntoEditedForm}
                        >
                          + Add Field
                        </button>
                      </div>
                    </div>

                    <div className="ss-actions">
                      <button
                        type="submit"
                        className="cp-btn cp-btn--primary"
                        disabled={busy || !editFormName.trim()}
                      >
                        {busy ? "Saving..." : "Save Form"}
                      </button>
                      <button
                        type="button"
                        className="cp-btn"
                        disabled={busy}
                        onClick={() => setEditingFormId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="ss-tplcard-top">
                      <strong className="ss-title">{fm.name}</strong>
                    </div>
                    {linkedList.length > 0 && (
                      <div className="ss-hint">→ {linkedList.join(", ")}</div>
                    )}
                    <div className="ss-tplcard-body">
                      Fields:{" "}
                      {fieldsList.length > 0
                        ? fieldsList.map((f) => `${f.label} (${f.field_type})`).join(", ")
                        : "None"}
                    </div>
                    {effectiveCanManage && (
                      <div className="ss-actions">
                        <button
                          type="button"
                          className="cp-btn ss-btn-sm"
                          disabled={busy}
                          onClick={() => startEditForm(fm)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="cp-btn cp-btn--danger ss-btn-sm"
                          disabled={busy}
                          onClick={() => run(handleDeleteForm)(fm)}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="ss-sec">
        <label className="pc-field ss-maxw">
          Select Disposition to Fill Linked Form:
          <select
            className="cp-select"
            value={selectedTestDisposition}
            disabled={busy}
            onChange={(e) => setSelectedTestDisposition(e.target.value)}
          >
            <option value="">-- Choose Disposition --</option>
            {(dispositions || []).map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </label>

        {selectedTestDisposition && visibleFormsForDisposition.length === 0 && (
          <div className="ss-note ss-note--empty">
            No form is linked to &ldquo;{selectedTestDisposition}&rdquo; yet.
          </div>
        )}

        {visibleFormsForDisposition.map((activeForm) => (
          <form
            key={activeForm.id}
            className="ss-form"
            style={{ marginBottom: 0 }}
            onSubmit={run((e) => handleSubmitLinkedForm(e, activeForm))}
          >
            <div className="ss-span ss-title">
              Form: {activeForm.name} (Disposition: {selectedTestDisposition})
            </div>
            <input
              className="cp-input"
              required
              placeholder="Customer Name *"
              aria-label="Customer name"
              value={formValues.customer_name}
              disabled={busy}
              onChange={(e) => setFormValues((f) => ({ ...f, customer_name: e.target.value }))}
            />
            <input
              className="cp-input"
              required
              placeholder="Phone *"
              aria-label="Phone"
              inputMode="tel"
              value={formValues.phone}
              disabled={busy}
              onChange={(e) => setFormValues((f) => ({ ...f, phone: e.target.value }))}
            />
            {(activeForm.fields || []).map((ff) => {
              const val = formValues.dynamic[ff.key] ?? "";
              if (ff.field_type === "select") {
                return (
                  <select
                    key={ff.key}
                    className="cp-select"
                    aria-label={ff.label}
                    value={val}
                    disabled={busy}
                    onChange={(e) =>
                      setFormValues((f) => ({
                        ...f,
                        dynamic: { ...f.dynamic, [ff.key]: e.target.value },
                      }))
                    }
                  >
                    <option value="">-- {ff.label} --</option>
                    {(ff.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                );
              }
              if (ff.field_type === "radio") {
                return (
                  <div key={ff.key} className="ss-radios" role="radiogroup" aria-label={ff.label}>
                    <strong>{ff.label}:</strong>
                    {(ff.options || []).map((opt) => (
                      <label key={opt} className="ss-check">
                        <input
                          type="radio"
                          name={`dyn_${activeForm.id}_${ff.key}`}
                          checked={val === opt}
                          disabled={busy}
                          onChange={() =>
                            setFormValues((f) => ({
                              ...f,
                              dynamic: { ...f.dynamic, [ff.key]: opt },
                            }))
                          }
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                );
              }
              return (
                <input
                  key={ff.key}
                  className="cp-input"
                  type={
                    ff.field_type === "number"
                      ? "number"
                      : ff.field_type === "date"
                      ? "date"
                      : "text"
                  }
                  placeholder={ff.label}
                  aria-label={ff.label}
                  value={val}
                  disabled={busy}
                  onChange={(e) =>
                    setFormValues((f) => ({
                      ...f,
                      dynamic: { ...f.dynamic, [ff.key]: e.target.value },
                    }))
                  }
                />
              );
            })}
            <button type="submit" className="cp-btn cp-btn--primary ss-span" disabled={busy}>
              {busy ? "Submitting..." : `Submit ${activeForm.name}`}
            </button>
          </form>
        ))}
      </div>
    </section>
  );
}
