"use client";

import { mergeCallHistory, historyForSave } from "@/lib/mergeHistory";
import { resolveFollowUp, resolveLinkedStatus } from "@/lib/dispositionConfig";
import CallSourceBadge from "@/app/components/CallSourceBadge";
import LeadChatHistory from "@/app/components/prospects/LeadChatHistory";
import { useEffect, useMemo, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { useCallTimer, formatCallClock } from "@/lib/useCallTimer";
import { callStatusFromDisposition } from "@/lib/callOutcome";
import { MobilePhoneCallModal } from "@/lib/commChannelHelper";
import { logChannelSend } from "@/lib/logChannelSend";
import { openChannelApp } from "@/lib/openChannel";
import { placeCallSmart } from "@/lib/deviceHandoff";
import { peekIncomingCallId, clearIncomingCallContext } from "@/lib/incomingCallContext";

function getCustomFields(lead) {
  return lead?.custom_fields && typeof lead.custom_fields === "object"
    ? lead.custom_fields
    : {};
}

function getLeadFieldValue(lead, key) {
  if (!lead || !key) return "";
  if (key in lead && lead[key] !== undefined && lead[key] !== null) {
    return lead[key];
  }
  const cf = getCustomFields(lead);
  if (key in cf && cf[key] !== undefined && cf[key] !== null) {
    return cf[key];
  }
  return "";
}

function getSecondaryDisposition(lead) {
  const cf = getCustomFields(lead);
  return (
    lead?.secondary_disposition ||
    lead?.sub_disposition ||
    cf?.secondary_disposition ||
    cf?.sub_disposition ||
    ""
  );
}

function extractSecondaryOptions(dispObj) {
  const raw = Array.isArray(dispObj?.secondary_options)
    ? dispObj.secondary_options
    : Array.isArray(dispObj?.sub_dispositions)
    ? dispObj.sub_dispositions
    : typeof dispObj?.secondary_options === "string"
    ? dispObj.secondary_options.split(",")
    : typeof dispObj?.sub_dispositions === "string"
    ? dispObj.sub_dispositions.split(",")
    : [];
  return raw.map((s) => String(s || "").trim()).filter(Boolean);
}

function dispositionNeedsFollowUp(dispObj, dispName, secondaryName = "") {
  if (dispObj && typeof dispObj.requires_followup === "boolean") {
    return resolveFollowUp(dispObj, secondaryName);
  }
  const lower = String(dispName || "").toLowerCase();
  return (
    lower.includes("follow") ||
    lower.includes("call back") ||
    lower.includes("callback")
  );
}

function toLocalDateTimeInputValue(dateLike) {
  if (!dateLike) return "";
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function maskPhone(phone) {
  const raw = String(phone || "");
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function formatFollowUpLabel(lead) {
  if (!lead?.follow_up_at) return "";
  const d = new Date(lead.follow_up_at);
  if (Number.isNaN(d.getTime())) return String(lead.follow_up_at);
  return d.toLocaleString();
}

function formatCreatedDateTime(lead) {
  const raw = lead?.created_at || getLeadFieldValue(lead, "created_at");
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString();
}

function getUploadTypeLabel(lead) {
  const raw =
    lead?.upload_type ||
    getLeadFieldValue(lead, "upload_type") ||
    lead?.source ||
    "";
  const normalized = String(raw || "").trim().toLowerCase();
  if (!normalized) return "Manual / Standard";
  if (
    normalized.includes("bulk") ||
    normalized.includes("csv") ||
    normalized.includes("excel")
  ) {
    return `Bulk Upload (${raw})`;
  }
  if (normalized.includes("api") || normalized.includes("webhook")) {
    return `API / Integration (${raw})`;
  }
  return String(raw);
}

function getSavedFormDataMap(lead) {
  const cf = getCustomFields(lead);
  const combined = {
    ...(cf.call_form_data && typeof cf.call_form_data === "object"
      ? cf.call_form_data
      : {}),
    ...(cf.form_responses && typeof cf.form_responses === "object"
      ? cf.form_responses
      : {}),
  };
  return Object.fromEntries(
    Object.entries(combined).filter(
      ([, v]) => v !== undefined && v !== null && String(v).trim() !== ""
    )
  );
}

function getInteractionHistory(lead) {
  const cf = getCustomFields(lead);
  const rawList = Array.isArray(lead?.call_history)
    ? lead.call_history
    : Array.isArray(cf?.call_history)
    ? cf.call_history
    : [];

  if (rawList.length > 0) {
    return mergeCallHistory(rawList.map((item, idx) => ({
      id: item?.id || `hist-${idx}`,
      timestamp: item?.timestamp || item?.called_at || item?.created_at || "",
      disposition: item?.disposition || "—",
      secondaryDisposition:
        item?.secondary_disposition || item?.sub_disposition || "",
      comment: item?.comment || item?.remark || item?.notes || "—",
      duration: item?.duration || item?.call_duration || "—",
      details: item?.details || item?.phone_dialed || "",
      source: item?.source || "",
      direction: item?.direction || "",
      call_outcome: item?.call_outcome || "",
      call_direction: item?.call_direction || "",
      call_status: item?.call_status || "",
    })));
  }

  if (lead?.last_called_at || lead?.disposition || lead?.notes || cf?.remark) {
    return [
      {
        id: `hist-latest-${lead?.id || "0"}`,
        timestamp: lead.last_called_at || lead.updated_at || "",
        disposition: lead.disposition || "—",
        secondaryDisposition: getSecondaryDisposition(lead),
        comment: lead.notes || cf?.remark || "—",
        duration: lead.call_duration || cf?.call_duration || "—",
        details: "",
      },
    ];
  }

  return [];
}

function normalizeDispositionItems(rawList) {
  const list = [];
  const seen = new Set();
  for (const d of rawList || []) {
    const name =
      typeof d === "string"
        ? d.trim()
        : String(d?.name || d?.label || d?.disposition || "").trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      list.push({
        name,
        requires_followup: Boolean(d?.requires_followup),
        secondary_options: extractSecondaryOptions(d),
        secondary_config: d?.secondary_config,
        linked_status: d?.linked_status || "",
        call_result: d?.call_result || "",
      });
    }
  }
  return list;
}

function applyTemplateMergeTokens(text, tokenMap = {}) {
  let out = String(text || "");
  for (const [k, v] of Object.entries(tokenMap)) {
    const valStr = v === undefined || v === null ? "" : String(v);
    out = out.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "gi"), valStr);
  }
  return out;
}

