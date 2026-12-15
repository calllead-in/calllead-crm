"use client";

import { useEffect, useMemo, useState } from "react";
import {
  applyTemplateMergeTokens,
  getTemplateBody,
  getTemplateSubject,
  openLocalChannelApp,
} from "./templateMerge";

export default function QueueTemplateComposerPanel({
  channel,
  targetPhone,
  targetEmail,
  templates = [],
  mergeTokens = {},
  campaignName,
  hidePhoneNumbers = false,
  onClose,
  onNotify,
}) {
  const initialTemplate = templates[0] || null;
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    initialTemplate ? String(initialTemplate.id || initialTemplate.name || "0") : ""
  );
  const [recipientEmail, setRecipientEmail] = useState(targetEmail || "");
  const [subjectDirty, setSubjectDirty] = useState(false);
  const [bodyDirty, setBodyDirty] = useState(false);

  const computedSubject = useMemo(() => {
    const chosen = templates.find(
      (t, idx) => String(t.id || t.name || idx) === String(selectedTemplateId)
    );
    const rawSubj =
      getTemplateSubject(chosen) || `Update from ${campaignName || "CRM"}`;
    return applyTemplateMergeTokens(rawSubj, mergeTokens);
  }, [templates, selectedTemplateId, campaignName, mergeTokens]);

  const computedBody = useMemo(() => {
    const chosen = templates.find(
      (t, idx) => String(t.id || t.name || idx) === String(selectedTemplateId)
    );
    const rawBody = getTemplateBody(chosen);
    if (rawBody) {
      return applyTemplateMergeTokens(rawBody, mergeTokens);
    }
    return applyTemplateMergeTokens(
      `Hello {{customer_name}}, regarding {{campaign_name}}.`,
      mergeTokens
    );
  }, [templates, selectedTemplateId, mergeTokens]);

  const [emailSubject, setEmailSubject] = useState(computedSubject);
  const [messageBody, setMessageBody] = useState(computedBody);

  useEffect(() => {
    if (targetEmail && !recipientEmail) {
      setRecipientEmail(targetEmail);
    }
  }, [targetEmail, recipientEmail]);

  useEffect(() => {
    if (!subjectDirty) {
      setEmailSubject(computedSubject);
    }
  }, [computedSubject, subjectDirty]);

  useEffect(() => {
    if (!bodyDirty) {
      setMessageBody(computedBody);
    }
  }, [computedBody, bodyDirty]);

  function handlePickTemplate(nextId) {
    setSelectedTemplateId(nextId);
    setSubjectDirty(false);
    setBodyDirty(false);

    const chosen = templates.find(
      (t, idx) => String(t.id || t.name || idx) === String(nextId)
    );
    if (!chosen) {
      setMessageBody(
        applyTemplateMergeTokens(
          `Hello {{customer_name}}, regarding {{campaign_name}}.`,
          mergeTokens
        )
      );
      return;
    }

    const rawSubj = getTemplateSubject(chosen);
    if (rawSubj) {
      setEmailSubject(applyTemplateMergeTokens(rawSubj, mergeTokens));
    }
    const rawBody = getTemplateBody(chosen);
    setMessageBody(
      applyTemplateMergeTokens(
        rawBody || `Hello {{customer_name}}, regarding {{campaign_name}}.`,
        mergeTokens
      )
    );
  }

  function handleSend() {
    const opened = openLocalChannelApp({
      channel,
      targetPhone,
      recipientEmail,
      emailSubject,
      messageBody,
      mergeTokens,
      campaignName,
      hidePhoneNumbers,
      onNotify,
    });
    if (opened) {
      onClose?.();
    }
  }

  const title =
    channel === "whatsapp"
      ? "WhatsApp Template"
      : channel === "sms"
      ? "Mobile SMS Template"
      : "Email Template";
  const sendLabel =
    channel === "whatsapp"
      ? "Open WhatsApp"
      : channel === "sms"
      ? "Send via SMS"
      : "Send via Mail";

  return (
    <div className="pc-composer">
      <div className="pc-head">
        <strong style={{ fontSize: 13 }}>
          {title} ({templates.length})
        </strong>
        <button
          type="button"
          className="cp-btn pc-btn-sm"
          onClick={onClose}
          aria-label="Close template composer"
        >
          ✕
        </button>
      </div>

      {templates.length === 0 && (
        <div className="pc-empty-mini">
          No saved templates for this channel - you can still type a custom message.
        </div>
      )}

      <label className="pc-field">
        <span>Select Template</span>
        <select
          className="cp-select"
          value={selectedTemplateId}
          onChange={(e) => handlePickTemplate(e.target.value)}
        >
          {templates.length > 0 ? (
            templates.map((tpl, idx) => {
              const idStr = String(tpl.id || tpl.name || idx);
              return (
                <option key={idStr} value={idStr}>
                  {tpl.name || tpl.template_name || `Template ${idx + 1}`}
                </option>
              );
            })
          ) : (
            <option value="">Custom Message</option>
          )}
        </select>
      </label>

      {channel === "email" && (
        <>
          <label className="pc-field">
            <span>Recipient Email</span>
            <input
              type="email"
              className="cp-input"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="customer@example.com"
            />
          </label>
          <label className="pc-field">
            <span>Subject</span>
            <input
              type="text"
              className="cp-input"
              value={emailSubject}
              onChange={(e) => {
                setSubjectDirty(true);
                setEmailSubject(e.target.value);
              }}
            />
          </label>
        </>
      )}

      <label className="pc-field">
        <span>Message Preview</span>
        <textarea
          rows={4}
          className="cp-input"
          value={messageBody}
          onChange={(e) => {
            setBodyDirty(true);
            setMessageBody(e.target.value);
          }}
        />
      </label>

      <div className="pc-row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="cp-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="cp-btn cp-btn--primary"
          onClick={handleSend}
          disabled={channel === "email" && !recipientEmail.trim()}
          title={
            channel === "email" && !recipientEmail.trim()
              ? "Enter a recipient email first"
              : undefined
          }
        >
          {sendLabel}
        </button>
      </div>
    </div>
  );
}
