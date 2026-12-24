"use client";

import ContactActions from "@/app/components/ContactActions";
import { mergeCallHistory, historyForSave } from "@/lib/mergeHistory";
import { resolveFollowUp, resolveLinkedStatus } from "@/lib/dispositionConfig";
import CallingPage from "@/app/components/calling/CallingPage";
import { getUploadTypeLabel } from "@/app/components/campaign/pending-calls/queueSelectors";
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
  // Set by Follow-Ups, which reuses this screen
  backLabel = "← Back to Filtered Prospects",
  barExtra = null,
  followUpMode = false,
  hideComments = false,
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
    const activeForRow =
      composerState && composerState.key === rowKey ? composerState : null;
    return (
      <ContactActions
        phone={phoneForRow}
        shownPhone={hidePhoneNumbers ? maskPhone(phoneForRow) : phoneForRow}
        onCall={(e) => handleDialPhone(phoneForRow, e)}
        calling={callPlacedForLead && callTargetPhone === phoneForRow}
        seconds={callTimer.seconds}
        active={activeForRow?.channel}
        onToggle={(channel) => toggleChannelComposer(channel, phoneForRow, rowKey)}
        composer={activeForRow && {
          channel: activeForRow.channel, phone: activeForRow.phone, email: enrichedLead?.email || "", hidePhone: hidePhoneNumbers,
          waTemplates: waTemplateList, smsTemplates: smsTemplateList, emailTemplates: emailTemplateList,
          mergeTokens: { ...mergeTokens, phone: activeForRow.phone },
          onClose: () => setComposerState(null), onNotify, source: "prospect_workspace",
        }}
      />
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

  async function handleSaveSingleLeadCall(markCompleted = false) {
    if (!lead) return;

    if (!markCompleted && showFollowUpField && !followUpDateTime) {
      setCallValidationError(
        `Disposition "${selectedDisposition}" requires a follow-up date and time.`
      );
      return;
    }

    if (!markCompleted && showFollowUpField && followUpDateTime) {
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
      // Saving a follow-up without choosing a disposition keeps its schedule.
      const effectiveFollowUpIso = markCompleted
        ? null
        : showFollowUpField && followUpDateTime
        ? new Date(followUpDateTime).toISOString()
        : followUpMode && !selectedDisposition
        ? lead.follow_up_at || null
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

      const nextStatus = markCompleted
        ? "completed"
        : linkedStatus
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
  const uploadTypeText = getUploadTypeLabel(lead);
  const createdAtText = formatCreatedDateTime(lead);
  const activeFollowUpLabel = formatFollowUpLabel(lead);

  function pickDisposition(nextDisp) {
    setSelectedDisposition(nextDisp);
    const nextObj = campaignDispositions.find((d) => d.name.toLowerCase() === nextDisp.toLowerCase());
    const nextSec = extractSecondaryOptions(nextObj)[0] || "";
    setSelectedSecondaryDisposition(nextSec);
    setCallValidationError("");
    if (dispositionNeedsFollowUp(nextObj, nextDisp, nextSec)) {
      const nowStr = toLocalDateTimeInputValue(Date.now());
      setFollowUpDateTime((prev) => (prev && prev >= nowStr ? prev : nowStr));
    }
  }

  function pickSecondary(nextSec) {
    setSelectedSecondaryDisposition(nextSec);
    setCallValidationError("");
    if (dispositionNeedsFollowUp(selectedDispositionObj, selectedDisposition, nextSec)) {
      const nowStr = toLocalDateTimeInputValue(Date.now());
      setFollowUpDateTime((prev) => (prev && prev >= nowStr ? prev : nowStr));
    }
  }

  function pickFollowUp(picked) {
    const earliest = toLocalDateTimeInputValue(Date.now());
    if (picked && picked < earliest) {
      setFollowUpDateTime(earliest);
      setCallValidationError("Cannot pick a past date/time. Reset to current time.");
      return;
    }
    setFollowUpDateTime(picked);
    setCallValidationError("");
  }

  function closeWorkspace() {
    hydratedKeyRef.current = "";
    onClose?.();
  }

  return (
    <>
      <MobilePhoneCallModal
        callInfo={mobileCallModalInfo}
        hidePhoneNumbers={hidePhoneNumbers}
        onClose={() => setMobileCallModalInfo(null)}
        onNotify={onNotify}
      />
      <CallingPage
        leadId={lead.id}
        busy={savingCall}
        barInfo={<>Single Lead Calling · <strong>{leadNameVal || lead.name || (hidePhoneNumbers ? maskPhone(lead.phone) : lead.phone)}</strong>{barExtra}</>}
        backLabel={backLabel}
        onBack={closeWorkspace}
        title={leadNameVal || lead.name || "Unnamed Prospect"}
        nameValue={leadNameVal}
        editingName={editingName}
        onNameChange={setLeadNameVal}
        onEditName={setEditingName}
        followUpLabel={activeFollowUpLabel}
        detailsOpen={prospectDetailsOpen}
        onToggleDetails={() => setProspectDetailsOpen((v) => !v)}
        detailRows={[["Source", lead.source || "—"], ["Upload Type", uploadTypeText], ["Created At", createdAtText]]}
        fields={displayedCustomFields}
        getFieldValue={(key) => existingCustom[key] ?? ""}
        fieldEdits={customFieldEdits}
        editingKeys={editingFieldKeys}
        onFieldChange={(key, val) => setCustomFieldEdits((prev) => ({ ...prev, [key]: val }))}
        onEditField={(key, open) => setEditingFieldKeys((prev) => ({ ...prev, [key]: open }))}
        savedForm={savedFormData}
        savedFormName={existingCustom.form_name}
        hidePhone={hidePhoneNumbers}
        mask={maskPhone}
        primaryPhone={primaryPhoneVal}
        canEditPhone={canEditPrimaryPhone}
        editingPhone={editingPrimaryPhone}
        onPhoneChange={(v) => { setPrimaryPhoneVal(v); setCallTargetPhone(v); }}
        onEditPhone={setEditingPrimaryPhone}
        renderContact={renderTemplatePickerButtons}
        extraNumbers={secondaryNumbers}
        addingNumber={addingSecondaryPhone}
        onToggleAddNumber={() => setAddingSecondaryPhone((v) => !v)}
        newNumber={newSecondaryPhoneInput}
        onNewNumberChange={setNewSecondaryPhoneInput}
        onAddNumber={handleAddSecondaryPhone}
        radioName="single_lead_disposition"
        dispositions={campaignDispositions}
        disposition={selectedDisposition}
        onDisposition={pickDisposition}
        secondaryOptions={secondaryDispositionOptions}
        secondary={selectedSecondaryDisposition}
        onSecondary={pickSecondary}
        forms={matchedForms}
        formValues={dynamicFormValues}
        onFormValue={(key, val) => setDynamicFormValues((prev) => ({ ...prev, [key]: val }))}
        showFollowUp={showFollowUpField}
        followUp={followUpDateTime}
        minFollowUp={minAllowedFollowUpInput}
        onFollowUp={pickFollowUp}
        onQuickFollowUp={applyQuickFollowUpOffset}
        remark={remark}
        onRemark={setRemark}
        history={hideComments ? allHistory.map((h) => ({ ...h, comment: "Hidden" })) : allHistory}
        expandedIds={expandedHistoryIds}
        onToggleHistory={(id) => setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }))}
        error={callValidationError}
        actions={
          <>
            <button type="button" disabled={savingCall} onClick={() => handleSaveSingleLeadCall()} className="cw-btn-save">
              {savingCall ? "Saving..." : "Save"}
            </button>
            {followUpMode && (
              <button type="button" disabled={savingCall} onClick={() => handleSaveSingleLeadCall(true)} className="cw-btn-save">
                Save &amp; Mark Completed
              </button>
            )}
            <button type="button" disabled={savingCall} onClick={closeWorkspace} className="cw-btn-cancel">
              Cancel
            </button>
          </>
        }
      />
    </>
  );
}