// Returns "mobile" (alert sent to the agent's Android phone), "laptop" (laptop dialer opened) or false.
function triggerTelephoneDialer(rawPhone, opts) {
  const cleaned = String(rawPhone || "").replace(/[^+\d]/g, "");
  if (!cleaned || typeof window === "undefined") return false;
  return placeCallSmart(cleaned, opts);
}

function TemplateComposerPanel({
  channel,
  targetPhone,
  targetEmail,
  templates = [],
  mergeTokens = {},
  hidePhoneNumbers = false,
  onClose,
  onNotify,
}) {
  const initialTemplate = templates[0] || null;
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    initialTemplate ? String(initialTemplate.id || initialTemplate.name || "0") : ""
  );
  const [recipientEmail, setRecipientEmail] = useState(targetEmail || "");
  const [emailSubject, setEmailSubject] = useState(
    initialTemplate?.subject
      ? applyTemplateMergeTokens(initialTemplate.subject, mergeTokens)
      : `Update from ${mergeTokens.campaign_name || "CRM"}`
  );
  const [messageBody, setMessageBody] = useState(
    initialTemplate
      ? applyTemplateMergeTokens(
          initialTemplate.body ||
            initialTemplate.content ||
            initialTemplate.message ||
            "",
          mergeTokens
        )
      : `Hello ${mergeTokens.customer_name || "Customer"}, regarding ${
          mergeTokens.campaign_name || "your enquiry"
        }.`
  );
  const [openingApp, setOpeningApp] = useState(false);

  function handlePickTemplate(nextId) {
    setSelectedTemplateId(nextId);
    const chosen = templates.find(
      (t, idx) => String(t.id || t.name || idx) === String(nextId)
    );
    if (!chosen) return;
    if (chosen.subject) {
      setEmailSubject(applyTemplateMergeTokens(chosen.subject, mergeTokens));
    }
    setMessageBody(
      applyTemplateMergeTokens(
        chosen.body || chosen.content || chosen.message || "",
        mergeTokens
      )
    );
  }

  function handleOpenDeviceChannel() {
    if (openingApp) return;
    const trimmedMsg = messageBody.trim();
    if (!trimmedMsg) {
      onNotify?.("Please enter a message first.");
      return;
    }
    if (channel === "sms" && !String(targetPhone || "").trim()) {
      onNotify?.("No phone number available for SMS.");
      return;
    }

    setOpeningApp(true);
    try {
      logChannelSend({
        channel,
        leadId: mergeTokens?.lead_id,
        projectId: mergeTokens?.campaign_id,
        source: "prospect_workspace",
      });
      const msg = openChannelApp({
        channel,
        phone: targetPhone,
        email: recipientEmail,
        subject:
          emailSubject.trim() || `Update from ${mergeTokens.campaign_name || "CRM"}`,
        body: trimmedMsg,
        leadId: mergeTokens?.lead_id,
        projectId: mergeTokens?.campaign_id,
      });
      onNotify?.(msg || "Opened.");
      onClose?.();
    } finally {
      setOpeningApp(false);
    }
  }

  return (
    <div
      className="cw-composer"
    >
      <div
        className="cw-composer-head"
      >
        <strong className="cw-title-xs">
          {channel === "whatsapp"
            ? "WhatsApp Template"
            : channel === "sms"
            ? "Mobile SMS Template"
            : "Email Template"}{" "}
          ({templates.length})
        </strong>
        <button
          type="button"
          onClick={onClose}
          className="cw-link-btn"
        >
          ✕
        </button>
      </div>

      <label className="cw-field">
        <span>Select Template</span>
        <select
          value={selectedTemplateId}
          onChange={(e) => handlePickTemplate(e.target.value)}
          className="cw-input"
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
          <label className="cw-field">
            <span>Recipient Email</span>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="customer@example.com"
              className="cw-input"
            />
          </label>
          <label className="cw-field">
            <span>Subject</span>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="cw-input"
            />
          </label>
        </>
      )}

      <label className="cw-field">
        <span>Message Preview</span>
        <textarea
          rows={3}
          value={messageBody}
          onChange={(e) => setMessageBody(e.target.value)}
          className="cw-input-2"
        />
      </label>

      <div className="cw-row-end">
        <button
          type="button"
          onClick={onClose}
          className="cw-btn-ghost"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={openingApp}
          onClick={handleOpenDeviceChannel}
          className="cw-btn-wa"
        >
          {channel === "whatsapp"
            ? "Open WhatsApp"
            : channel === "sms"
            ? "Open Mobile SMS"
            : "Open Email App"}
        </button>
      </div>
    </div>
  );
}

