"use client";

import ContactActions from "@/app/components/ContactActions";
import { useState } from "react";
import CallingPage from "@/app/components/calling/CallingPage";
import {
  formatCreatedDateTime,
  formatFollowUpLabel,
  getSavedFormDataMap,
  getUploadTypeLabel,
} from "@/app/components/campaign/pending-calls/queueSelectors";
import {
  formatDurationClock,
  getCustomFields,
  getLeadFieldValue,
  getStatusBadgeStyle,
  maskPhone,
} from "./dialerHelpers";

export default function DialerActiveCallCard({
  currentLead,
  queueLeads = [],
  queueIndex = 0,
  campaignNameForLead = "",
  campaignObjForLead = null,
  isAgent = false,
  canEditPrimaryPhone = false,
  hidePhone = false,
  loadingConfig = false,
  liveSeconds = 0,
  prospectDetailsOpen = false,
  onToggleProspectDetails,
  leadNameVal = "",
  editingName = false,
  onLeadNameChange,
  onSetEditingName,
  primaryPhoneVal = "",
  editingPrimaryPhone = false,
  onPrimaryPhoneChange,
  onSetEditingPrimaryPhone,
  extraNumbers = [],
  addingPhone = false,
  newExtraPhoneVal = "",
  onToggleAddingPhone,
  onNewExtraPhoneChange,
  onAddExtraPhone,
  callPlacedLocal = false,
  customFieldEdits = {},
  editingFieldKeys = {},
  displayedCustomFields = [],
  onCustomFieldChange,
  onToggleEditingField,
  leadHistory = [],
  expandedHistoryIds = {},
  onToggleHistoryItem,
  activeMergeTokens = {},
  whatsappTemplates = [],
  smsTemplates = [],
  emailTemplates = [],
  onLocalCallClick,
  campaignDispositions = [],
  secondaryDispositionOptions = [],
  selectedSecondaryDisposition = "",
  onSecondaryDispositionChange,
  showFollowUpInput = false,
  minFollowUpInput = "",
  onQuickFollowUpOffset,
  matchedForms = [],
  dynamicFormValues = {},
  onDynamicFormValueChange,
  form,
  onDispositionChange,
  onFollowUpChange,
  onNotesChange,
  validationError = "",
  savingCall = false,
  onSaveCall,
  onCancelWorkspace,
  onNotify,
}) {
  const [openComposer, setOpenComposer] = useState(null);

  if (!currentLead) return null;

  const badge = getStatusBadgeStyle(currentLead?.status || form.status);
  const currentEmail = activeMergeTokens?.email || currentLead?.email || "";
  const customerDisplay = leadNameVal || currentLead?.name || "Customer";
  const waTemplates =
    Array.isArray(campaignObjForLead?.whatsapp_templates) &&
    campaignObjForLead.whatsapp_templates.length > 0
      ? campaignObjForLead.whatsapp_templates
      : whatsappTemplates;

  function toggleRowComposer(targetKey, channel, targetPhone, tokensForRow) {
    setOpenComposer((prev) =>
      prev?.targetKey === targetKey && prev?.channel === channel
        ? null
        : { targetKey, channel, phone: targetPhone, mergeTokens: tokensForRow }
    );
  }

  function renderContact(targetKey, targetPhone, tokensForRow) {
    const open = openComposer?.targetKey === targetKey ? openComposer : null;
    const digits = (v) => String(v || "").replace(/\D/g, "").slice(-10);
    return (
      <ContactActions
        phone={targetPhone}
        shownPhone={shown(targetPhone)}
        onCall={(e) => onLocalCallClick?.(targetPhone, e)}
        calling={Boolean(form.callStartedAt) && digits(form.phone) === digits(targetPhone)}
        seconds={liveSeconds}
        active={open?.channel}
        onToggle={(channel) => toggleRowComposer(targetKey, channel, targetPhone || "", tokensForRow)}
        composer={open && {
          channel: open.channel, phone: open.phone, email: currentEmail, customerName: customerDisplay,
          hidePhone, waTemplates, smsTemplates, emailTemplates, mergeTokens: open.mergeTokens,
          onClose: () => setOpenComposer(null), onNotify,
        }}
      />
    );
  }

  const primaryTokens = {
    ...activeMergeTokens,
    customer_name: customerDisplay,
    first_name: customerDisplay,
    phone: primaryPhoneVal,
    mobile: primaryPhoneVal,
    phone_number: primaryPhoneVal,
  };


  const shown = (p) => (hidePhone ? maskPhone(p) : p);

  // Extra numbers reuse the primary merge tokens with their own number in them.
  function renderNumber(number, rowKey) {
    const tokens = rowKey === "primary"
      ? primaryTokens
      : { ...primaryTokens, phone: number, mobile: number, phone_number: number };
    return renderContact(rowKey, number, tokens);
  }

  return (
    <CallingPage
      leadId={currentLead.id}
      busy={savingCall}
      barInfo={
        <>
          <strong>
            Active Calling Session · Lead {Math.min(queueIndex + 1, queueLeads.length)} of {queueLeads.length}
          </strong>
          {campaignNameForLead && <span className="dl-bar-meta">Campaign: {campaignNameForLead}</span>}
          <span className="dl-chip" style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}>
            {badge.label}
          </span>
          {isAgent && !currentLead.assigned_to && (
            <span className="pc-tag pc-tag--fu">Unassigned (Allocates on Save)</span>
          )}
          {form.callStartedAt && (
            <span className="dl-timer" role="timer">● {formatDurationClock(liveSeconds)}</span>
          )}
        </>
      }
      backLabel="← Back to Queue"
      onBack={onCancelWorkspace}
      title={customerDisplay}
      nameValue={leadNameVal}
      editingName={editingName}
      onNameChange={onLeadNameChange}
      onEditName={onSetEditingName}
      followUpLabel={formatFollowUpLabel(currentLead)}
      detailsOpen={prospectDetailsOpen}
      onToggleDetails={onToggleProspectDetails}
      detailRows={[
        ["Campaign", campaignNameForLead || "—"],
        ["Source", currentLead.source || getLeadFieldValue(currentLead, "source") || "manual"],
        ["Upload Type", getUploadTypeLabel(currentLead)],
        ["Created At", formatCreatedDateTime(currentLead)],
      ]}
      fields={displayedCustomFields}
      getFieldValue={(key) => getLeadFieldValue(currentLead, key)}
      fieldEdits={customFieldEdits}
      editingKeys={editingFieldKeys}
      onFieldChange={onCustomFieldChange}
      onEditField={onToggleEditingField}
      savedForm={getSavedFormDataMap(currentLead)}
      savedFormName={getCustomFields(currentLead).form_name}
      hidePhone={hidePhone}
      mask={maskPhone}
      primaryPhone={primaryPhoneVal}
      canEditPhone={canEditPrimaryPhone}
      editingPhone={editingPrimaryPhone}
      onPhoneChange={onPrimaryPhoneChange}
      onEditPhone={onSetEditingPrimaryPhone}
      renderContact={renderNumber}
      extraNumbers={extraNumbers}
      addingNumber={addingPhone}
      onToggleAddNumber={onToggleAddingPhone}
      newNumber={newExtraPhoneVal}
      onNewNumberChange={onNewExtraPhoneChange}
      onAddNumber={onAddExtraPhone}
      callNote={callPlacedLocal && (
        <div className="dl-dialing" role="status">
          Dialing {shown(form.phone)} ({formatDurationClock(liveSeconds)})
        </div>
      )}
      radioName="dialer_disposition_choice"
      dispositions={campaignDispositions}
      dispositionLoading={loadingConfig ? `Loading dispositions for ${campaignNameForLead || "campaign"}...` : ""}
      disposition={form.disposition}
      onDisposition={onDispositionChange}
      secondaryOptions={secondaryDispositionOptions}
      secondary={selectedSecondaryDisposition}
      onSecondary={onSecondaryDispositionChange}
      forms={matchedForms}
      formValues={dynamicFormValues}
      onFormValue={onDynamicFormValueChange}
      showFollowUp={showFollowUpInput}
      followUp={form.follow_up_at}
      minFollowUp={minFollowUpInput}
      onFollowUp={onFollowUpChange}
      onQuickFollowUp={onQuickFollowUpOffset}
      remark={form.notes}
      onRemark={onNotesChange}
      history={leadHistory}
      expandedIds={expandedHistoryIds}
      onToggleHistory={onToggleHistoryItem}
      error={validationError}
      actions={
        <>
          <button type="button" className="cw-btn-save" disabled={savingCall} onClick={() => onSaveCall?.({ moveToNext: true })}>
            {savingCall ? "Saving..." : "Save & Next"}
          </button>
          <button type="button" className="cw-btn-stop" disabled={savingCall} onClick={() => onSaveCall?.({ moveToNext: false })}>
            Save &amp; Stop
          </button>
          <button type="button" className="cw-btn-cancel" disabled={savingCall} onClick={onCancelWorkspace}>
            Cancel
          </button>
        </>
      }
    />
  );
}
