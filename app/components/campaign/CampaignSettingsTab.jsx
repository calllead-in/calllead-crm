"use client";

import HeaderIcon from "@/app/components/HeaderIcon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { canUserManageCampaignSettings } from "@/lib/hierarchy";
import dynamic from "next/dynamic";
import DispositionsSection from "./settings/DispositionsSection";
import StatusesSection from "./settings/StatusesSection";
import useCampaignStatuses from "@/lib/useCampaignStatuses";
import {
  buildAuthHeaders,
  buildTemplateAuthHeaders,
  buildTemplateVariables,
  getTemplateProjectId,
  tenantPayloadExtra,
  toKey,
} from "./settings/settingsHelpers";

const SectionSkeleton = () => <div className="ss-skel" aria-hidden="true" />;
const CampaignWhatsAppTemplatesTab = dynamic(
  () => import("@/app/components/whatsapp/CampaignWhatsAppTemplatesTab"),
  { loading: SectionSkeleton }
);
const CampaignFieldsSection = dynamic(() => import("./settings/CampaignFieldsSection"), { loading: SectionSkeleton });
const DispositionFormsSection = dynamic(() => import("./settings/DispositionFormsSection"), { loading: SectionSkeleton });
const SmsTemplatesSection = dynamic(() => import("./settings/SmsTemplatesSection"), { loading: SectionSkeleton });
const EmailTemplatesSection = dynamic(() => import("./settings/EmailTemplatesSection"), { loading: SectionSkeleton });

const SETTINGS_SECTIONS = [
  { id: "all", label: "All Settings" },
  { id: "status", label: "Lead Status" },
  { id: "disposition", label: "Disposition" },
  { id: "fields", label: "Campaign Field" },
  { id: "forms", label: "Create Form" },
  { id: "whatsapp", label: "WhatsApp Templates" },
  { id: "sms", label: "SMS Templates" },
  { id: "email", label: "Email Templates" },
];

function resolveCampaignDescription(campaignObj) {
  if (!campaignObj || typeof campaignObj !== "object") return "";
  const raw =
    campaignObj.description ??
    campaignObj.notes ??
    campaignObj.note ??
    campaignObj.campaign_description ??
    "";
  return typeof raw === "string" ? raw : "";
}

function mergePreserveExisting(existing = [], incoming = [], projectId = "") {
  const map = new Map();
  (Array.isArray(existing) ? existing : []).forEach((item, idx) => {
    if (!item) return;
    const key =
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ""
        ? `id:${String(item.id)}`
        : `idx:${String(item.name || item.label || item.field_key || item.key || idx)}`;
    map.set(key, item);
  });

  (Array.isArray(incoming) ? incoming : []).forEach((item, idx) => {
    if (!item) return;
    if (projectId) {
      const pid =
        item.project_id || item.campaign_id || item.projectId || item.campaignId || "";
      if (pid && String(pid) !== String(projectId)) return;
    }
    const idKey =
      item.id !== undefined && item.id !== null && String(item.id).trim() !== ""
        ? `id:${String(item.id)}`
        : null;
    const nameKey = `name:${String(
      item.name || item.label || item.field_key || item.key || ""
    )
      .trim()
      .toLowerCase()}::${String(item.subject || "").trim().toLowerCase()}`;

    if (idKey && map.has(idKey)) {
      map.set(idKey, { ...map.get(idKey), ...item });
      return;
    }

    let matchedExistingKey = null;
    if (nameKey !== "name::") {
      for (const [k, existingItem] of map.entries()) {
        const existingNameKey = `name:${String(
          existingItem?.name ||
            existingItem?.label ||
            existingItem?.field_key ||
            existingItem?.key ||
            ""
        )
          .trim()
          .toLowerCase()}::${String(existingItem?.subject || "").trim().toLowerCase()}`;
        if (existingNameKey === nameKey) {
          matchedExistingKey = k;
          break;
        }
      }
    }

    if (matchedExistingKey) {
      const prevItem = map.get(matchedExistingKey);
      const merged = { ...prevItem, ...item };
      if (prevItem?.id && !item?.id) merged.id = prevItem.id;
      map.delete(matchedExistingKey);
      map.set(idKey || matchedExistingKey, merged);
    } else {
      map.set(idKey || `${nameKey}::${idx}`, item);
    }
  });

  return Array.from(map.values());
}