export default function ProspectCallWorkspace({
  session,
  profile,
  selectedTenantScope,
  lead,
  campaign,
  dispositions = [],
  forms = [],
  callFields = [],
  hidePhoneNumbers = false,
  onClose,
  onPatchLeads,
  onReload,
  onNotify,
}) {
  const isAgent = profile?.role === "agent";
  const canEditPrimaryPhone =
    !isAgent &&
    ["admin", "super_admin", "tenant_admin", "manager"].includes(
      String(profile?.role || "").toLowerCase()
    ) &&
    !hidePhoneNumbers;

  const [prospectDetailsOpen, setProspectDetailsOpen] = useState(false);
  const [leadNameVal, setLeadNameVal] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [primaryPhoneVal, setPrimaryPhoneVal] = useState("");
  const [editingPrimaryPhone, setEditingPrimaryPhone] = useState(false);
  const [secondaryNumbers, setSecondaryNumbers] = useState([]);
  const [addingSecondaryPhone, setAddingSecondaryPhone] = useState(false);
  const [newSecondaryPhoneInput, setNewSecondaryPhoneInput] = useState("");
  const [callPlacedForLead, setCallPlacedForLead] = useState(false);
  const callTimer = useCallTimer();
  const [callTargetPhone, setCallTargetPhone] = useState("");
  const [mobileCallModalInfo, setMobileCallModalInfo] = useState(null);
  const [customFieldEdits, setCustomFieldEdits] = useState({});
  const [editingFieldKeys, setEditingFieldKeys] = useState({});
  const [expandedHistoryIds, setExpandedHistoryIds] = useState({});
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [selectedDisposition, setSelectedDisposition] = useState("");
  const [selectedSecondaryDisposition, setSelectedSecondaryDisposition] =
    useState("");
  const [followUpDateTime, setFollowUpDateTime] = useState("");
  const [remark, setRemark] = useState("");
  const [dynamicFormValues, setDynamicFormValues] = useState({});
  const [callValidationError, setCallValidationError] = useState("");
  const [savingCall, setSavingCall] = useState(false);
  const [minAllowedFollowUpInput, setMinAllowedFollowUpInput] = useState(() =>
    toLocalDateTimeInputValue(Date.now())
  );

  const [fetchedDispositions, setFetchedDispositions] = useState([]);
  const [fetchedForms, setFetchedForms] = useState([]);
  const [fetchedCallFields, setFetchedCallFields] = useState([]);

  const [composerState, setComposerState] = useState(null);
  const [waTemplateList, setWaTemplateList] = useState([]);
  const [smsTemplateList, setSmsTemplateList] = useState([]);
  const [emailTemplateList, setEmailTemplateList] = useState([]);

  const hydratedKeyRef = useRef("");

  useEffect(() => {
    const t = setInterval(() => {
      setMinAllowedFollowUpInput(toLocalDateTimeInputValue(Date.now()));
    }, 10000);
    return () => clearInterval(t);
  }, []);

  const targetProjectId =
    lead?.project_id || lead?.campaign_id || campaign?.id || "";
  const effectiveTenantId =
    selectedTenantScope || campaign?.tenant_id || profile?.tenant_id || "";

  const scopedPropDispositions = useMemo(() => {
    if (!Array.isArray(dispositions) || dispositions.length === 0) return [];
    if (!targetProjectId) return dispositions;
    const matched = dispositions.filter((d) => {
      const pid = d?.project_id || d?.campaign_id || "";
      return !pid || String(pid) === String(targetProjectId);
    });
    return matched.length > 0 ? matched : dispositions;
  }, [dispositions, targetProjectId]);

  useEffect(() => {
    if (!targetProjectId) {
      setFetchedDispositions([]);
      setFetchedForms([]);
      setFetchedCallFields([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const headers = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {};
        const query = new URLSearchParams({
          project_id: String(targetProjectId),
        }).toString();
        const res = await fetch(`/api/call-config?${query}`, {
          method: "GET",
          headers,
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok) {
          const dispList = Array.isArray(data?.dispositions)
            ? data.dispositions
            : Array.isArray(data?.data?.dispositions)
            ? data.data.dispositions
            : [];
          const formList = Array.isArray(data?.forms)
            ? data.forms
            : Array.isArray(data?.data?.forms)
            ? data.data.forms
            : [];
          const cfList = Array.isArray(data?.callFields)
            ? data.callFields
            : Array.isArray(data?.call_fields)
            ? data.call_fields
            : Array.isArray(data?.fields)
            ? data.fields
            : [];
          setFetchedDispositions(dispList);
          setFetchedForms(formList);
          setFetchedCallFields(cfList);
        }
      } catch {
        if (!cancelled) {
          setFetchedDispositions([]);
          setFetchedForms([]);
          setFetchedCallFields([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetProjectId, session?.access_token]);

  useEffect(() => {
    if (!targetProjectId && !effectiveTenantId) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {};
        const params = new URLSearchParams();
        if (targetProjectId) {
          params.set("project_id", String(targetProjectId));
          params.set("campaign_id", String(targetProjectId));
        }
        if (effectiveTenantId) {
          params.set("tenant_id", String(effectiveTenantId));
        }
        const qs = params.toString();
        const [waRes, smsRes, emailRes] = await Promise.all([
          safeJsonFetch(`/api/whatsapp-templates?${qs}`, {
            headers,
            cache: "no-store",
          }).catch(() => null),
          safeJsonFetch(`/api/sms-templates?${qs}`, {
            headers,
            cache: "no-store",
          }).catch(() => null),
          safeJsonFetch(`/api/email-templates?${qs}`, {
            headers,
            cache: "no-store",
          }).catch(() => null),
        ]);
        if (cancelled) return;

        const waItems =
          waRes?.data?.templates ||
          waRes?.data?.whatsapp_templates ||
          waRes?.data?.data ||
          [];
        const smsItems =
          smsRes?.data?.templates ||
          smsRes?.data?.sms_templates ||
          smsRes?.data?.data ||
          [];
        const emailItems =
          emailRes?.data?.templates ||
          emailRes?.data?.email_templates ||
          emailRes?.data?.data ||
          [];

        if (Array.isArray(waItems) && waItems.length > 0) setWaTemplateList(waItems);
        if (Array.isArray(smsItems) && smsItems.length > 0)
          setSmsTemplateList(smsItems);
        if (Array.isArray(emailItems) && emailItems.length > 0)
          setEmailTemplateList(emailItems);
      } catch {
        // non-blocking
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetProjectId, effectiveTenantId, session?.access_token]);

  const campaignDispositions = useMemo(() => {
    const combined = [
      ...scopedPropDispositions,
      ...(fetchedDispositions || []),
    ];
    return normalizeDispositionItems(combined);
  }, [scopedPropDispositions, fetchedDispositions]);

  const effectiveForms = useMemo(() => {
    if (Array.isArray(forms) && forms.length > 0) {
      if (!targetProjectId) return forms;
      const scoped = forms.filter(
        (fm) =>
          !fm?.project_id || String(fm.project_id) === String(targetProjectId)
      );
      return scoped.length > 0 ? scoped : forms;
    }
    return fetchedForms || [];
  }, [forms, fetchedForms, targetProjectId]);

  const effectiveCallFields = useMemo(() => {
    if (Array.isArray(callFields) && callFields.length > 0) {
      return callFields;
    }
    return fetchedCallFields || [];
  }, [callFields, fetchedCallFields]);

  const displayedCustomFields = useMemo(() => {
    const list = effectiveCallFields || [];
    if (!targetProjectId) {
      return list.filter((cf) => cf?.is_displayed !== false);
    }
    const scoped = list.filter(
      (cf) => !cf.project_id || String(cf.project_id) === String(targetProjectId)
    );
    return (scoped.length > 0 ? scoped : list).filter(
      (cf) => cf?.is_displayed !== false
    );
  }, [effectiveCallFields, targetProjectId]);

  useEffect(() => {
    if (!lead) return;
    const key = `${lead.id || ""}:${targetProjectId}`;
    if (key && hydratedKeyRef.current === key) return;
    hydratedKeyRef.current = key;

    const existingCustom = getCustomFields(lead);
    const savedFormData = getSavedFormDataMap(lead);
    const secList = Array.isArray(existingCustom?.secondary_phones)
      ? existingCustom.secondary_phones.filter(Boolean)
      : existingCustom?.secondary_phone
      ? [existingCustom.secondary_phone]
      : [];

    const nextFieldEdits = {};
    for (const cf of effectiveCallFields || []) {
      if (cf?.field_key) {
        nextFieldEdits[cf.field_key] = getLeadFieldValue(lead, cf.field_key);
      }
    }

    setProspectDetailsOpen(false);
    setLeadNameVal(lead.name || "");
    setEditingName(false);
    setPrimaryPhoneVal(lead.phone || "");
    setEditingPrimaryPhone(false);
    setSecondaryNumbers(secList);
    setAddingSecondaryPhone(false);
    setNewSecondaryPhoneInput("");
    setCallPlacedForLead(false);
    callTimer.reset();
    setCallTargetPhone(lead.phone || "");
    setComposerState(null);
    setCustomFieldEdits(nextFieldEdits);
    setEditingFieldKeys({});
    setExpandedHistoryIds({});

    const matchedDispObj =
      campaignDispositions.find(
        (d) =>
          String(d.name || "").toLowerCase() ===
          String(lead.disposition || "").toLowerCase()
      ) || null;
    const initialDisp = matchedDispObj ? matchedDispObj.name : "";
    setSelectedDisposition(initialDisp);

    const savedSec = String(getSecondaryDisposition(lead) || "");
    const availableSec = extractSecondaryOptions(matchedDispObj);
    const initialSecondary = availableSec.includes(savedSec)
      ? savedSec
      : availableSec[0] || "";
    setSelectedSecondaryDisposition(initialSecondary);

    const needsFu = dispositionNeedsFollowUp(
      matchedDispObj,
      initialDisp,
      initialSecondary
    );
    const existingFuInput = lead.follow_up_at
      ? toLocalDateTimeInputValue(lead.follow_up_at)
      : "";
    const nowInput = toLocalDateTimeInputValue(Date.now());
    if (needsFu) {
      setFollowUpDateTime(
        existingFuInput && existingFuInput >= nowInput ? existingFuInput : nowInput
      );
    } else {
      setFollowUpDateTime(existingFuInput || "");
    }

    setRemark(String(getLeadFieldValue(lead, "remark") || lead.notes || ""));
    setDynamicFormValues(savedFormData);
    setCallValidationError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead?.id, targetProjectId, campaignDispositions.length]);

  const selectedDispositionObj = useMemo(() => {
    return (
      campaignDispositions.find(
        (d) =>
          d.name.toLowerCase() === String(selectedDisposition || "").toLowerCase()
      ) || null
    );
  }, [campaignDispositions, selectedDisposition]);

  const secondaryDispositionOptions = useMemo(() => {
    return extractSecondaryOptions(selectedDispositionObj);
  }, [selectedDispositionObj]);

  const showFollowUpField = useMemo(() => {
    if (!selectedDisposition) return false;
    return dispositionNeedsFollowUp(
      selectedDispositionObj,
      selectedDisposition,
      selectedSecondaryDisposition
    );
  }, [selectedDisposition, selectedDispositionObj, selectedSecondaryDisposition]);

  const matchedForms = useMemo(() => {
    if (!selectedDisposition) return [];
    const targetLower = String(selectedDisposition).trim().toLowerCase();
    return (effectiveForms || []).filter((fm) => {
      const linked = Array.isArray(fm.linked_dispositions)
        ? fm.linked_dispositions
        : [];
      return linked.some(
        (item) => String(item || "").trim().toLowerCase() === targetLower
      );
    });
  }, [effectiveForms, selectedDisposition]);

  const enrichedLead = useMemo(() => {
    const existingCustom = getCustomFields(lead);
    const cleanedFormData = Object.fromEntries(
      Object.entries(dynamicFormValues || {}).filter(
        ([k, v]) =>
          Boolean(k) &&
          v !== undefined &&
          v !== null &&
          String(v).trim() !== ""
      )
    );
    return {
      ...lead,
      name: leadNameVal || lead?.name || "",
      phone: primaryPhoneVal || lead?.phone || "",
      custom_fields: {
        ...existingCustom,
        ...customFieldEdits,
        ...cleanedFormData,
        call_form_data: {
          ...(existingCustom?.call_form_data || {}),
          ...cleanedFormData,
        },
      },
    };
  }, [lead, leadNameVal, primaryPhoneVal, customFieldEdits, dynamicFormValues]);

  const agentDisplayName =
    profile?.full_name || profile?.name || session?.user?.email || "";

  const mergeTokens = useMemo(() => {
    const existingCustom = getCustomFields(enrichedLead);
    return {
      customer_name: enrichedLead?.name || "Customer",
      name: enrichedLead?.name || "Customer",
      phone: callTargetPhone || primaryPhoneVal || enrichedLead?.phone || "",
      email: enrichedLead?.email || "",
      campaign_name: campaign?.name || "Campaign",
      campaign: campaign?.name || "Campaign",
      agent_name: agentDisplayName || "Agent",
      disposition: selectedDisposition || enrichedLead?.disposition || "",
      secondary_disposition: selectedSecondaryDisposition || "",
      follow_up_at: followUpDateTime || enrichedLead?.follow_up_at || "",
      remark: remark || enrichedLead?.notes || "",
      ...(typeof existingCustom === "object"
        ? Object.fromEntries(
            Object.entries(existingCustom).filter(
              ([, v]) => typeof v === "string" || typeof v === "number"
            )
          )
        : {}),
    };
  }, [
    enrichedLead,
    callTargetPhone,
    primaryPhoneVal,
    campaign?.name,
    agentDisplayName,
    selectedDisposition,
    selectedSecondaryDisposition,
    followUpDateTime,
    remark,
  ]);

  if (!lead) return null;

  function toggleChannelComposer(channel, phoneForRow, rowKey) {
    setComposerState((prev) =>
      prev && prev.channel === channel && prev.key === rowKey
        ? null
        : { channel, phone: phoneForRow, key: rowKey }
    );
  }

  function renderTemplatePickerButtons(phoneForRow, rowKey) {
    const buttons = [
      {
        channel: "whatsapp",
        label: "WhatsApp",
        bg: "#f0fdf4",
        border: "#86efac",
        color: "#166534",
      },
      {
        channel: "sms",
        label: "SMS",
        bg: "#eff6ff",
        border: "#93c5fd",
        color: "#1e40af",
      },
      {
        channel: "email",
        label: "Email",
        bg: "#f5f3ff",
        border: "#c4b5fd",
        color: "#5b21b6",
      },
    ];

    const activeForRow =
      composerState && composerState.key === rowKey ? composerState : null;
    const templatesForActive =
      activeForRow?.channel === "whatsapp"
        ? waTemplateList
        : activeForRow?.channel === "sms"
        ? smsTemplateList
        : emailTemplateList;

    return (
      <div className="cw-stack-6">
        <div
          className="cw-channels"
        >
          {buttons.map((b) => {
            const isSelected = activeForRow?.channel === b.channel;
            return (
              <button
                key={b.channel}
                type="button"
                onClick={() => toggleChannelComposer(b.channel, phoneForRow, rowKey)}
                className={`cw-channel${isSelected ? " is-selected" : ""}`}
                style={{ "--cw-c": b.color, "--cw-bd": b.border, "--cw-bg": b.bg }}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        {activeForRow && (
          <TemplateComposerPanel
            channel={activeForRow.channel}
            targetPhone={activeForRow.phone}
            targetEmail={enrichedLead?.email || ""}
            templates={templatesForActive}
            mergeTokens={{
              ...mergeTokens,
              phone: activeForRow.phone || mergeTokens.phone,
            }}
            hidePhoneNumbers={hidePhoneNumbers}
            onClose={() => setComposerState(null)}
            onNotify={onNotify}
          />
        )}
      </div>
    );
  }

  function handleDialPhone(phoneToDial, e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!phoneToDial) return;
    setCallTargetPhone(phoneToDial);
    setCallPlacedForLead(true);
    callTimer.start();
    const via = triggerTelephoneDialer(phoneToDial, { leadId: lead?.id, projectId: lead?.project_id });
    if (via !== "mobile") {
      onNotify?.(
        `Dialer ready for ${
          hidePhoneNumbers ? maskPhone(phoneToDial) : phoneToDial
        }.`
      );
    }
  }

  function handleAddSecondaryPhone(e) {
    e?.preventDefault?.();
    const trimmed = newSecondaryPhoneInput.trim();
    if (!trimmed) return;
    if (!secondaryNumbers.includes(trimmed)) {
      setSecondaryNumbers((prev) => [...prev, trimmed]);
    }
    setCallTargetPhone(trimmed);
    setNewSecondaryPhoneInput("");
    setAddingSecondaryPhone(false);
  }

  function applyQuickFollowUpOffset(hoursToAdd) {
    const target = new Date(Date.now() + hoursToAdd * 3600 * 1000);
    setFollowUpDateTime(toLocalDateTimeInputValue(target));
    setCallValidationError("");
  }

  async function handleSaveSingleLeadCall() {
    if (!lead) return;

    if (showFollowUpField && !followUpDateTime) {
      setCallValidationError(
        `Disposition "${selectedDisposition}" requires a follow-up date and time.`
      );
      return;
    }

    if (showFollowUpField && followUpDateTime) {
      const selectedFuMs = new Date(followUpDateTime).getTime();
      const earliestAllowedMs = new Date(
        toLocalDateTimeInputValue(Date.now())
      ).getTime();
      if (Number.isNaN(selectedFuMs) || selectedFuMs < earliestAllowedMs) {
        setCallValidationError(
          "Backdated follow-ups are not allowed. Select current time or a future time."
        );
        return;
      }
    }

    setCallValidationError("");
    setSavingCall(true);
    try {
      const effectiveFollowUpIso =
        showFollowUpField && followUpDateTime
          ? new Date(followUpDateTime).toISOString()
          : null;
      const isCloseDisp =
        String(selectedDisposition || "").trim().toLowerCase() === "close";
      const isFollowUpDisp =
        Boolean(effectiveFollowUpIso) ||
        String(selectedDisposition || "").toLowerCase().includes("follow") ||
        String(selectedDisposition || "").toLowerCase().includes("call back") ||
        String(selectedDisposition || "").toLowerCase().includes("callback");

      // A status linked to the disposition / secondary wins over the old rules.
      const linkedStatus = resolveLinkedStatus(
        selectedDispositionObj,
        selectedSecondaryDisposition
      );

      const nextStatus = linkedStatus
        ? linkedStatus
        : isCloseDisp
        ? "closed"
        : isFollowUpDisp
        ? "follow_up"
        : selectedDisposition
        ? "contacted"
        : lead.status || "contacted";

      const existingCustom = getCustomFields(lead);
      const existingHistory = historyForSave(lead, getInteractionHistory(lead));
      const cleanedFormData = Object.fromEntries(
        Object.entries(dynamicFormValues || {}).filter(
          ([k, v]) =>
            Boolean(k) &&
            v !== undefined &&
            v !== null &&
            String(v).trim() !== ""
        )
      );
      const activeFormNames = matchedForms.map((f) => f.name).filter(Boolean);

      const callDurationSec = callTimer.getElapsed();

      const newEntry = {
        id: `call-${Date.now()}`,
        timestamp: new Date().toISOString(),
        disposition: selectedDisposition || lead.disposition || "—",
        secondary_disposition: selectedSecondaryDisposition || "",
        sub_disposition: selectedSecondaryDisposition || "",
        comment: remark.trim() || "—",
        duration:
          callDurationSec > 0
            ? `${callDurationSec}s`
            : existingCustom.call_duration || "—",
        phone_dialed: callTargetPhone || primaryPhoneVal || lead.phone || "",
        form_data:
          Object.keys(cleanedFormData).length > 0 ? cleanedFormData : undefined,
      };

      const mergedCustom = {
        ...existingCustom,
        ...customFieldEdits,
        secondary_phones: secondaryNumbers,
        secondary_disposition: selectedSecondaryDisposition || "",
        sub_disposition: selectedSecondaryDisposition || "",
        ...(remark.trim() ? { remark: remark.trim() } : {}),
        ...(Object.keys(cleanedFormData).length > 0
          ? {
              call_form_data: {
                ...(existingCustom.call_form_data || {}),
                ...cleanedFormData,
              },
              form_responses: {
                ...(existingCustom.form_responses || {}),
                ...cleanedFormData,
              },
              ...(activeFormNames.length > 0
                ? { form_name: activeFormNames.join(", ") }
                : {}),
              ...cleanedFormData,
            }
          : {}),
        call_history: [newEntry, ...existingHistory],
      };

      const patchPayload = {
        name: leadNameVal.trim() || lead.name,
        phone: canEditPrimaryPhone
          ? primaryPhoneVal.trim() || lead.phone
          : lead.phone,
        status: nextStatus,
        disposition: selectedDisposition || lead.disposition || null,
        secondary_disposition: selectedSecondaryDisposition || null,
        sub_disposition: selectedSecondaryDisposition || null,
        follow_up_at: effectiveFollowUpIso,
        last_called_at: new Date().toISOString(),
        notes: remark.trim() || lead.notes || null,
        ...(mergedCustom.amount !== undefined ? { amount: mergedCustom.amount } : {}),
        ...(mergedCustom.serial_number !== undefined
          ? { serial_number: mergedCustom.serial_number }
          : {}),
        custom_fields: mergedCustom,
      };

      // The call log is saved by the same request as the lead (one round trip).
      const callLogPayload = {
        project_id: lead.project_id || null,
        phone: callTargetPhone || primaryPhoneVal || lead.phone,
        status: callStatusFromDisposition(
          selectedDisposition,
          selectedDispositionObj,
          selectedSecondaryDisposition
        ),
        disposition: selectedDisposition || null,
        notes: remark.trim() || null,
        duration_seconds: callDurationSec,
        // opened from the incoming-call card: link to that exact phone call, no duplicate row
        ...(peekIncomingCallId(lead.id) ? { android_call_id: peekIncomingCallId(lead.id) } : {}),
      };

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/leads", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            id: lead.id,
            lead_ids: [lead.id],
            ...patchPayload,
            call_log: callLogPayload,
            ...(profile?.role === "super_admin" && selectedTenantScope
              ? { tenant_id: selectedTenantScope }
              : {}),
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to save call details.");
          return;
        }
        clearIncomingCallContext();
      }

      hydratedKeyRef.current = "";
      onPatchLeads?.([lead.id], patchPayload);
      onNotify?.(
        `Saved call details for ${
          patchPayload.name ||
          (hidePhoneNumbers ? maskPhone(patchPayload.phone) : patchPayload.phone)
        }.`
      );
      onClose?.();
      // PERF: local state is already patched; refresh in the background.
      Promise.resolve(onReload?.()).catch(() => {});
    } finally {
      setSavingCall(false);
    }
  }

  const existingCustom = getCustomFields(lead);
  const savedFormData = getSavedFormDataMap(lead);
  const allHistory = getInteractionHistory(lead);
  const latestThreeHistory = showAllHistory ? allHistory : allHistory.slice(0, 3);
  const uploadTypeText = getUploadTypeLabel(lead);
  const createdAtText = formatCreatedDateTime(lead);
  const activeFollowUpLabel = formatFollowUpLabel(lead);

  return (
    <section className="cw-stack-14">
      <MobilePhoneCallModal
        callInfo={mobileCallModalInfo}
        hidePhoneNumbers={hidePhoneNumbers}
        onClose={() => setMobileCallModalInfo(null)}
        onNotify={onNotify}
      />

      <div
        className="cw-bar"
      >
        <div>
          Single Lead Calling ·{" "}
          <strong>
            {leadNameVal ||
              lead.name ||
              (hidePhoneNumbers ? maskPhone(lead.phone) : lead.phone)}
          </strong>
        </div>
        <button
          type="button"
          onClick={() => {
            hydratedKeyRef.current = "";
            onClose?.();
          }}
          className="cw-btn-ghost-lg"
        >
          ← Back to Filtered Prospects
        </button>
      </div>

      <div
        className="cw-card"
      >
        <div
          className="cw-head"
        >
          <div className="cw-stack-4">
            <h3 className="cw-name">
              {leadNameVal || lead.name || "Unnamed Prospect"}
            </h3>
            {activeFollowUpLabel && (
              <div className="cw-warn">
                Follow-up scheduled for: {activeFollowUpLabel}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setProspectDetailsOpen((prev) => !prev)}
            className={`cw-btn-details${prospectDetailsOpen ? " is-open" : ""}`}
          >
            {prospectDetailsOpen ? "Hide Prospect Details ▲" : "Show Prospect Details ▼"}
          </button>
        </div>

        {prospectDetailsOpen && (
          <details
            className="cw-details"
          >
            <summary
              className="cw-details-head"
            >
              Prospect details
            </summary>

            <div className="cw-details-body">
              <div
                className="cw-kv-mid"
              >
                <strong className="cw-key">Name</strong>
                {editingName ? (
                  <div
                    className="cw-inline"
                  >
                    <input
                      type="text"
                      value={leadNameVal}
                      onChange={(e) => setLeadNameVal(e.target.value)}
                      className="cw-input-md"
                    />
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="cw-btn-soft"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <div
                    className="cw-inline-10"
                  >
                    <span>{leadNameVal || "—"}</span>
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      className="cw-btn-mini"
                    >
                      edit
                    </button>
                  </div>
                )}
              </div>

              <div className="cw-kv">
                <strong className="cw-key">Source</strong>
                <span>{lead.source || "—"}</span>
              </div>

              <div className="cw-kv">
                <strong className="cw-key">Upload Type</strong>
                <span className="cw-value">{uploadTypeText}</span>
              </div>

              <div className="cw-kv">
                <strong className="cw-key">Created At</strong>
                <span>{createdAtText}</span>
              </div>

              <div className="cw-kv">
                <strong className="cw-key">Follow-Up Detail</strong>
                <span
                  className={`cw-due${activeFollowUpLabel ? " is-due" : ""}`}
                >
                  {activeFollowUpLabel ? `Follow-up on ${activeFollowUpLabel}` : "No follow-up set"}
                </span>
              </div>

              <div
                className="cw-section"
              >
                <div className="cw-sub">
                  Custom Fields
                </div>

                {displayedCustomFields.map((cf) => {
                  const key = cf.field_key;
                  const editable = cf.is_editable !== false;
                  const isEditingThis = Boolean(editable && editingFieldKeys[key]);
                  const currentVal =
                    key in customFieldEdits
                      ? customFieldEdits[key]
                      : existingCustom[key] ?? "";
                  const isPhoneField =
                    key === "phone" ||
                    String(cf.label || "").toLowerCase().includes("phone");

                  return (
                    <div
                      key={cf.id || key}
                      className="cw-kv-mid"
                    >
                      <strong className="cw-key">{cf.label || key}</strong>

                      {isEditingThis && !(hidePhoneNumbers && isPhoneField) ? (
                        <div
                          className="cw-inline"
                        >
                          {cf.field_type === "select" ? (
                            <select
                              value={currentVal}
                              onChange={(e) =>
                                setCustomFieldEdits((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="cw-select"
                            >
                              <option value="">-- Select --</option>
                              {(cf.options || []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={
                                cf.field_type === "number"
                                  ? "number"
                                  : cf.field_type === "date"
                                  ? "date"
                                  : "text"
                              }
                              value={currentVal}
                              onChange={(e) =>
                                setCustomFieldEdits((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="cw-input-sm"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingFieldKeys((prev) => ({ ...prev, [key]: false }))
                            }
                            className="cw-btn-soft"
                          >
                            Done
                          </button>
                        </div>
                      ) : (
                        <div
                          className="cw-inline-10"
                        >
                          <span>
                            {currentVal !== ""
                              ? hidePhoneNumbers && isPhoneField
                                ? maskPhone(currentVal)
                                : String(currentVal)
                              : "N/A"}
                          </span>
                          {editable && !(hidePhoneNumbers && isPhoneField) && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingFieldKeys((prev) => ({ ...prev, [key]: true }))
                              }
                              className="cw-btn-mini"
                            >
                              edit
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {displayedCustomFields.length === 0 && (
                  <div className="cw-muted">
                    No custom fields configured for this campaign.
                  </div>
                )}

                {Object.keys(savedFormData).length > 0 && (
                  <details
                    className="cw-section-dashed"
                  >
                    <summary className="cw-sub-teal">
                      Saved Form Data
                      {existingCustom.form_name ? ` (${existingCustom.form_name})` : ""}
                    </summary>
                    {Object.entries(savedFormData).map(([fk, fv]) => (
                      <div
                        key={fk}
                        className="cw-kv"
                      >
                        <strong className="cw-key">{fk}</strong>
                        <span>
                          {hidePhoneNumbers && fk.toLowerCase().includes("phone")
                            ? maskPhone(fv)
                            : String(fv)}
                        </span>
                      </div>
                    ))}
                  </details>
                )}
              </div>
            </div>
          </details>
        )}

        <div className="cw-stack-8">
          <div
            className="cw-bar-plain"
          >
            <strong className="cw-title">Call</strong>
            <button
              type="button"
              onClick={() => setAddingSecondaryPhone((prev) => !prev)}
              className="cw-btn-soft-dark"
            >
              {addingSecondaryPhone ? "Close Secondary Number" : "+ Add Another Number"}
            </button>
          </div>

          <div
            className="cw-call-row"
          >
            {canEditPrimaryPhone && editingPrimaryPhone ? (
              <>
                <input
                  type="tel"
                  value={primaryPhoneVal}
                  onChange={(e) => {
                    setPrimaryPhoneVal(e.target.value);
                    setCallTargetPhone(e.target.value);
                  }}
                  className="cw-input-sm-2"
                />
                <button
                  type="button"
                  onClick={() => setEditingPrimaryPhone(false)}
                  className="cw-btn-soft"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <strong>
                  {primaryPhoneVal
                    ? hidePhoneNumbers
                      ? maskPhone(primaryPhoneVal)
                      : primaryPhoneVal
                    : "No primary number"}
                </strong>

                {primaryPhoneVal && (
                  <button
                    type="button"
                    onClick={(e) => handleDialPhone(primaryPhoneVal, e)}
                    className="cw-btn-call"
                  >
                    Call {hidePhoneNumbers ? maskPhone(primaryPhoneVal) : primaryPhoneVal}
                  </button>
                )}

                {renderTemplatePickerButtons(primaryPhoneVal, "primary")}

                {callPlacedForLead && callTargetPhone === primaryPhoneVal && (
                  <span className="cw-ok">
                    Dialed {hidePhoneNumbers ? maskPhone(primaryPhoneVal) : primaryPhoneVal} ({formatCallClock(callTimer.seconds)})
                  </span>
                )}

                {canEditPrimaryPhone && (
                  <button
                    type="button"
                    onClick={() => setEditingPrimaryPhone(true)}
                    className="cw-btn-mini-dark"
                  >
                    edit number
                  </button>
                )}
              </>
            )}
          </div>

          {secondaryNumbers.map((secNum, idx) => (
            <div
              key={`${secNum}-${idx}`}
              className="cw-call-row"
            >
              <span>
                <strong>{hidePhoneNumbers ? maskPhone(secNum) : secNum}</strong>{" "}
                <span className="cw-muted-sm">(Secondary)</span>
              </span>
              <button
                type="button"
                onClick={(e) => handleDialPhone(secNum, e)}
                className="cw-btn-call"
              >
                Call {hidePhoneNumbers ? maskPhone(secNum) : secNum}
              </button>
              {renderTemplatePickerButtons(secNum, `secondary-${idx}`)}
            </div>
          ))}

          {addingSecondaryPhone && (
            <div
              className="cw-row-mt"
            >
              <input
                type="tel"
                placeholder="Enter additional phone number..."
                value={newSecondaryPhoneInput}
                onChange={(e) => setNewSecondaryPhoneInput(e.target.value)}
                className="cw-input-alt"
              />
              <button
                type="button"
                onClick={handleAddSecondaryPhone}
                className="cw-btn-blue"
              >
                Add Number
              </button>
            </div>
          )}
        </div>

        <div className="cw-stack-8">
          <strong className="cw-title">Disposition</strong>
          {campaignDispositions.length > 0 ? (
            <div className="cw-radios">
              {campaignDispositions.map((disp) => (
                <label
                  key={disp.name}
                  className="cw-radio"
                >
                  <input
                    type="radio"
                    name="single_lead_disposition"
                    value={disp.name}
                    checked={selectedDisposition === disp.name}
                    onChange={(e) => {
                      const nextDisp = e.target.value;
                      setSelectedDisposition(nextDisp);
                      const nextObj = campaignDispositions.find(
                        (d) => d.name.toLowerCase() === nextDisp.toLowerCase()
                      );
                      const nextSecList = extractSecondaryOptions(nextObj);
                      setSelectedSecondaryDisposition(nextSecList[0] || "");
                      setCallValidationError("");
                      const needsFu = dispositionNeedsFollowUp(
                        nextObj,
                        nextDisp,
                        nextSecList[0] || ""
                      );
                      if (needsFu) {
                        const nowStr = toLocalDateTimeInputValue(Date.now());
                        setFollowUpDateTime((prev) =>
                          prev && prev >= nowStr ? prev : nowStr
                        );
                      }
                    }}
                  />
                  <span>{disp.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <div
              className="cw-alert"
            >
              No disposition configured for this campaign.
            </div>
          )}

          {secondaryDispositionOptions.length > 0 && (
            <label
              className="cw-outcome"
            >
              <span>Secondary Disposition ({selectedDisposition})</span>
              <select
                value={selectedSecondaryDisposition}
                onChange={(e) => {
                  const nextSec = e.target.value;
                  setSelectedSecondaryDisposition(nextSec);
                  setCallValidationError("");
                  if (dispositionNeedsFollowUp(selectedDispositionObj, selectedDisposition, nextSec)) {
                    const nowStr = toLocalDateTimeInputValue(Date.now());
                    setFollowUpDateTime((prev) =>
                      prev && prev >= nowStr ? prev : nowStr
                    );
                  }
                }}
                className="cw-select-lg"
              >
                {secondaryDispositionOptions.map((secOpt) => (
                  <option key={secOpt} value={secOpt}>
                    {secOpt}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {matchedForms.length > 0 && (
          <div
            className="cw-panel"
          >
            <strong className="cw-title">Form</strong>
            {matchedForms.map((fm) => (
              <div key={fm.id} className="cw-stack-8">
                <div className="cw-subhead">
                  {fm.name}
                </div>
                <div
                  className="cw-form-grid"
                >
                  {(fm.fields || []).map((ff) => {
                    const val = dynamicFormValues[ff.key] ?? "";
                    if (ff.field_type === "select") {
                      return (
                        <label key={ff.key} className="cw-label">
                          {ff.label}
                          <select
                            value={val}
                            onChange={(e) =>
                              setDynamicFormValues((prev) => ({
                                ...prev,
                                [ff.key]: e.target.value,
                              }))
                            }
                            className="cw-control"
                          >
                            <option value="">-- Select --</option>
                            {(ff.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    if (ff.field_type === "radio") {
                      return (
                        <div key={ff.key} className="cw-label">
                          <div>{ff.label}</div>
                          <div
                            className="cw-choices"
                          >
                            {(ff.options || []).map((opt) => (
                              <label
                                key={opt}
                                className="cw-choice"
                              >
                                <input
                                  type="radio"
                                  name={`single_form_${fm.id}_${ff.key}`}
                                  checked={val === opt}
                                  onChange={() =>
                                    setDynamicFormValues((prev) => ({
                                      ...prev,
                                      [ff.key]: opt,
                                    }))
                                  }
                                />{" "}
                                {opt}
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <label key={ff.key} className="cw-label">
                        {ff.label}
                        <input
                          type={
                            ff.field_type === "number"
                              ? "number"
                              : ff.field_type === "date"
                              ? "date"
                              : "text"
                          }
                          value={val}
                          onChange={(e) =>
                            setDynamicFormValues((prev) => ({
                              ...prev,
                              [ff.key]: e.target.value,
                            }))
                          }
                          className="cw-control-2"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          className="cw-split"
        >
          {showFollowUpField && (
            <div
              className={`cw-callback${callValidationError ? " is-invalid" : ""}`}
            >
              <label className="cw-label-2">
                Future Follow-Up Date &amp; Time * (Current or Future Only)
                <input
                  type="datetime-local"
                  min={minAllowedFollowUpInput}
                  value={followUpDateTime}
                  onChange={(e) => {
                    const picked = e.target.value;
                    const earliest = toLocalDateTimeInputValue(Date.now());
                    if (picked && picked < earliest) {
                      setFollowUpDateTime(earliest);
                      setCallValidationError(
                        "Cannot pick a past date/time. Reset to current time."
                      );
                      return;
                    }
                    setFollowUpDateTime(picked);
                    setCallValidationError("");
                  }}
                  className="cw-control-2"
                />
              </label>

              <div className="cw-chips">
                {[
                  { label: "+5m", hours: 5 / 60 },
                  { label: "+15m", hours: 15 / 60 },
                  { label: "+1h", hours: 1 },
                  { label: "+3h", hours: 3 },
                  { label: "+1d", hours: 24 },
                  { label: "+2d", hours: 48 },
                  { label: "+3d", hours: 72 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyQuickFollowUpOffset(preset.hours)}
                    className="cw-chip"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="cw-label-2">
            Remark
            <input
              type="text"
              placeholder="Enter call remark..."
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              className="cw-control-3"
            />
          </label>
        </div>

        <details className="cw-fold">
          <summary className="cw-title">History ({allHistory.length})</summary>
        <div className="cw-stack-6">
          <div
            className="cw-bar-plain"
          >
            <span className="cw-muted-sm">
              {allHistory.length} total interaction(s) · showing{" "}
              {showAllHistory ? "all" : `latest ${Math.min(3, allHistory.length)}`} (click to expand)
            </span>
            {allHistory.length > 3 && (
              <button type="button" className="cw-history-toggle" onClick={() => setShowAllHistory((v) => !v)}>
                {showAllHistory ? "Show latest 3" : `Show all ${allHistory.length} interactions`}
              </button>
            )}
          </div>

          {latestThreeHistory.length > 0 ? (
            <div className="cw-stack-6">
              {latestThreeHistory.map((item) => {
                const isOpen = Boolean(expandedHistoryIds[item.id]);
                const formattedDate = item.timestamp
                  ? new Date(item.timestamp).toLocaleString()
                  : "Recent interaction";
                return (
                  <div
                    key={item.id}
                    className="cw-history"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryIds((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="cw-history-toggle"
                    >
                      <span>
                        {formattedDate} · <strong>{item.disposition}</strong>
                        {item.secondaryDisposition ? ` (${item.secondaryDisposition})` : ""}
                        <CallSourceBadge source={item.source} direction={item.direction} call_outcome={item.call_outcome} call_direction={item.call_direction} call_status={item.call_status} />
                      </span>
                      <span>{isOpen ? "Hide details ▲" : "View details ▼"}</span>
                    </button>

                    {isOpen && (
                      <div
                        className="cw-history-body"
                      >
                        <div>
                          <strong>Disposition:</strong> {item.disposition || "—"}
                        </div>
                        {item.secondaryDisposition && (
                          <div>
                            <strong>Secondary Disposition:</strong> {item.secondaryDisposition}
                          </div>
                        )}
                        <div>
                          <strong>Comment / Remark:</strong> {item.comment || "—"}
                        </div>
                        <div>
                          <strong>Call Duration:</strong> {item.duration || "—"}
                        </div>
                        {item.details && (
                          <div>
                            <strong>Call Info:</strong> {item.details}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="cw-empty"
            >
              No previous call history for this prospect.
            </div>
          )}
        </div>

        </details>

        <LeadChatHistory leadId={lead?.id} />

        {callValidationError && (
          <div
            role="alert"
            className="cw-error"
          >
            {callValidationError}
          </div>
        )}

        <div
          className="cw-actions"
        >
          <button
            type="button"
            disabled={savingCall}
            onClick={handleSaveSingleLeadCall}
            className="cw-btn-save"
          >
            {savingCall ? "Saving..." : "Save"}
          </button>

          <button
            type="button"
            disabled={savingCall}
            onClick={() => {
              hydratedKeyRef.current = "";
              onClose?.();
            }}
            className="cw-btn-cancel"
          >
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
