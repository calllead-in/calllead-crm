"use client";

import { useEffect, useMemo, useState } from "react";
import { applyMergeTokens, maskPhone } from "./dialerHelpers";
import { logChannelSend } from "@/lib/logChannelSend";
import { openChannelApp } from "@/lib/openChannel";

function getTemplateBody(tpl, fallback = "") {
  if (!tpl) return fallback;
  return (
    tpl.body ??
    tpl.content ??
    tpl.message ??
    tpl.text ??
    tpl.sms_body ??
    tpl.html_body ??
    fallback
  );
}

function getTemplateSubject(tpl, fallback = "") {
  if (!tpl) return fallback;
  return (
    tpl.subject ||
    tpl.email_subject ||
    tpl.title ||
    fallback
  );
}

export function UnifiedChannelComposerBox({
  channel = "whatsapp",
  phone = "",
  email = "",
  customerName = "",
  hidePhone = false,
  waTemplates = [],
  smsTemplates = [],
  emailTemplates = [],
  mergeTokens = {},
  onClose,
  onNotify,
  source = "dialer",
}) {
  const activeTemplates = useMemo(() => {
    if (channel === "whatsapp") return Array.isArray(waTemplates) ? waTemplates : [];
    if (channel === "sms") return Array.isArray(smsTemplates) ? smsTemplates : [];
    return Array.isArray(emailTemplates) ? emailTemplates : [];
  }, [channel, waTemplates, smsTemplates, emailTemplates]);

  const firstTpl = activeTemplates[0] || null;

  const [selectedTplId, setSelectedTplId] = useState(
    firstTpl ? String(firstTpl.id || firstTpl.name || "0") : ""
  );
  const [recipientEmail, setRecipientEmail] = useState(email || "");
  const [subjectText, setSubjectText] = useState(() =>
    applyMergeTokens(
      getTemplateSubject(
        firstTpl,
        "Follow-up regarding {{campaign_name}}"
      ),
      mergeTokens
    )
  );
  const [bodyText, setBodyText] = useState(() =>
    applyMergeTokens(
      getTemplateBody(
        firstTpl,
        channel === "whatsapp"
          ? "Hi {{customer_name}}, following up regarding {{campaign_name}}."
          : channel === "sms"
          ? "Hello {{customer_name}}, regarding {{campaign_name}}."
          : "Hi {{customer_name}},\n\nSharing details regarding {{campaign_name}}.\n\nBest regards,\n{{agent_name}}"
      ),
      mergeTokens
    )
  );
  const [bodyDirty, setBodyDirty] = useState(false);

  useEffect(() => {
    setRecipientEmail(email || "");
  }, [email]);

  useEffect(() => {
    const nextFirst = activeTemplates[0] || null;
    const nextId = nextFirst
      ? String(nextFirst.id || nextFirst.name || "0")
      : "";
    setSelectedTplId(nextId);
    setBodyDirty(false);

    const defaultFallback =
      channel === "whatsapp"
        ? "Hi {{customer_name}}, following up regarding {{campaign_name}}."
        : channel === "sms"
        ? "Hello {{customer_name}}, regarding {{campaign_name}}."
        : "Hi {{customer_name}},\n\nSharing details regarding {{campaign_name}}.\n\nBest regards,\n{{agent_name}}";

    setBodyText(
      applyMergeTokens(getTemplateBody(nextFirst, defaultFallback), mergeTokens)
    );
    setSubjectText(
      applyMergeTokens(
        getTemplateSubject(nextFirst, "Follow-up regarding {{campaign_name}}"),
        mergeTokens
      )
    );
  }, [channel, activeTemplates, mergeTokens]);

  function handleSelectTemplate(nextId) {
    setSelectedTplId(nextId);
    setBodyDirty(false);
    const chosen = activeTemplates.find(
      (t, i) => String(t.id || t.name || i) === String(nextId)
    );
    const defaultFallback =
      channel === "whatsapp"
        ? "Hi {{customer_name}}, following up regarding {{campaign_name}}."
        : channel === "sms"
        ? "Hello {{customer_name}}, regarding {{campaign_name}}."
        : "Hi {{customer_name}},\n\nSharing details regarding {{campaign_name}}.\n\nBest regards,\n{{agent_name}}";

    setBodyText(
      applyMergeTokens(getTemplateBody(chosen, defaultFallback), mergeTokens)
    );
    if (channel === "email") {
      setSubjectText(
        applyMergeTokens(
          getTemplateSubject(chosen, "Follow-up regarding {{campaign_name}}"),
          mergeTokens
        )
      );
    }
  }

  function handleOpenChannelApp() {
    const mergedBody = applyMergeTokens(bodyText.trim(), mergeTokens);
    if (!mergedBody) {
      onNotify?.("Please enter a message first.");
      return;
    }
    if (channel === "sms" && !String(phone || "").replace(/[^+\d]/g, "")) {
      onNotify?.("No phone number available for SMS.");
      return;
    }
    const cleanTo = String(recipientEmail || "").trim();
    if (channel === "email" && !cleanTo) {
      onNotify?.("Enter an email address before opening Email.");
      return;
    }

    logChannelSend({
      channel,
      leadId: mergeTokens?.lead_id,
      projectId: mergeTokens?.campaign_id,
      source,
    });
    const msg = openChannelApp({
      channel,
      phone,
      email: cleanTo,
      subject: applyMergeTokens(subjectText.trim(), mergeTokens),
      body: mergedBody,
      leadId: mergeTokens?.lead_id,
      projectId: mergeTokens?.campaign_id,
    });
    onNotify?.(msg || "Opened.");
    onClose?.();
  }

  const meta =
    channel === "whatsapp"
      ? {
          cls: "dl-composer--wa",
          btnLabel: "Open WhatsApp",
          heading: `WhatsApp Template (${activeTemplates.length})`,
        }
      : channel === "sms"
      ? {
          cls: "dl-composer--sms",
          btnLabel: "Open Mobile SMS",
          heading: `Mobile SMS Template (${activeTemplates.length}) · ${
            hidePhone ? maskPhone(phone) : phone
          }`,
        }
      : {
          cls: "dl-composer--email",
          btnLabel: "Open Email App",
          heading: `Email Template (${activeTemplates.length})${
            customerName ? ` · ${customerName}` : ""
          }`,
        };

  return (
    <div className={`dl-composer ${meta.cls}`}>
      <div className="dl-composer-head">
        <strong className="dl-composer-title">{meta.heading}</strong>
        <button type="button" className="dl-x" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>

      <label className="dl-field">
        <span>Select Template</span>
        <select
          className="cp-select"
          value={selectedTplId}
          onChange={(e) => handleSelectTemplate(e.target.value)}
        >
          {activeTemplates.length > 0 ? (
            activeTemplates.map((tpl, i) => {
              const keyStr = String(tpl.id || tpl.name || i);
              return (
                <option key={keyStr} value={keyStr}>
                  {tpl.name || tpl.template_name || `Template ${i + 1}`}
                </option>
              );
            })
          ) : (
            <option value="">Custom Message</option>
          )}
        </select>
      </label>

      {activeTemplates.length === 0 && (
        <div className="ss-hint">No templates for this channel yet. You can type a custom message.</div>
      )}

      {channel === "email" && (
        <>
          <input
            className="cp-input"
            type="email"
            inputMode="email"
            placeholder="Recipient email address..."
            aria-label="Recipient email"
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
          />
          <input
            className="cp-input"
            type="text"
            placeholder="Subject..."
            aria-label="Subject"
            value={subjectText}
            onChange={(e) => setSubjectText(e.target.value)}
          />
        </>
      )}

      <label className="dl-field">
        <span>Message Preview</span>
        <textarea
          className="ss-textarea"
          rows={4}
          value={bodyDirty ? bodyText : applyMergeTokens(bodyText, mergeTokens)}
          onChange={(e) => {
            setBodyDirty(true);
            setBodyText(e.target.value);
          }}
        />
      </label>

      <div className="dl-composer-actions">
        <button type="button" className="cp-btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="cp-btn dl-send" onClick={handleOpenChannelApp}>
          {meta.btnLabel}
        </button>
      </div>
    </div>
  );
}

export function SmsComposerBox({
  phone,
  hidePhone = false,
  templates = [],
  mergeTokens = {},
  onClose,
  onNotify,
}) {
  return (
    <UnifiedChannelComposerBox
      channel="sms"
      phone={phone}
      hidePhone={hidePhone}
      smsTemplates={templates}
      mergeTokens={mergeTokens}
      onClose={onClose}
      onNotify={onNotify}
    />
  );
}

export function EmailComposerBox({
  initialEmail = "",
  customerName = "",
  templates = [],
  mergeTokens = {},
  onClose,
  onNotify,
}) {
  return (
    <UnifiedChannelComposerBox
      channel="email"
      email={initialEmail}
      customerName={customerName}
      emailTemplates={templates}
      mergeTokens={mergeTokens}
      onClose={onClose}
      onNotify={onNotify}
    />
  );
}
