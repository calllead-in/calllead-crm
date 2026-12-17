"use client";

import { useMemo, useState } from "react";
import CallSourceBadge from "@/app/components/CallSourceBadge";
import QueueTemplateComposerPanel from "./QueueTemplateComposerPanel";
import { formatCallClock } from "@/lib/useCallTimer";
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

const QUICK_OFFSETS = [
  { label: "+5m", hours: 5 / 60 },
  { label: "+15m", hours: 15 / 60 },
  { label: "+1h", hours: 1 },
  { label: "+3h", hours: 3 },
  { label: "+1d", hours: 24 },
  { label: "+2d", hours: 48 },
  { label: "+3d", hours: 72 },
];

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
  const [showAllHistory, setShowAllHistory] = useState(false);
  const latestThreeHistory = useMemo(() => (showAllHistory ? allHistory : allHistory.slice(0, 3)), [allHistory, showAllHistory]);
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

  const CHANNELS = [
    { channel: "whatsapp", label: "WhatsApp", cls: "pc-ch--wa" },
    { channel: "sms", label: "SMS", cls: "pc-ch--sms" },
    { channel: "email", label: "Email", cls: "pc-ch--email" },
  ];

  function renderQueueTemplateButtons(phoneForRow, rowKey) {
    const activeForRow =
      queueComposerState && queueComposerState.key === rowKey
        ? queueComposerState
        : null;
    const templatesForActive =
      activeForRow?.channel === "whatsapp"
        ? waTemplateList
        : activeForRow?.channel === "sms"
        ? smsTemplateList
        : emailTemplateList;

    return (
      <div className="pc-sec" style={{ flexBasis: "100%" }}>
        <div className="pc-row">
          {CHANNELS.map((b) => (
            <button
              key={b.channel}
              type="button"
              className={`pc-ch ${b.cls}`}
              aria-pressed={activeForRow?.channel === b.channel}
              onClick={() =>
                toggleQueueChannelComposer(b.channel, phoneForRow, rowKey)
              }
            >
              {b.label}
            </button>
          ))}
        </div>

        {activeForRow && (
          <QueueTemplateComposerPanel
            channel={activeForRow.channel}
            targetPhone={activeForRow.phone}
            targetEmail={activeCallLead?.email || ""}
            templates={templatesForActive}
            mergeTokens={{
              ...queueMergeTokens,
              phone: activeForRow.phone || queueMergeTokens.phone,
              mobile: activeForRow.phone || queueMergeTokens.mobile,
              phone_number: activeForRow.phone || queueMergeTokens.phone_number,
            }}
            campaignName={campaignName}
            hidePhoneNumbers={hidePhoneNumbers}
            onClose={() => setQueueComposerState(null)}
            onNotify={onNotify}
          />
        )}
      </div>
    );
  }

  function callLabel(num) {
    const shown = hidePhoneNumbers ? maskPhone(num) : num;
    return callPlacedForLead && callTargetPhone === num
      ? `Dialing ${shown} (${formatCallClock(liveSeconds)})`
      : `📞 Call ${shown}`;
  }

  function cfInput(cf, key, currentVal) {
    const set = (v) => setCustomFieldEdits((prev) => ({ ...prev, [key]: v }));
    if (cf.field_type === "select") {
      return (
        <select
          className="cp-select"
          value={currentVal}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">-- Select --</option>
          {(cf.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        className="cp-input"
        type={
          cf.field_type === "number"
            ? "number"
            : cf.field_type === "date"
            ? "date"
            : "text"
        }
        value={currentVal}
        onChange={(e) => set(e.target.value)}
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

  return (
    <section className="pc-stack" aria-busy={savingCall}>
      <div className="pc-panel pc-panel--soft pc-head" style={{ fontSize: 12.5 }}>
        <div>
          Continuous Preview Calling · <strong>{positionLabel}</strong> (
          {totalFilteredCount} pending
          {` · ${counts.assignedToMe} assigned + ${counts.unassigned} unassigned`})
        </div>
        <button
          type="button"
          className="cp-btn"
          onClick={onExitCallingSession}
          disabled={savingCall}
        >
          ← Back to Pending Calls List
        </button>
      </div>

      <div className="pc-panel pc-ws-card">
        <div className="pc-head" style={{ alignItems: "flex-start" }}>
          <div>
            <h3 className="pc-lead-name">
              {leadNameVal || activeCallLead.name || "Unnamed Prospect"}
            </h3>
            {activeFollowUpLabel && (
              <div className="pc-fu-flag">
                Follow-up scheduled for: {activeFollowUpLabel}
              </div>
            )}
          </div>

          <button
            type="button"
            className="cp-btn cp-btn--success pc-btn-sm"
            aria-expanded={prospectDetailsOpen}
            onClick={() => setProspectDetailsOpen((prev) => !prev)}
          >
            {prospectDetailsOpen ? "Hide Prospect Details ▲" : "Show Prospect Details ▼"}
          </button>
        </div>

        {prospectDetailsOpen && (
          <div className="pc-details">
            <div className="pc-details-head">Prospect details</div>
            <div className="pc-details-body">
              <div className="pc-kv">
                <strong>Name</strong>
                {editingName ? (
                  <div className="pc-row">
                    <input
                      type="text"
                      className="cp-input"
                      aria-label="Prospect name"
                      value={leadNameVal}
                      onChange={(e) => setLeadNameVal(e.target.value)}
                    />
                    <button
                      type="button"
                      className="cp-btn pc-btn-sm"
                      onClick={() => setEditingName(false)}
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <div className="pc-row">
                    <span>{leadNameVal || "—"}</span>
                    <button
                      type="button"
                      className="cp-btn pc-btn-sm"
                      onClick={() => setEditingName(true)}
                    >
                      edit
                    </button>
                  </div>
                )}
              </div>

              <div className="pc-kv">
                <strong>Source</strong>
                <span>{activeCallLead.source || "—"}</span>
              </div>
              <div className="pc-kv">
                <strong>Upload Type</strong>
                <span style={{ fontWeight: 600 }}>{uploadTypeText}</span>
              </div>
              <div className="pc-kv">
                <strong>Created At</strong>
                <span>{createdAtText}</span>
              </div>
              <div className="pc-kv">
                <strong>Follow-Up Detail</strong>
                <span
                  className={activeFollowUpLabel ? "pc-fu-flag" : "pc-muted"}
                >
                  {activeFollowUpLabel
                    ? `Follow-up on ${activeFollowUpLabel}`
                    : "No follow-up set"}
                </span>
              </div>

              <div className="pc-kv-sep">
                <div className="pc-sec-title" style={{ color: "#475569" }}>
                  Custom Fields
                </div>

                {displayedCustomFields.map((cf, cfIdx) => {
                  const key = cf.field_key || cf.key || `custom_${cfIdx}`;
                  const editable = cf.is_editable !== false;
                  const isEditingThis = Boolean(editable && editingFieldKeys[key]);
                  const currentVal =
                    key in customFieldEdits
                      ? customFieldEdits[key]
                      : existingCustom[key] ?? "";
                  const isPhoneField =
                    key === "phone" ||
                    String(cf.label || "").toLowerCase().includes("phone");
                  const lockedPhone = hidePhoneNumbers && isPhoneField;

                  return (
                    <div className="pc-kv" key={cf.id || key}>
                      <strong>{cf.label || key}</strong>
                      {isEditingThis && !lockedPhone ? (
                        <div className="pc-row">
                          {cfInput(cf, key, currentVal)}
                          <button
                            type="button"
                            className="cp-btn pc-btn-sm"
                            onClick={() =>
                              setEditingFieldKeys((prev) => ({
                                ...prev,
                                [key]: false,
                              }))
                            }
                          >
                            Done
                          </button>
                        </div>
                      ) : (
                        <div className="pc-row">
                          <span>
                            {currentVal !== ""
                              ? lockedPhone
                                ? maskPhone(currentVal)
                                : String(currentVal)
                              : "N/A"}
                          </span>
                          {editable && !lockedPhone && (
                            <button
                              type="button"
                              className="cp-btn pc-btn-sm"
                              onClick={() =>
                                setEditingFieldKeys((prev) => ({
                                  ...prev,
                                  [key]: true,
                                }))
                              }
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
                  <div className="pc-empty-mini">
                    No custom fields configured for this campaign.
                  </div>
                )}

                {Object.keys(savedFormData).length > 0 && (
                  <div className="pc-kv-sep" style={{ borderTopStyle: "dashed" }}>
                    <div className="pc-sec-title" style={{ color: "#0f766e" }}>
                      Saved Form Data
                      {existingCustom.form_name ? ` (${existingCustom.form_name})` : ""}
                    </div>
                    {Object.entries(savedFormData).map(([fk, fv]) => (
                      <div className="pc-kv" key={fk}>
                        <strong>{fk}</strong>
                        <span>
                          {hidePhoneNumbers && fk.toLowerCase().includes("phone")
                            ? maskPhone(fv)
                            : String(fv)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="pc-sec">
          <div className="pc-head">
            <strong className="pc-sec-title">History</strong>
            <span className="pc-sub" style={{ margin: 0 }}>
              {allHistory.length} total interaction(s) · showing{" "}
              {showAllHistory ? "all" : `latest ${Math.min(3, allHistory.length)}`} (tap to expand)
            </span>
            {allHistory.length > 3 && (
              <button type="button" className="pc-hist-head" onClick={() => setShowAllHistory((v) => !v)}>
                {showAllHistory ? "Show latest 3" : `Show all ${allHistory.length} interactions`}
              </button>
            )}
          </div>

          {latestThreeHistory.length > 0 ? (
            latestThreeHistory.map((item) => {
              const isOpen = Boolean(expandedHistoryIds[item.id]);
              const formattedDate = item.timestamp
                ? new Date(item.timestamp).toLocaleString()
                : "Recent interaction";
              return (
                <div className="pc-hist" key={item.id}>
                  <button
                    type="button"
                    className="pc-hist-head"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedHistoryIds((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id],
                      }))
                    }
                  >
                    <span>
                      {formattedDate} · <strong>{item.disposition}</strong>
                      {item.secondaryDisposition
                        ? ` (${item.secondaryDisposition})`
                        : ""}
                      <CallSourceBadge source={item.source} direction={item.direction} call_outcome={item.call_outcome} call_direction={item.call_direction} call_status={item.call_status} />
                    </span>
                    <span>{isOpen ? "Hide details ▲" : "View details ▼"}</span>
                  </button>

                  {isOpen && (
                    <div className="pc-hist-body">
                      <div>
                        <strong>Disposition:</strong> {item.disposition || "—"}
                      </div>
                      {item.secondaryDisposition && (
                        <div>
                          <strong>Secondary Disposition:</strong>{" "}
                          {item.secondaryDisposition}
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
            })
          ) : (
            <div className="pc-empty-mini">
              No previous call history for this prospect.
            </div>
          )}
        </div>

        <div className="pc-sec">
          <div className="pc-head">
            <strong className="pc-sec-title">Call</strong>
            <button
              type="button"
              className="cp-btn pc-btn-sm"
              aria-expanded={addingSecondaryPhone}
              onClick={() => setAddingSecondaryPhone((prev) => !prev)}
            >
              {addingSecondaryPhone ? "Close Secondary Number" : "+ Add Another Number"}
            </button>
          </div>

          <div className="pc-numrow">
            {canEditPrimaryPhone && editingPrimaryPhone ? (
              <div className="pc-row">
                <input
                  type="tel"
                  className="cp-input"
                  aria-label="Primary phone number"
                  value={primaryPhoneVal}
                  onChange={(e) => setPrimaryPhoneVal(e.target.value)}
                />
                <button
                  type="button"
                  className="cp-btn pc-btn-sm"
                  onClick={() => setEditingPrimaryPhone(false)}
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="pc-row">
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
                    className="cp-btn pc-btn-go"
                    onClick={() => onPlaceCall(primaryPhoneVal)}
                  >
                    {callLabel(primaryPhoneVal)}
                  </button>
                )}
                {canEditPrimaryPhone && (
                  <button
                    type="button"
                    className="cp-btn pc-btn-sm"
                    onClick={() => setEditingPrimaryPhone(true)}
                  >
                    edit number
                  </button>
                )}
                {primaryPhoneVal && renderQueueTemplateButtons(primaryPhoneVal, "primary")}
              </div>
            )}
          </div>

          {secondaryNumbers.map((secNum, idx) => (
            <div className="pc-numrow" key={`${secNum}-${idx}`}>
              <div className="pc-row">
                <span>
                  <strong>{hidePhoneNumbers ? maskPhone(secNum) : secNum}</strong>{" "}
                  <span className="pc-muted" style={{ fontSize: 11.5 }}>
                    (Secondary)
                  </span>
                </span>
                <button
                  type="button"
                  className="cp-btn pc-btn-go"
                  onClick={() => onPlaceCall(secNum)}
                >
                  {callLabel(secNum)}
                </button>
                {renderQueueTemplateButtons(secNum, `secondary-${idx}`)}
              </div>
            </div>
          ))}

          {addingSecondaryPhone && (
            <div className="pc-row">
              <input
                type="tel"
                className="cp-input"
                aria-label="Additional phone number"
                placeholder="Enter additional phone number..."
                value={newSecondaryPhoneInput}
                onChange={(e) => setNewSecondaryPhoneInput(e.target.value)}
              />
              <button
                type="button"
                className="cp-btn pc-btn-blue"
                onClick={onAddSecondaryPhone}
                disabled={!newSecondaryPhoneInput.trim()}
              >
                Add Number
              </button>
            </div>
          )}
        </div>

        <div className="pc-sec">
          <strong className="pc-sec-title">Disposition</strong>
          {campaignDispositions.length > 0 ? (
            <div className="pc-dispo-grid" role="radiogroup" aria-label="Disposition">
              {campaignDispositions.map((disp) => (
                <label key={disp.name} className="pc-dispo">
                  <input
                    type="radio"
                    name="queue_disposition"
                    value={disp.name}
                    checked={selectedDisposition === disp.name}
                    onChange={(e) => pickDisposition(e.target.value)}
                  />
                  <span>{disp.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <div className="pc-empty-mini pc-empty-mini--err">
              No disposition configured for this campaign.
            </div>
          )}

          {secondaryDispositionOptions.length > 0 && (
            <label className="pc-field" style={{ maxWidth: 320 }}>
              <span>Secondary Disposition ({selectedDisposition})</span>
              <select
                className="cp-select"
                value={selectedSecondaryDisposition}
                onChange={(e) => pickSecondary(e.target.value)}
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
          <div className="pc-form">
            <strong className="pc-sec-title">Form</strong>
            {matchedForms.map((fm) => (
              <div className="pc-sec" key={fm.id}>
                <div className="pc-sec-title" style={{ color: "#334155" }}>
                  {fm.name}
                </div>
                <div className="pc-form-grid">
                  {(fm.fields || []).map((ff) => {
                    const val = dynamicFormValues[ff.key] ?? "";
                    if (ff.field_type === "select") {
                      return (
                        <label className="pc-field" key={ff.key}>
                          {ff.label}
                          <select
                            className="cp-select"
                            value={val}
                            onChange={(e) => setForm(ff.key, e.target.value)}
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
                        <div className="pc-field" key={ff.key}>
                          <div>{ff.label}</div>
                          <div className="pc-radios">
                            {(ff.options || []).map((opt) => (
                              <label key={opt}>
                                <input
                                  type="radio"
                                  name={`queue_form_${fm.id}_${ff.key}`}
                                  checked={val === opt}
                                  onChange={() => setForm(ff.key, opt)}
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <label className="pc-field" key={ff.key}>
                        {ff.label}
                        <input
                          className="cp-input"
                          type={
                            ff.field_type === "number"
                              ? "number"
                              : ff.field_type === "date"
                              ? "date"
                              : "text"
                          }
                          value={val}
                          onChange={(e) => setForm(ff.key, e.target.value)}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pc-two">
          {showFollowUpField && (
            <div className={`pc-fu${validationError ? " pc-fu--err" : ""}`}>
              <label className="pc-field">
                Future Follow-Up Date &amp; Time * (Current or Future Only)
                <input
                  type="datetime-local"
                  className="cp-input"
                  min={minAllowedFollowUpInput}
                  value={followUpDateTime}
                  aria-invalid={Boolean(validationError)}
                  onChange={(e) => {
                    const picked = e.target.value;
                    const earliest = toLocalDateTimeInputValue(Date.now());
                    if (picked && picked < earliest) {
                      setFollowUpDateTime(earliest);
                      setValidationError(
                        "Cannot pick a past date/time. Reset to current time."
                      );
                      return;
                    }
                    setFollowUpDateTime(picked);
                    setValidationError("");
                  }}
                />
              </label>

              <div className="pc-row">
                {QUICK_OFFSETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="cp-btn pc-btn-sm"
                    onClick={() => onApplyQuickFollowUpOffset(preset.hours)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="pc-field">
            Remark
            <input
              type="text"
              className="cp-input"
              placeholder="Enter call remark..."
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
            />
          </label>
        </div>

        {validationError && (
          <div role="alert" className="pc-alert">
            {validationError}
          </div>
        )}

        <div className="pc-actions">
          <button
            type="button"
            className="cp-btn cp-btn--primary pc-save"
            disabled={savingCall}
            onClick={() => onSaveOrSkip(activeCallLead, "save", false)}
          >
            {savingCall ? (
              <>
                <span className="pc-spin" aria-hidden="true" /> Saving...
              </>
            ) : (
              "Save & Next"
            )}
          </button>
          <button
            type="button"
            className="cp-btn cp-btn--success"
            disabled={savingCall}
            onClick={() => onSaveOrSkip(activeCallLead, "save", true)}
          >
            Save &amp; Stop
          </button>
          <button
            type="button"
            className="cp-btn pc-btn-warn"
            disabled={savingCall}
            onClick={() => onSaveOrSkip(activeCallLead, "skip", false)}
          >
            Skip
          </button>
          <button
            type="button"
            className="cp-btn"
            disabled={savingCall}
            onClick={onExitCallingSession}
          >
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
