"use client";
 
import HeaderIcon from "@/app/components/HeaderIcon";
import { useEffect, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import TemplateVariablesPicker from "./TemplateVariablesPicker";
import {
  buildAuthHeaders,
  buildTemplateAuthHeaders,
  renderTemplateWithPlaceholders,
  tenantPayloadExtra,
} from "./settingsHelpers";
import { confirmDialog } from "@/lib/confirmDialog";

function insertAtCursor(textareaEl, currentValue, token) {
  const text = String(currentValue || "");
  if (!textareaEl) {
    return `${text}${text && !text.endsWith(" ") ? " " : ""}${token}`;
  }
  const start =
    typeof textareaEl.selectionStart === "number" ? textareaEl.selectionStart : text.length;
  const end = typeof textareaEl.selectionEnd === "number" ? textareaEl.selectionEnd : text.length;
  const next = text.slice(0, start) + token + text.slice(end);
  requestAnimationFrame(() => {
    textareaEl.focus();
    const pos = start + token.length;
    textareaEl.setSelectionRange(pos, pos);
  });
  return next;
}

export default function SmsTemplatesSection({
  session,
  profile,
  selectedTenantScope,
  campaign,
  effectiveCanManage,
  templates = [],
  templateVariables = [],
  mergeSampleMap = {},
  onTemplatesChange,
  onNotify,
}) {
  const createBodyRef = useRef(null);
  const editBodyRef = useRef(null);

  const [smsForm, setSmsForm] = useState({
    name: "",
    sender_id: "",
    dlt_template_id: "",
    body: "",
    is_active: true,
  });
  const [defaultPlaceholders, setDefaultPlaceholders] = useState(() => {
    const initial = {};
    for (const v of templateVariables) {
      if (v.defaultPlaceholder) initial[v.key] = v.defaultPlaceholder;
    }
    return initial;
  });

  useEffect(() => {
    setDefaultPlaceholders((prev) => {
      const next = { ...prev };
      for (const v of templateVariables) {
        if (!Object.prototype.hasOwnProperty.call(next, v.key) && v.defaultPlaceholder) {
          next[v.key] = v.defaultPlaceholder;
        }
      }
      return next;
    });
  }, [templateVariables]);

  const [editingSmsId, setEditingSmsId] = useState(null);
  const [editingSmsForm, setEditingSmsForm] = useState({
    name: "",
    sender_id: "",
    dlt_template_id: "",
    body: "",
    is_active: true,
  });
  const [savingSms, setSavingSms] = useState(false);
  const [deletingId, setDeletingId] = useState(null); // UI only

  function handlePlaceholderChange(key, val) {
    setDefaultPlaceholders((prev) => ({ ...prev, [key]: val }));
  }

  function handleInsertToken(token) {
    if (editingSmsId) {
      setEditingSmsForm((prev) => ({
        ...prev,
        body: insertAtCursor(editBodyRef.current, prev.body, token),
      }));
    } else {
      setSmsForm((prev) => ({
        ...prev,
        body: insertAtCursor(createBodyRef.current, prev.body, token),
      }));
    }
  }

  async function handleAddSmsTemplate(e) {
    e.preventDefault();
    if (!effectiveCanManage || !smsForm.name.trim() || !smsForm.body.trim() || !campaign?.id) {
      return;
    }
    setSavingSms(true);
    try {
      const cleanName = smsForm.name.trim();
      const cleanSenderId = smsForm.sender_id.trim();
      const cleanDltId = smsForm.dlt_template_id.trim();
      const cleanBody = smsForm.body.trim();

      const res = await safeJsonFetch("/api/sms-templates", {
        method: "POST",
        headers: {
          ...buildAuthHeaders(session),
          ...buildTemplateAuthHeaders({ session, profile, selectedTenantScope, campaign }),
        },
        body: JSON.stringify({
          name: cleanName,
          sender_id: cleanSenderId || null,
          dlt_template_id: cleanDltId || null,
          body: cleanBody,
          default_placeholders: defaultPlaceholders,
          is_active: Boolean(smsForm.is_active),
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });

      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to save SMS template to database.");
        return;
      }

      const srvTpl = res.data?.template || res.data?.sms_template || res.data?.data;
      const created = {
        id: srvTpl?.id || `sms-${Date.now()}`,
        name: cleanName,
        sender_id: cleanSenderId,
        dlt_template_id: cleanDltId,
        body: cleanBody,
        default_placeholders: { ...defaultPlaceholders },
        is_active: Boolean(smsForm.is_active),
        campaign_id: campaign.id,
        project_id: campaign.id,
        created_at: new Date().toISOString(),
        ...(srvTpl || {}),
      };

      onTemplatesChange?.([created, ...(templates || [])]);
      setSmsForm({
        name: "",
        sender_id: "",
        dlt_template_id: "",
        body: "",
        is_active: true,
      });
      onNotify?.(`Saved SMS template "${cleanName}".`);
    } finally {
      setSavingSms(false);
    }
  }

  function startEditSmsTemplate(tpl) {
    setEditingSmsId(tpl.id);
    setEditingSmsForm({
      name: tpl.name || "",
      sender_id: tpl.sender_id || tpl.senderId || "",
      dlt_template_id: tpl.dlt_template_id || tpl.dltTemplateId || "",
      body: tpl.body || tpl.message || tpl.content || "",
      is_active: tpl.is_active !== false,
    });
    if (tpl.default_placeholders && typeof tpl.default_placeholders === "object") {
      setDefaultPlaceholders((prev) => ({ ...prev, ...tpl.default_placeholders }));
    }
  }

  async function handleSaveSmsEdit(e, tpl) {
    e.preventDefault();
    if (!effectiveCanManage || !tpl?.id || !editingSmsForm.name.trim() || !editingSmsForm.body.trim()) {
      return;
    }
    setSavingSms(true);
    try {
      const updatedFields = {
        name: editingSmsForm.name.trim(),
        sender_id: editingSmsForm.sender_id.trim(),
        dlt_template_id: editingSmsForm.dlt_template_id.trim(),
        body: editingSmsForm.body.trim(),
        default_placeholders: { ...defaultPlaceholders },
        is_active: Boolean(editingSmsForm.is_active),
      };

      const res = await safeJsonFetch("/api/sms-templates", {
        method: "PATCH",
        headers: {
          ...buildAuthHeaders(session),
          ...buildTemplateAuthHeaders({ session, profile, selectedTenantScope, campaign }),
        },
        body: JSON.stringify({
          id: tpl.id,
          ...updatedFields,
          campaign_id: campaign?.id,
          project_id: campaign?.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });

      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to update SMS template in database.");
        return;
      }

      const srvTpl = res.data?.template || res.data?.sms_template || res.data?.data || {};
      const nextList = (templates || []).map((item) =>
        item.id === tpl.id ? { ...item, ...updatedFields, ...srvTpl } : item
      );
      onTemplatesChange?.(nextList);
      setEditingSmsId(null);
      onNotify?.(`Updated SMS template "${updatedFields.name}".`);
    } finally {
      setSavingSms(false);
    }
  }

  async function handleDeleteSmsTemplate(tpl) {
    if (!effectiveCanManage || !tpl?.id) return;
    const confirmed =
      await confirmDialog(`Delete SMS template "${tpl.name}"?`);
    if (!confirmed) return;

    const params = new URLSearchParams({ id: tpl.id });
    if (campaign?.id) params.set("project_id", campaign.id);
    if (profile?.role === "super_admin" && selectedTenantScope) {
      params.set("tenant_id", selectedTenantScope);
    }
    const res = await safeJsonFetch(`/api/sms-templates?${params.toString()}`, {
      method: "DELETE",
      headers: buildTemplateAuthHeaders({ session, profile, selectedTenantScope, campaign }),
    });

    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to delete SMS template from database.");
      return;
    }

    const nextList = (templates || []).filter((item) => item.id !== tpl.id);
    onTemplatesChange?.(nextList);
    if (editingSmsId === tpl.id) setEditingSmsId(null);
    onNotify?.(`Deleted SMS template "${tpl.name}".`);
  }

  const activeBodyForPreview = editingSmsId ? editingSmsForm.body : smsForm.body;

  const handleDeleteClick = async (tpl) => {
    if (deletingId) return;
    setDeletingId(tpl.id);
    try {
      await handleDeleteSmsTemplate(tpl);
    } finally {
      setDeletingId(null);
    }
  };
  const busy = savingSms || Boolean(deletingId);

  return (
    <section className="ss-panel ss-stack" aria-busy={busy}>
      <div>
        <h4 className="ss-h">SMS Templates ({templates.length})</h4>
        <div className="ss-hint">
          Use the variables table below to insert tokens and configure default fallback placeholders.
        </div>
      </div>

      {effectiveCanManage && (
        <form className="ss-stack" onSubmit={handleAddSmsTemplate}>
          <div className="ss-form ix-123">
            <input
              className="cp-input"
              required
              placeholder="Template name *"
              aria-label="Template name"
              value={smsForm.name}
              disabled={busy}
              onChange={(e) => setSmsForm((f) => ({ ...f, name: e.target.value }))}
            />
            <input
              className="cp-input"
              placeholder="Sender ID (optional)"
              aria-label="Sender ID"
              value={smsForm.sender_id}
              disabled={busy}
              onChange={(e) => setSmsForm((f) => ({ ...f, sender_id: e.target.value }))}
            />
            <input
              className="cp-input"
              placeholder="DLT Template ID (optional)"
              aria-label="DLT Template ID"
              value={smsForm.dlt_template_id}
              disabled={busy}
              onChange={(e) => setSmsForm((f) => ({ ...f, dlt_template_id: e.target.value }))}
            />
            <label className="ss-check">
              <input
                type="checkbox"
                checked={smsForm.is_active}
                disabled={busy}
                onChange={(e) => setSmsForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active
            </label>
          </div>

          <div>
            <textarea
              ref={createBodyRef}
              className="ss-textarea"
              maxLength={1000}
              required
              rows={3}
              aria-label="SMS message body"
              placeholder="SMS message body (e.g. Hi {{customer_name}}, thanks for speaking with us regarding {{campaign_name}}.) *"
              value={smsForm.body}
              disabled={busy}
              onChange={(e) => setSmsForm((f) => ({ ...f, body: e.target.value }))}
            />
            <div className="ss-count-hint">{smsForm.body.length}/1000</div>
          </div>

          <TemplateVariablesPicker
            variables={templateVariables}
            defaultPlaceholders={defaultPlaceholders}
            onChangeDefaultPlaceholder={handlePlaceholderChange}
            onInsertToken={handleInsertToken}
          />

          {activeBodyForPreview.trim() && (
            <div className="ss-preview">
              <strong>Sample Preview (with fallback placeholders):</strong>{" "}
              {renderTemplateWithPlaceholders(
                activeBodyForPreview,
                mergeSampleMap,
                defaultPlaceholders
              )}
            </div>
          )}

          <div>
            <button
              type="submit"
              className="cp-btn cp-btn--primary"
              disabled={busy || !smsForm.name.trim() || !smsForm.body.trim()}
            >
              {savingSms ? "Saving..." : "+ Save SMS Template"}
            </button>
          </div>
        </form>
      )}

      {templates.length === 0 ? (
        <div className="cp-empty" role="status">
          <span className="cp-empty-icon" aria-hidden="true"><HeaderIcon name="chat" /></span>
          No SMS templates configured for this campaign yet.
        </div>
      ) : (
        <div className="ss-grid">
          {templates.map((tpl) => {
            const isEditingThis = editingSmsId === tpl.id;
            const bodyText = tpl.body || tpl.message || tpl.content || "";
            return (
              <div key={tpl.id} className={`ss-tplcard${isEditingThis ? " ss-span" : ""}`}>
                {isEditingThis ? (
                  <form className="ss-stack" onSubmit={(e) => handleSaveSmsEdit(e, tpl)}>
                    <div className="ss-form ix-123">
                      <input
                        className="cp-input"
                        required
                        aria-label="Template name"
                        value={editingSmsForm.name}
                        disabled={busy}
                        onChange={(e) => setEditingSmsForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Template name *"
                      />
                      <input
                        className="cp-input"
                        aria-label="Sender ID"
                        value={editingSmsForm.sender_id}
                        disabled={busy}
                        onChange={(e) => setEditingSmsForm((f) => ({ ...f, sender_id: e.target.value }))}
                        placeholder="Sender ID"
                      />
                      <input
                        className="cp-input"
                        aria-label="DLT Template ID"
                        value={editingSmsForm.dlt_template_id}
                        disabled={busy}
                        onChange={(e) =>
                          setEditingSmsForm((f) => ({ ...f, dlt_template_id: e.target.value }))
                        }
                        placeholder="DLT Template ID"
                      />
                      <label className="ss-check">
                        <input
                          type="checkbox"
                          checked={editingSmsForm.is_active}
                          disabled={busy}
                          onChange={(e) =>
                            setEditingSmsForm((f) => ({ ...f, is_active: e.target.checked }))
                          }
                        />
                        Active
                      </label>
                    </div>
                    <textarea
                      ref={editBodyRef}
                      className="ss-textarea"
                      maxLength={1000}
                      required
                      rows={3}
                      aria-label="SMS message body"
                      value={editingSmsForm.body}
                      disabled={busy}
                      onChange={(e) => setEditingSmsForm((f) => ({ ...f, body: e.target.value }))}
                    />
                    <div className="ss-actions">
                      <button
                        type="submit"
                        className="cp-btn cp-btn--primary ss-btn-sm"
                        disabled={busy || !editingSmsForm.name.trim() || !editingSmsForm.body.trim()}
                      >
                        {savingSms ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        className="cp-btn ss-btn-sm"
                        disabled={busy}
                        onClick={() => setEditingSmsId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="ss-tplcard-top">
                      <strong className="ss-title">{tpl.name}</strong>
                      <span
                        className={`ss-badge ${tpl.is_active === false ? "ss-badge--muted" : "ss-badge--ok"}`}
                      >
                        {tpl.is_active === false ? "Inactive" : "Active"}
                      </span>
                    </div>
                    {(tpl.sender_id || tpl.dlt_template_id) && (
                      <div className="ss-hint">
                        {tpl.sender_id ? `Sender: ${tpl.sender_id}` : ""}
                        {tpl.sender_id && tpl.dlt_template_id ? " • " : ""}
                        {tpl.dlt_template_id ? `DLT: ${tpl.dlt_template_id}` : ""}
                      </div>
                    )}
                    <div className="ss-tplcard-body">{bodyText}</div>
                    {effectiveCanManage && (
                      <div className="ss-actions">
                        <button
                          type="button"
                          className="cp-btn ss-btn-sm"
                          disabled={busy}
                          onClick={() => startEditSmsTemplate(tpl)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="cp-btn cp-btn--danger ss-btn-sm"
                          disabled={busy}
                          onClick={() => handleDeleteClick(tpl)}
                        >
                          {deletingId === tpl.id ? "Deleting..." : "Delete"}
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
    </section>
  );
}