export default function CampaignSettingsTab(props) {
  const {
    session,
    profile,
    selectedTenantScope,
    campaign,
    project,
    teamUsers = [],
    campaignUsers = [],
    callFields = [],
    customFields = [],
    dispositions = [],
    forms = [],
    smsTemplates = [],
    emailTemplates = [],
    whatsappTemplatesCount,
    canManageCampaign,
    onReloadAll,
    onNotify,
    onPatchCampaign,
    onUpdateCampaignConfig,
    onSmsTemplatesChange,
    onEmailTemplatesChange,
    globalMode = false,
  } = props;

  const currentCampaign = campaign || project || null;
  const campaignId = currentCampaign?.id ? String(currentCampaign.id) : "";
  const {
    statuses: campaignStatuses,
    usingDefaults: statusesUsingDefaults,
    tableMissing: statusesTableMissing,
    reload: reloadStatuses,
  } = useCampaignStatuses(session?.access_token || "", campaignId);
  const effectiveTenantId = String(
    selectedTenantScope ||
      currentCampaign?.tenant_id ||
      profile?.tenant_id ||
      ""
  ).trim();

  const latestPropsRef = useRef({
    session,
    profile,
    selectedTenantScope,
    currentCampaign,
    effectiveTenantId,
    onUpdateCampaignConfig,
    onSmsTemplatesChange,
    onEmailTemplatesChange,
  });
  latestPropsRef.current = {
    session,
    profile,
    selectedTenantScope,
    currentCampaign,
    effectiveTenantId,
    onUpdateCampaignConfig,
    onSmsTemplatesChange,
    onEmailTemplatesChange,
  };

  const incomingFields =
    Array.isArray(callFields) && callFields.length > 0
      ? callFields
      : customFields;

  const effectiveCanManage = useMemo(
    () =>
      canUserManageCampaignSettings({
        profile,
        campaign: currentCampaign,
        teamUsers,
        campaignUsers,
        fallbackCanManage: canManageCampaign,
      }),
    [profile, currentCampaign, teamUsers, campaignUsers, canManageCampaign]
  );

  const [activeSection, setActiveSection] = useState("all");
  const [savingHidePhone, setSavingHidePhone] = useState(false);

  const persistedDescription = useMemo(
    () => resolveCampaignDescription(currentCampaign),
    [currentCampaign]
  );
  const [descriptionDraft, setDescriptionDraft] = useState(() =>
    resolveCampaignDescription(campaign || project || null)
  );
  const [editingDescription, setEditingDescription] = useState(false);
  const [savingDescription, setSavingDescription] = useState(false);

  useEffect(() => {
    setDescriptionDraft(persistedDescription);
    setEditingDescription(false);
  }, [campaignId, persistedDescription]);

  const [whatsappCount, setWhatsappCount] = useState(
    typeof whatsappTemplatesCount === "number" ? whatsappTemplatesCount : 0
  );

  useEffect(() => {
    setWhatsappCount(
      typeof whatsappTemplatesCount === "number" ? whatsappTemplatesCount : 0
    );
  }, [whatsappTemplatesCount, campaignId]);

  const [fetchedDispositions, setFetchedDispositions] = useState([]);
  const [fetchedCallFields, setFetchedCallFields] = useState([]);
  const [fetchedForms, setFetchedForms] = useState([]);
  const [loadingCampaignData, setLoadingCampaignData] = useState(false);

  const [localSmsTemplates, setLocalSmsTemplates] = useState(() =>
    Array.isArray(smsTemplates) ? smsTemplates : []
  );
  const [localEmailTemplates, setLocalEmailTemplates] = useState(() =>
    Array.isArray(emailTemplates) ? emailTemplates : []
  );

  const loadedForCampaignRef = useRef("");

  useEffect(() => {
    setFetchedDispositions([]);
    setFetchedCallFields([]);
    setFetchedForms([]);
    setLocalSmsTemplates(Array.isArray(smsTemplates) ? smsTemplates : []);
    setLocalEmailTemplates(Array.isArray(emailTemplates) ? emailTemplates : []);
    loadedForCampaignRef.current = "";
  }, [campaignId]);

  useEffect(() => {
    if (Array.isArray(smsTemplates) && smsTemplates.length > 0) {
      setLocalSmsTemplates((prev) =>
        mergePreserveExisting(prev, smsTemplates, campaignId)
      );
    }
  }, [smsTemplates, campaignId]);

  useEffect(() => {
    if (Array.isArray(emailTemplates) && emailTemplates.length > 0) {
      setLocalEmailTemplates((prev) =>
        mergePreserveExisting(prev, emailTemplates, campaignId)
      );
    }
  }, [emailTemplates, campaignId]);

  const syncAllCampaignConfigFromApi = useCallback(
    async ({ force = false } = {}) => {
      if (!campaignId) return;
      const snap = latestPropsRef.current;
      setLoadingCampaignData(true);
      try {
        const params = new URLSearchParams({
          project_id: campaignId,
          campaign_id: campaignId,
        });
        if (snap.effectiveTenantId) {
          params.set("tenant_id", snap.effectiveTenantId);
        }

        const headers = buildTemplateAuthHeaders({
          session: snap.session,
          profile: snap.profile,
          selectedTenantScope: snap.selectedTenantScope,
          campaign: snap.currentCampaign,
        });

        const [cfgRes, smsRes, emailRes] = await Promise.all([
          safeJsonFetch(`/api/call-config?${params.toString()}`, {
            method: "GET",
            headers,
            cache: "no-store",
          }),
          safeJsonFetch(`/api/sms-templates?${params.toString()}`, {
            method: "GET",
            headers,
            cache: "no-store",
          }),
          safeJsonFetch(`/api/email-templates?${params.toString()}`, {
            method: "GET",
            headers,
            cache: "no-store",
          }),
        ]);

        if (cfgRes?.ok && cfgRes.data) {
          const nextDisps = Array.isArray(cfgRes.data.dispositions)
            ? cfgRes.data.dispositions
            : [];
          const nextFields = Array.isArray(cfgRes.data.call_fields)
            ? cfgRes.data.call_fields
            : Array.isArray(cfgRes.data.fields)
            ? cfgRes.data.fields
            : [];
          const nextForms = Array.isArray(cfgRes.data.forms)
            ? cfgRes.data.forms
            : [];

          if (nextDisps.length > 0 || force) {
            setFetchedDispositions((prev) =>
              mergePreserveExisting(prev, nextDisps, campaignId)
            );
          }
          if (nextFields.length > 0 || force) {
            setFetchedCallFields((prev) =>
              mergePreserveExisting(prev, nextFields, campaignId)
            );
          }
          if (nextForms.length > 0 || force) {
            setFetchedForms((prev) =>
              mergePreserveExisting(prev, nextForms, campaignId)
            );
          }

          if (
            nextDisps.length > 0 ||
            nextFields.length > 0 ||
            nextForms.length > 0
          ) {
            snap.onUpdateCampaignConfig?.((cur) => ({
              ...cur,
              ...(nextDisps.length > 0
                ? {
                    dispositions: mergePreserveExisting(
                      cur?.dispositions || [],
                      nextDisps,
                      campaignId
                    ),
                  }
                : {}),
              ...(nextFields.length > 0
                ? {
                    fields: mergePreserveExisting(
                      cur?.fields || cur?.call_fields || [],
                      nextFields,
                      campaignId
                    ),
                    call_fields: mergePreserveExisting(
                      cur?.call_fields || cur?.fields || [],
                      nextFields,
                      campaignId
                    ),
                  }
                : {}),
              ...(nextForms.length > 0
                ? {
                    forms: mergePreserveExisting(
                      cur?.forms || [],
                      nextForms,
                      campaignId
                    ),
                  }
                : {}),
            }));
          }

          if (Array.isArray(cfgRes.data.whatsapp_templates)) {
            setWhatsappCount(cfgRes.data.whatsapp_templates.length);
          }
        }

        if (smsRes?.ok && smsRes.data) {
          const smsList = Array.isArray(smsRes.data.sms_templates)
            ? smsRes.data.sms_templates
            : Array.isArray(smsRes.data.templates)
            ? smsRes.data.templates
            : Array.isArray(smsRes.data.data)
            ? smsRes.data.data
            : [];
          if (smsList.length > 0 || force) {
            setLocalSmsTemplates((prev) => {
              const merged = mergePreserveExisting(prev, smsList, campaignId);
              snap.onSmsTemplatesChange?.(merged);
              return merged;
            });
          }
        }

        if (emailRes?.ok && emailRes.data) {
          const emailList = Array.isArray(emailRes.data.email_templates)
            ? emailRes.data.email_templates
            : Array.isArray(emailRes.data.templates)
            ? emailRes.data.templates
            : Array.isArray(emailRes.data.data)
            ? emailRes.data.data
            : [];
          if (emailList.length > 0 || force) {
            setLocalEmailTemplates((prev) => {
              const merged = mergePreserveExisting(prev, emailList, campaignId);
              snap.onEmailTemplatesChange?.(merged);
              return merged;
            });
          }
        }
      } finally {
        setLoadingCampaignData(false);
      }
    },
    [campaignId]
  );

  useEffect(() => {
    if (!campaignId) return;
    if (loadedForCampaignRef.current === campaignId) return;
    loadedForCampaignRef.current = campaignId;
    syncAllCampaignConfigFromApi();
  }, [campaignId, syncAllCampaignConfigFromApi]);

  const resolvedDispositions = useMemo(
    () =>
      mergePreserveExisting(
        Array.isArray(dispositions) ? dispositions : [],
        fetchedDispositions,
        campaignId
      ),
    [dispositions, fetchedDispositions, campaignId]
  );

  const resolvedCallFields = useMemo(
    () =>
      mergePreserveExisting(
        Array.isArray(incomingFields) ? incomingFields : [],
        fetchedCallFields,
        campaignId
      ),
    [incomingFields, fetchedCallFields, campaignId]
  );

  const resolvedForms = useMemo(
    () =>
      mergePreserveExisting(
        Array.isArray(forms) ? forms : [],
        fetchedForms,
        campaignId
      ),
    [forms, fetchedForms, campaignId]
  );

  const campaignSmsTemplates = useMemo(() => {
    const list = Array.isArray(localSmsTemplates) ? localSmsTemplates : [];
    if (!campaignId) return list;
    return list.filter((t) => {
      const pid = getTemplateProjectId(t) || t?.projectId || t?.campaignId || "";
      return !pid || String(pid) === campaignId;
    });
  }, [localSmsTemplates, campaignId]);

  const campaignEmailTemplates = useMemo(() => {
    const list = Array.isArray(localEmailTemplates) ? localEmailTemplates : [];
    if (!campaignId) return list;
    return list.filter((t) => {
      const pid = getTemplateProjectId(t) || t?.projectId || t?.campaignId || "";
      return !pid || String(pid) === campaignId;
    });
  }, [localEmailTemplates, campaignId]);

  const templateVariables = useMemo(
    () =>
      buildTemplateVariables({
        callFields: resolvedCallFields,
        forms: resolvedForms,
      }),
    [resolvedCallFields, resolvedForms]
  );

  const mergeSampleMap = useMemo(() => {
    const map = {
      name: "Rahul Sharma",
      customer_name: "Rahul Sharma",
      phone: "9876543210",
      email: "rahul@example.com",
      campaign: currentCampaign?.name || "Campaign",
      campaign_name: currentCampaign?.name || "Campaign",
      agent_name: profile?.full_name || profile?.email || "Agent",
    };
    for (const cf of resolvedCallFields || []) {
      const k = toKey(cf?.field_key || cf?.label);
      if (k && !Object.prototype.hasOwnProperty.call(map, k)) {
        map[k] = `[${cf.label || k}]`;
      }
    }
    return map;
  }, [
    currentCampaign?.name,
    profile?.full_name,
    profile?.email,
    resolvedCallFields,
  ]);

  const sectionCounts = {
    status: campaignStatuses.length,
    disposition: resolvedDispositions.length,
    fields: resolvedCallFields.length,
    forms: resolvedForms.length,
    whatsapp: whatsappCount,
    sms: campaignSmsTemplates.length,
    email: campaignEmailTemplates.length,
  };

  async function handleToggleHidePhone(nextChecked) {
    if (!campaignId || !effectiveCanManage) return;
    setSavingHidePhone(true);
    try {
      const checkedVal = Boolean(nextChecked);
      const previousVal = Boolean(currentCampaign?.hide_phone_numbers);
      onPatchCampaign?.({ hide_phone_numbers: checkedVal });

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/projects", {
          method: "PATCH",
          headers: buildAuthHeaders(session),
          body: JSON.stringify({
            id: campaignId,
            campaign_id: campaignId,
            project_id: campaignId,
            hide_phone_numbers: checkedVal,
            ...tenantPayloadExtra({
              profile,
              selectedTenantScope,
              campaign: currentCampaign,
            }),
          }),
        });
        if (!res.ok) {
          onPatchCampaign?.({ hide_phone_numbers: previousVal });
          onNotify?.(
            res.data?.error || "Failed to update phone visibility setting."
          );
          return;
        }
      }
      onNotify?.(`Hide phone number ${checkedVal ? "Enabled" : "Disabled"}.`);
      await onReloadAll?.();
    } finally {
      setSavingHidePhone(false);
    }
  }

  async function handleSaveDescription(e) {
    e?.preventDefault?.();
    if (!campaignId || !effectiveCanManage || savingDescription) return;
    setSavingDescription(true);
    const trimmed = String(descriptionDraft || "").trim();
    const previousDesc = persistedDescription;
    const patchObj = { description: trimmed, notes: trimmed };

    try {
      onPatchCampaign?.(patchObj);

      if (session?.access_token) {
        const res = await safeJsonFetch("/api/projects", {
          method: "PATCH",
          headers: buildAuthHeaders(session),
          body: JSON.stringify({
            id: campaignId,
            campaign_id: campaignId,
            project_id: campaignId,
            description: trimmed,
            notes: trimmed,
            ...tenantPayloadExtra({
              profile,
              selectedTenantScope,
              campaign: currentCampaign,
            }),
          }),
        });
        if (!res.ok) {
          onPatchCampaign?.({
            description: previousDesc,
            notes: previousDesc,
          });
          onNotify?.(
            res.data?.error || "Failed to save campaign description."
          );
          return;
        }
        const srvProj =
          res.data?.project || res.data?.campaign || res.data?.data;
        if (srvProj && typeof srvProj === "object") {
          const confirmedDesc = resolveCampaignDescription(srvProj);
          onPatchCampaign?.({
            ...srvProj,
            description: confirmedDesc,
            notes: confirmedDesc,
          });
          setDescriptionDraft(confirmedDesc);
        } else {
          setDescriptionDraft(trimmed);
        }
      } else {
        setDescriptionDraft(trimmed);
      }

      setEditingDescription(false);
      onNotify?.(
        trimmed
          ? "Campaign description saved."
          : "Campaign description cleared."
      );
      await onReloadAll?.();
    } finally {
      setSavingDescription(false);
    }
  }

  function handleCancelDescriptionEdit() {
    setDescriptionDraft(persistedDescription);
    setEditingDescription(false);
  }

  const hasDescription = Boolean(persistedDescription.trim());
  const campaignLabel = currentCampaign?.name || "Campaign";
  const hidePhoneOn = Boolean(currentCampaign?.hide_phone_numbers);
  const show = (id) => (activeSection === "all" || activeSection === id) && campaignId;

  if (!campaignId && !globalMode) {
    return (
      <div className="cp-empty" role="status">
        <span className="cp-empty-icon" aria-hidden="true"><HeaderIcon name="settings" /></span>
        Select a campaign to see its settings.
      </div>
    );
  }

  return (
    <div className="ss-stack">
      {!globalMode && (
        <>
          <section className="ss-panel">
            <div className="ss-head">
              <div>
                <div className="ss-title">Campaign Description</div>
                <div className="ss-hint">
                  {hasDescription
                    ? "Current campaign description / note"
                    : "No description set yet — showing default placeholder until added"}
                </div>
              </div>
              {effectiveCanManage && !editingDescription && (
                <button
                  type="button"
                  className="cp-btn"
                  disabled={savingDescription}
                  onClick={() => {
                    setDescriptionDraft(persistedDescription);
                    setEditingDescription(true);
                  }}
                >
                  {hasDescription ? "Edit Description" : "+ Add Description"}
                </button>
              )}
            </div>

            {editingDescription && effectiveCanManage ? (
              <form onSubmit={handleSaveDescription} className="ss-stack ix-109">
                <textarea
                  className="ss-textarea"
                  rows={3}
                  aria-label="Campaign description"
                  value={descriptionDraft}
                  disabled={savingDescription}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  placeholder={`Default description for ${
                    currentCampaign?.name || "this campaign"
                  } (e.g., Outbound follow-up & qualification)...`}
                />
                <div className="ss-actions">
                  <button type="submit" className="cp-btn cp-btn--primary" disabled={savingDescription}>
                    {savingDescription ? "Saving..." : "Save Description"}
                  </button>
                  <button
                    type="button"
                    className="cp-btn"
                    disabled={savingDescription}
                    onClick={handleCancelDescriptionEdit}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div
                className={`${`ss-note${hasDescription ? "" : " ss-note--empty"}` || ""} ix-109`}
              >
                {hasDescription
                  ? persistedDescription
                  : `Default: ${campaignLabel} calling & lead follow-up (click "+ Add Description" to customize).`}
              </div>
            )}
          </section>

          <section className="ss-panel ss-head">
            <label
              className={`ss-check${effectiveCanManage && !savingHidePhone ? "" : " ss-check--off"}`}
            >
              <input
                type="checkbox"
                disabled={!effectiveCanManage || savingHidePhone}
                checked={hidePhoneOn}
                onChange={(e) => handleToggleHidePhone(e.target.checked)}
              />
              <span>Hide phone number</span>
            </label>
            <span className="ss-hint" role="status">
              {hidePhoneOn ? "Enabled" : "Disabled"}
              {savingHidePhone ? " (Saving...)" : ""}
            </span>
          </section>
        </>
      )}

      <div role="tablist" aria-label="Campaign Settings Sections" className="ss-tabs">
        {SETTINGS_SECTIONS.map((sec) => {
          const isActive = activeSection === sec.id;
          const count = sectionCounts[sec.id];
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className="ss-tab"
              onClick={() => setActiveSection(sec.id)}
            >
              <span>{sec.label}</span>
              {typeof count === "number" && <span className="ss-count">{count}</span>}
            </button>
          );
        })}
        {loadingCampaignData && (
          <span className="ss-sync" role="status">
            <span className="ss-spin" aria-hidden="true" /> Syncing…
          </span>
        )}
      </div>

      {show("status") && (
        <StatusesSection
          key={`status-${campaignId}`}
          session={session}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          statuses={campaignStatuses}
          usingDefaults={statusesUsingDefaults}
          tableMissing={statusesTableMissing}
          onReload={reloadStatuses}
          onNotify={onNotify}
        />
      )}

      {show("disposition") && (
        <DispositionsSection
          key={`disp-${campaignId}`}
          session={session}
          profile={profile}
          selectedTenantScope={selectedTenantScope}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          dispositions={resolvedDispositions}
          statuses={campaignStatuses}
          onDispositionsChange={(nextList) => {
            setFetchedDispositions(nextList);
            onUpdateCampaignConfig?.((cur) => ({
              ...cur,
              dispositions: nextList,
            }));
          }}
          onReloadAll={onReloadAll}
          onNotify={onNotify}
        />
      )}

      {show("fields") && (
        <CampaignFieldsSection
          key={`fields-${campaignId}`}
          session={session}
          profile={profile}
          selectedTenantScope={selectedTenantScope}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          callFields={resolvedCallFields}
          onFieldsChange={(nextList) => {
            setFetchedCallFields(nextList);
            onUpdateCampaignConfig?.((cur) => ({
              ...cur,
              fields: nextList,
              call_fields: nextList,
            }));
          }}
          onReloadAll={onReloadAll}
          onNotify={onNotify}
        />
      )}

      {show("forms") && (
        <DispositionFormsSection
          key={`forms-${campaignId}`}
          session={session}
          profile={profile}
          selectedTenantScope={selectedTenantScope}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          dispositions={resolvedDispositions}
          forms={resolvedForms}
          onFormsChange={(nextList) => {
            setFetchedForms(nextList);
            onUpdateCampaignConfig?.((cur) => ({ ...cur, forms: nextList }));
          }}
          onReloadAll={onReloadAll}
          onNotify={onNotify}
        />
      )}

      {show("whatsapp") && (
        <section key={`wa-${campaignId}`} className="ss-panel">
          <div className="ss-wa">
            <CampaignWhatsAppTemplatesTab
              projectId={campaignId}
              customFields={resolvedCallFields}
              authHeaders={buildTemplateAuthHeaders({
                session,
                profile,
                selectedTenantScope,
                campaign: currentCampaign,
              })}
              onTemplatesChange={(list) => {
                if (Array.isArray(list)) setWhatsappCount(list.length);
              }}
              onTemplatesCountChange={(cnt) => {
                if (typeof cnt === "number") setWhatsappCount(cnt);
              }}
            />
          </div>
        </section>
      )}

      {show("sms") && (
        <SmsTemplatesSection
          key={`sms-${campaignId}`}
          session={session}
          profile={profile}
          selectedTenantScope={selectedTenantScope}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          templates={campaignSmsTemplates}
          templateVariables={templateVariables}
          mergeSampleMap={mergeSampleMap}
          onTemplatesChange={(next) => {
            setLocalSmsTemplates(next);
            onSmsTemplatesChange?.(next);
          }}
          onNotify={onNotify}
        />
      )}

      {show("email") && (
        <EmailTemplatesSection
          key={`email-${campaignId}`}
          session={session}
          profile={profile}
          selectedTenantScope={selectedTenantScope}
          campaign={currentCampaign}
          effectiveCanManage={effectiveCanManage}
          templates={campaignEmailTemplates}
          templateVariables={templateVariables}
          mergeSampleMap={mergeSampleMap}
          onTemplatesChange={(next) => {
            setLocalEmailTemplates(next);
            onEmailTemplatesChange?.(next);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
