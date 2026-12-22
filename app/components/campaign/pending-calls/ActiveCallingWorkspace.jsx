"use client";

import ContactActions from "@/app/components/ContactActions";
import { useMemo } from "react";
import CallingPage from "@/app/components/calling/CallingPage";
import {
  extractSecondaryOptions,
  formatCreatedDateTime,
  formatFollowUpLabel,
  getCustomFields,
  getInteractionHistory,
  getSavedFormDataMap,
  getUploadTypeLabel,
  maskPhone,
} from "./queueSelectors";

export default function ActiveCallingWorkspace({
  activeCallLead,
  currentIndex,
  totalFilteredCount,
  counts,
  isManagerRole,
  canEditPrimaryPhone,
  hidePhoneNumbers,
  displayedCustomFields,
  campaignDispositions,
  matchedForms,
  campaignName,
  queueMergeTokens,
  waTemplateList,
  smsTemplateList,
  emailTemplateList,
  queueComposerState,
  setQueueComposerState,
  prospectDetailsOpen,
  setProspectDetailsOpen,
  leadNameVal,
  setLeadNameVal,
  editingName,
  setEditingName,
  primaryPhoneVal,
  setPrimaryPhoneVal,
  editingPrimaryPhone,
  setEditingPrimaryPhone,
  secondaryNumbers,
  addingSecondaryPhone,
  setAddingSecondaryPhone,
  newSecondaryPhoneInput,
  setNewSecondaryPhoneInput,
  callTargetPhone,
  callPlacedForLead,
  liveSeconds = 0,
  customFieldEdits,
  setCustomFieldEdits,
  editingFieldKeys,
  setEditingFieldKeys,
  expandedHistoryIds,
  setExpandedHistoryIds,
  selectedDisposition,
  setSelectedDisposition,
  selectedSecondaryDisposition,
  setSelectedSecondaryDisposition,
  showFollowUpField,
  followUpDateTime,
  setFollowUpDateTime,
  minAllowedFollowUpInput,
  toLocalDateTimeInputValue,
  dispositionNeedsFollowUp,
  remark,
  setRemark,
  dynamicFormValues,
  setDynamicFormValues,
  validationError,
  setValidationError,
  savingCall,
  onExitCallingSession,
  onPlaceCall,
  onAddSecondaryPhone,
  onApplyQuickFollowUpOffset,
  onSaveOrSkip,
  onNotify,
}) {
  const positionLabel =
    currentIndex >= 0
      ? `Lead ${currentIndex + 1} of ${totalFilteredCount}`
      : "Active Lead";
  const existingCustom = useMemo(
    () => getCustomFields(activeCallLead),
    [activeCallLead]
  );
  const savedFormData = useMemo(
    () => getSavedFormDataMap(activeCallLead),
    [activeCallLead]
  );
  const allHistory = useMemo(
    () => getInteractionHistory(activeCallLead),
    [activeCallLead]
  );
  const uploadTypeText = getUploadTypeLabel(activeCallLead);
  const createdAtText = formatCreatedDateTime(activeCallLead);
  const activeFollowUpLabel = formatFollowUpLabel(activeCallLead);

  const secondaryDispositionOptions = useMemo(() => {
    const obj =
      campaignDispositions.find(
        (d) =>
          d.name.toLowerCase() === String(selectedDisposition || "").toLowerCase()
      ) || null;
    return extractSecondaryOptions(obj);
  }, [campaignDispositions, selectedDisposition]);

  function toggleQueueChannelComposer(channel, phoneForRow, rowKey) {
    setQueueComposerState((prev) =>
      prev && prev.channel === channel && prev.key === rowKey
        ? null
        : { channel, phone: phoneForRow, key: rowKey }
    );
  }

  function renderQueueTemplateButtons(phoneForRow, rowKey) {
    const activeForRow =
      queueComposerState && queueComposerState.key === rowKey
        ? queueComposerState
        : null;
    return (
      <ContactActions
        phone={phoneForRow}
        shownPhone={hidePhoneNumbers ? maskPhone(phoneForRow) : phoneForRow}
        onCall={() => onPlaceCall(phoneForRow)}
        calling={callPlacedForLead && callTargetPhone === phoneForRow}
        seconds={liveSeconds}
        active={activeForRow?.channel}
        onToggle={(channel) => toggleQueueChannelComposer(channel, phoneForRow, rowKey)}
        composer={activeForRow && {
          channel: activeForRow.channel, phone: activeForRow.phone, email: activeCallLead?.email || "", hidePhone: hidePhoneNumbers,
          waTemplates: waTemplateList, smsTemplates: smsTemplateList, emailTemplates: emailTemplateList,
          mergeTokens: { ...queueMergeTokens, phone: activeForRow.phone },
          onClose: () => setQueueComposerState(null), onNotify, source: "pending_calls",
        }}
      />
    );
  }

  function pickDisposition(nextDisp) {
    setSelectedDisposition(nextDisp);
    const nextObj = campaignDispositions.find(
      (d) => d.name.toLowerCase() === nextDisp.toLowerCase()
    );
    const nextSecList = extractSecondaryOptions(nextObj);
    setSelectedSecondaryDisposition(nextSecList[0] || "");
    setValidationError("");
    if (dispositionNeedsFollowUp(nextObj, nextDisp, nextSecList[0] || "")) {
      const nowStr = toLocalDateTimeInputValue(Date.now());
      setFollowUpDateTime((prev) => (prev && prev >= nowStr ? prev : nowStr));
    }
  }

  function pickSecondary(nextSec) {
    setSelectedSecondaryDisposition(nextSec);
    setValidationError("");
    const curObj = campaignDispositions.find(
      (d) =>
        d.name.toLowerCase() === String(selectedDisposition || "").toLowerCase()
    );
    if (dispositionNeedsFollowUp(curObj, selectedDisposition, nextSec)) {
      const nowStr = toLocalDateTimeInputValue(Date.now());
      setFollowUpDateTime((prev) => (prev && prev >= nowStr ? prev : nowStr));
    }
  }

  function setForm(key, value) {
    setDynamicFormValues((prev) => ({ ...prev, [key]: value }));
  }

  function pickFollowUp(picked) {
    const earliest = toLocalDateTimeInputValue(Date.now());
    if (picked && picked < earliest) {
      setFollowUpDateTime(earliest);
      setValidationError("Cannot pick a past date/time. Reset to current time.");
      return;
    }
    setFollowUpDateTime(picked);
    setValidationError("");
  }

  return (
    <CallingPage
      leadId={activeCallLead.id}
      busy={savingCall}
      barInfo={
        <>
          Continuous Preview Calling · <strong>{positionLabel}</strong> ({totalFilteredCount} pending
          {` · ${counts.assignedToMe} assigned + ${counts.unassigned} unassigned`})
        </>
      }
      backLabel="← Back to Pending Calls List"
      onBack={onExitCallingSession}
      title={leadNameVal || activeCallLead.name || "Unnamed Prospect"}
      nameValue={leadNameVal}
      editingName={editingName}
      onNameChange={setLeadNameVal}
      onEditName={setEditingName}
      followUpLabel={activeFollowUpLabel}
      detailsOpen={prospectDetailsOpen}
      onToggleDetails={() => setProspectDetailsOpen((v) => !v)}
      detailRows={[["Source", activeCallLead.source || "—"], ["Upload Type", uploadTypeText], ["Created At", createdAtText]]}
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
      onPhoneChange={setPrimaryPhoneVal}
      onEditPhone={setEditingPrimaryPhone}
      renderContact={renderQueueTemplateButtons}
      extraNumbers={secondaryNumbers}
      addingNumber={addingSecondaryPhone}
      onToggleAddNumber={() => setAddingSecondaryPhone((v) => !v)}
      newNumber={newSecondaryPhoneInput}
      onNewNumberChange={setNewSecondaryPhoneInput}
      onAddNumber={onAddSecondaryPhone}
      radioName="queue_disposition"
      dispositions={campaignDispositions}
      disposition={selectedDisposition}
      onDisposition={pickDisposition}
      secondaryOptions={secondaryDispositionOptions}
      secondary={selectedSecondaryDisposition}
      onSecondary={pickSecondary}
      forms={matchedForms}
      formValues={dynamicFormValues}
      onFormValue={setForm}
      showFollowUp={showFollowUpField}
      followUp={followUpDateTime}
      minFollowUp={minAllowedFollowUpInput}
      onFollowUp={pickFollowUp}
      onQuickFollowUp={onApplyQuickFollowUpOffset}
      remark={remark}
      onRemark={setRemark}
      history={allHistory}
      expandedIds={expandedHistoryIds}
      onToggleHistory={(id) => setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }))}
      error={validationError}
      actions={
        <>
          <button type="button" className="cw-btn-save" disabled={savingCall} onClick={() => onSaveOrSkip(activeCallLead, "save", false)}>
            {savingCall ? "Saving..." : "Save & Next"}
          </button>
          <button type="button" className="cw-btn-stop" disabled={savingCall} onClick={() => onSaveOrSkip(activeCallLead, "save", true)}>
            Save &amp; Stop
          </button>
          <button type="button" className="cw-btn-cancel" disabled={savingCall} onClick={onExitCallingSession}>
            Cancel
          </button>
        </>
      }
    />
  );
}
