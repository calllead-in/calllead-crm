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

function insertAtCursor(fieldEl, currentValue, token) {
  const text = String(currentValue || "");
  if (!fieldEl) {
    return `${text}${text && !text.endsWith(" ") ? " " : ""}${token}`;
  }
  const start = typeof fieldEl.selectionStart === "number" ? fieldEl.selectionStart : text.length;
  const end = typeof fieldEl.selectionEnd === "number" ? fieldEl.selectionEnd : text.length;
  const next = text.slice(0, start) + token + text.slice(end);
  requestAnimationFrame(() => {
    fieldEl.focus();
    const pos = start + token.length;
    fieldEl.setSelectionRange(pos, pos);
  });
  return next;
}

function formatTemplateTime(tpl) {
  const raw = tpl?.updated_at || tpl?.created_at;
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function EmailTemplatesSection({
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
  const createSubjectRef = useRef(null);
  const createBodyRef = useRef(null);
  const editBodyRef = useRef(null);
  const lastFocusedTargetRef = useRef("body");

  const [emailForm, setEmailForm] = useState({
    name: "",
    subject: "",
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

  const [editingEmailId, setEditingEmailId] = useState(null);
  const [editingEmailForm, setEditingEmailForm] = useState({
    name: "",
    subject: "",
    body: "",
    is_active: true,
  });
  const [savingEmail, setSavingEmail] = useState(false);
  const [deletingId, setDeletingId] = useState(null); // UI only

  function handlePlaceholderChange(key, val) {
    setDefaultPlaceholders((prev) => ({ ...prev, [key]: val }));
  }

  function handleInsertToken(token) {
    if (editingEmailId) {
      setEditingEmailForm((prev) => ({
        ...prev,
        body: insertAtCursor(editBodyRef.current, prev.body, token),
      }));
      return;
    }

    if (lastFocusedTargetRef.current === "subject") {
      setEmailForm((prev) => ({
        ...prev,
        subject: insertAtCursor(createSubjectRef.current, prev.subject, token),
      }));
    } else {
      setEmailForm((prev) => ({
        ...prev,
        body: insertAtCursor(createBodyRef.current, prev.body, token),
      }));
    }
  }

  async function handleAddEmailTemplate(e) {
    e.preventDefault();
    if (
      !effectiveCanManage ||
      !emailForm.name.trim() ||
      !emailForm.subject.trim() ||
      !emailForm.body.trim() ||
      !campaign?.id
    ) {
      return;
    }
    setSavingEmail(true);
    try {
      const cleanName = emailForm.name.trim();
      const cleanSubject = emailForm.subject.trim();
      const cleanBody = emailForm.body.trim();

      const res = await safeJsonFetch("/api/email-templates", {
        method: "POST",
        headers: {
          ...buildAuthHeaders(session),
          ...buildTemplateAuthHeaders({ session, profile, selectedTenantScope, campaign }),
        },
        body: JSON.stringify({
          name: cleanName,
          subject: cleanSubject,
          body: cleanBody,
          default_placeholders: defaultPlaceholders,
          is_active: Boolean(emailForm.is_active),
          campaign_id: campaign.id,
          project_id: campaign.id,
          ...tenantPayloadExtra({ profile, selectedTenantScope, campaign }),
        }),
      });

      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to save Email template to database.");
        return;
      }

      const nowIso = new Date().toISOString();
      const srvTpl = res.data?.template || res.data?.email_template || res.data?.data;
      const created = {
        id: srvTpl?.id || `email-${Date.now()}`,
        name: cleanName,
        subject: cleanSubject,
        body: cleanBody,
        default_placeholders: { ...defaultPlaceholders },
        is_active: Boolean(emailForm.is_active),
        campaign_id: campaign.id,
        project_id: campaign.id,
        created_at: nowIso,
        updated_at: nowIso,
        ...(srvTpl || {}),
      };

      onTemplatesChange?.([created, ...(templates || [])]);
      setEmailForm({
        name: "",
        subject: "",
        body: "",
        is_active: true,
      });
      onNotify?.(`Saved Email template "${cleanName}".`);
    } finally {
      setSavingEmail(false);
    }
  }

  function startEditEmailTemplate(tpl) {
    setEditingEmailId(tpl.id);
    setEditingEmailForm({
      name: tpl.name || "",
      subject: tpl.subject || "",
      body: tpl.body || tpl.html || tpl.content || "",
      is_active: tpl.is_active !== false,
    });
    if (tpl.default_placeholders && typeof tpl.default_placeholders === "object") {
      setDefaultPlaceholders((prev) => ({ ...prev, ...tpl.default_placeholders }));
    }
  }

  async function handleSaveEmailEdit(e, tpl) {
    e.preventDefault();
    if (
      !effectiveCanManage ||
      !tpl?.id ||
      !editingEmailForm.name.trim() ||
      !editingEmailForm.subject.trim() ||
      !editingEmailForm.body.trim()
    ) {
      return;
    }
    setSavingEmail(true);
    try {
      const updatedFields = {
        name: editingEmailForm.name.trim(),
        subject: editingEmailForm.subject.trim(),
        body: editingEmailForm.body.trim(),
        default_placeholders: { ...defaultPlaceholders },
        is_active: Boolean(editingEmailForm.is_active),
        updated_at: new Date().toISOString(),
      };

      const res = await safeJsonFetch("/api/email-templates", {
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
        onNotify?.(res.data?.error || "Failed to update Email template in database.");
        return;
      }

      const srvTpl = res.data?.template || res.data?.email_template || res.data?.data || {};
      const nextList = (templates || []).map((item) =>
        item.id === tpl.id ? { ...item, ...updatedFields, ...srvTpl } : item
      );
      onTemplatesChange?.(nextList);
      setEditingEmailId(null);
      onNotify?.(`Updated Email template "${updatedFields.name}".`);
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleDeleteEmailTemplate(tpl) {
    if (!effectiveCanManage || !tpl?.id) return;
    const confirmed =
      await confirmDialog(`Delete Email template "${tpl.name}"?`);
    if (!confirmed) return;

    const params = new URLSearchParams({ id: tpl.id });
    if (campaign?.id) params.set("project_id", campaign.id);
    if (profile?.role === "super_admin" && selectedTenantScope) {
      params.set("tenant_id", selectedTenantScope);
    }
    const res = await safeJsonFetch(`/api/email-templates?${params.toString()}`, {
      method: "DELETE",
      headers: buildTemplateAuthHeaders({ session, profile, selectedTenantScope, campaign }),
    });

    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to delete Email template from database.");
      return;
    }

    const nextList = (templates || []).filter((item) => item.id !== tpl.id);
    onTemplatesChange?.(nextList);
    if (editingEmailId === tpl.id) setEditingEmailId(null);
    onNotify?.(`Deleted Email template "${tpl.name}".`);
  }

  const previewSubject = editingEmailId ? editingEmailForm.subject : emailForm.subject;
  const previewBody = editingEmailId ? editingEmailForm.body : emailForm.body;

  const handleDeleteClick = async (tpl) => {
    if (deletingId) return;
    setDeletingId(tpl.id);
    try {
      await handleDeleteEmailTemplate(tpl);
    } finally {
      setDeletingId(null);
    }
  };
  const busy = savingEmail || Boolean(deletingId);

  return (
    <section className="ss-panel ss-stack" aria-busy={busy}>
      <div>
        <h4 className="ss-h">Email Templates ({templates.length})</h4>
        <div className="ss-hint">
          Click + Insert to insert variables into the active Email Subject or Body field, and set default fallback placeholders.
        </div>
      </div>

      {effectiveCanManage && (
        <form className="ss-stack" onSubmit={handleAddEmailTemplate}>
          <div className="ss-form ix-123">
            <input
              className="cp-input"
              required
              placeholder="Template name *"
              aria-label="Template name"
              value={emailForm.name}
              disabled={busy}
              onChange={(e) => setEmailForm((f) => ({ ...f, name: e.target.value }))}
            />
            <input
              ref={createSubjectRef}
              className="cp-input"
              required
              placeholder="Email subject *"
              aria-label="Email subject"
              value={emailForm.subject}
              disabled={busy}
              onFocus={() => {
                lastFocusedTargetRef.current = "subject";
              }}
              onChange={(e) => setEmailForm((f) => ({ ...f, subject: e.target.value }))}
            />
            <label className="ss-check">
              <input
                type="checkbox"
                checked={emailForm.is_active}
                disabled={busy}
                onChange={(e) => setEmailForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active
            </label>
          </div>

          <div>
            <textarea
              ref={createBodyRef}
              className="ss-textarea"
              maxLength={20000}
              required
              rows={4}
              placeholder="Email body *"
              aria-label="Email body"
              value={emailForm.body}
              disabled={busy}
              onFocus={() => {
                lastFocusedTargetRef.current = "body";
              }}
              onChange={(e) => setEmailForm((f) => ({ ...f, body: e.target.value }))}
            />
            <div className="ss-count-hint">{emailForm.body.length}/20000</div>
          </div>

          <TemplateVariablesPicker
            variables={templateVariables}
            defaultPlaceholders={defaultPlaceholders}
            onChangeDefaultPlaceholder={handlePlaceholderChange}
            onInsertToken={handleInsertToken}
          />

          {(previewSubject.trim() || previewBody.trim()) && (
            <div className="ss-preview ss-cell-stack">
              <div>
                <strong>Subject Preview:</strong>{" "}
                {renderTemplateWithPlaceholders(previewSubject, mergeSampleMap, defaultPlaceholders)}
              </div>
              <div>
                <strong>Body Preview:</strong>{" "}
                {renderTemplateWithPlaceholders(previewBody, mergeSampleMap, defaultPlaceholders)}
              </div>
            </div>
          )}

          <div>
            <button
              type="submit"
              className="cp-btn cp-btn--primary"
              disabled={
                busy || !emailForm.name.trim() || !emailForm.subject.trim() || !emailForm.body.trim()
              }
            >
              {savingEmail ? "Saving..." : "+ Save Email Template"}
            </button>
          </div>
        </form>
      )}

      {templates.length === 0 ? (
        <div className="cp-empty" role="status">
          <span className="cp-empty-icon" aria-hidden="true"><HeaderIcon name="mail" /></span>
          No Email templates configured for this campaign yet.
        </div>
      ) : (
        <div className="ss-grid">
          {templates.map((tpl) => {
            const isEditingThis = editingEmailId === tpl.id;
            const bodyText = tpl.body || tpl.html || tpl.content || "";
            const formattedTime = formatTemplateTime(tpl);
            return (
              <div key={tpl.id} className={`ss-tplcard${isEditingThis ? " ss-span" : ""}`}>
                {isEditingThis ? (
                  <form className="ss-stack" onSubmit={(e) => handleSaveEmailEdit(e, tpl)}>
                    <div className="ss-form ix-123">
                      <input
                        className="cp-input"
                        required
                        aria-label="Template name"
                        value={editingEmailForm.name}
                        disabled={busy}
                        onChange={(e) => setEditingEmailForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Template name *"
                      />
                      <input
                        className="cp-input"
                        required
                        aria-label="Subject"
                        value={editingEmailForm.subject}
                        disabled={busy}
                        onChange={(e) => setEditingEmailForm((f) => ({ ...f, subject: e.target.value }))}
                        placeholder="Subject *"
                      />
                      <label className="ss-check">
                        <input
                          type="checkbox"
                          checked={editingEmailForm.is_active}
                          disabled={busy}
                          onChange={(e) =>
                            setEditingEmailForm((f) => ({ ...f, is_active: e.target.checked }))
                          }
                        />
                        Active
                      </label>
                    </div>
                    <textarea
                      ref={editBodyRef}
                      className="ss-textarea"
                      maxLength={20000}
                      required
                      rows={4}
                      aria-label="Email body"
                      value={editingEmailForm.body}
                      disabled={busy}
                      onChange={(e) => setEditingEmailForm((f) => ({ ...f, body: e.target.value }))}
                    />
                    {formattedTime && <div className="ss-hint">Last updated: {formattedTime}</div>}
                    <div className="ss-actions">
                      <button
                        type="submit"
                        className="cp-btn cp-btn--primary ss-btn-sm"
                        disabled={
                          busy ||
                          !editingEmailForm.name.trim() ||
                          !editingEmailForm.subject.trim() ||
                          !editingEmailForm.body.trim()
                        }
                      >
                        {savingEmail ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        className="cp-btn ss-btn-sm"
                        disabled={busy}
                        onClick={() => setEditingEmailId(null)}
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
                    {formattedTime && <div className="ss-hint">{formattedTime}</div>}
                    <div className="ss-title">Subject: {tpl.subject}</div>
                    <div className="ss-tplcard-body">{bodyText}</div>
                    {effectiveCanManage && (
                      <div className="ss-actions">
                        <button
                          type="button"
                          className="cp-btn ss-btn-sm"
                          disabled={busy}
                          onClick={() => startEditEmailTemplate(tpl)}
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
