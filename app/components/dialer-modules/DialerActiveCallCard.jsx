"use client";

import { Fragment, useState } from "react";
import {
  formatDurationClock,
  getLeadFieldValue,
  getStatusBadgeStyle,
  maskPhone,
} from "./dialerHelpers";
import { UnifiedChannelComposerBox } from "./DialerTemplateComposers";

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

  function renderChannelButtons(targetKey, targetPhone, tokensForRow) {
    const isThisOpen = openComposer?.targetKey === targetKey;
    const pressed = (ch) => Boolean(isThisOpen && openComposer.channel === ch);
    return (
      <>
        {targetPhone && (
          <button
            type="button"
            className="pc-ch pc-ch--wa"
            aria-pressed={pressed("whatsapp")}
            onClick={() => toggleRowComposer(targetKey, "whatsapp", targetPhone, tokensForRow)}
          >
            WhatsApp
          </button>
        )}
        {targetPhone && (
          <button
            type="button"
            className="pc-ch pc-ch--sms"
            aria-pressed={pressed("sms")}
            onClick={() => toggleRowComposer(targetKey, "sms", targetPhone, tokensForRow)}
          >
            SMS
          </button>
        )}
        <button
          type="button"
          className="pc-ch pc-ch--email"
          aria-pressed={pressed("email")}
          onClick={() => toggleRowComposer(targetKey, "email", targetPhone || "", tokensForRow)}
        >
          Email
        </button>
      </>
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

  const composerFor = (key) =>
    openComposer?.targetKey === key && (
      <UnifiedChannelComposerBox
        channel={openComposer.channel}
        phone={openComposer.phone}
        email={currentEmail}
        customerName={customerDisplay}
        hidePhone={hidePhone}
        waTemplates={waTemplates}
        smsTemplates={smsTemplates}
        emailTemplates={emailTemplates}
        mergeTokens={openComposer.mergeTokens}
        onClose={() => setOpenComposer(null)}
        onNotify={onNotify}
      />
    );

  const inputType = (t) => (t === "number" ? "number" : t === "date" ? "date" : "text");
  const shown = (p) => (hidePhone ? maskPhone(p) : p);

  return (
    <section className="dl-session">
      <div className="dl-bar">
        <div className="dl-bar-info">
          <strong>
            Active Calling Session · Lead {Math.min(queueIndex + 1, queueLeads.length)} of{" "}
            {queueLeads.length}
          </strong>
          {campaignNameForLead && (
            <span className="dl-bar-meta">Campaign: {campaignNameForLead}</span>
          )}
          <span
            className="dl-chip"
            style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}
          >
            {badge.label}
          </span>
          {isAgent && !currentLead.assigned_to && (
            <span className="pc-tag pc-tag--fu">Unassigned (Allocates on Save)</span>
          )}
          {form.callStartedAt && (
            <span className="dl-timer" role="timer">
              ● {formatDurationClock(liveSeconds)}
            </span>
          )}
        </div>
        <button type="button" className="cp-btn" disabled={savingCall} onClick={onCancelWorkspace}>
          Back to Queue
        </button>
      </div>

      <div className="dl-card" aria-busy={savingCall}>
        <div className="dl-name-row">
          <h3 className="dl-name">{customerDisplay}</h3>
          <button
            type="button"
            className="cp-btn"
            aria-expanded={prospectDetailsOpen}
            onClick={onToggleProspectDetails}
          >
            {prospectDetailsOpen ? "Hide Prospect Details ▲" : "Show Prospect Details ▼"}
          </button>
        </div>

        {prospectDetailsOpen && (
          <div className="dl-details">
            <div className="dl-details-title">Prospect details</div>
            <div className="dl-details-body">
              <div className="dl-kv">
                <strong>Name</strong>
                {editingName ? (
                  <div className="dl-kv-val">
                    <input
                      className="cp-input"
                      type="text"
                      aria-label="Name"
                      value={leadNameVal}
                      onChange={(e) => onLeadNameChange?.(e.target.value)}
                    />
                    <button type="button" className="cp-btn ss-btn-sm" onClick={() => onSetEditingName?.(false)}>
                      Done
                    </button>
                  </div>
                ) : (
                  <div className="dl-kv-val">
                    <span>{customerDisplay || "—"}</span>
                    <button type="button" className="dl-link" onClick={() => onSetEditingName?.(true)}>
                      edit
                    </button>
                  </div>
                )}
              </div>

              <div className="dl-kv">
                <strong>Campaign</strong>
                <span>{campaignNameForLead || "—"}</span>
              </div>
              <div className="dl-kv">
                <strong>Source</strong>
                <span>
                  {currentLead.source || getLeadFieldValue(currentLead, "source") || "manual"}
                </span>
              </div>
              <div className="dl-kv">
                <strong>Upload Type</strong>
                <span>
                  {currentLead.upload_type || getLeadFieldValue(currentLead, "upload_type") || "Manual"}
                </span>
              </div>
              <div className="dl-kv">
                <strong>Created At</strong>
                <span>
                  {currentLead.created_at ? new Date(currentLead.created_at).toLocaleString() : "—"}
                </span>
              </div>

              {displayedCustomFields.length > 0 && (
                <>
                  <div className="dl-sec-title">Custom Fields</div>
                  {displayedCustomFields.map((cf) => {
                    const key = cf.field_key;
                    const editable = cf.is_editable !== false;
                    const isEditingThis = Boolean(editable && editingFieldKeys[key]);
                    const currentVal =
                      key in customFieldEdits
                        ? customFieldEdits[key]
                        : getLeadFieldValue(currentLead, key);
                    const isPhoneField =
                      key === "phone" || String(cf.label || "").toLowerCase().includes("phone");

                    return (
                      <div key={cf.id || key} className="dl-kv">
                        <strong>{cf.label || key}</strong>
                        {isEditingThis && !(hidePhone && isPhoneField) ? (
                          <div className="dl-kv-val">
                            <input
                              className="cp-input"
                              type={inputType(cf.field_type)}
                              aria-label={cf.label || key}
                              value={currentVal}
                              onChange={(e) => onCustomFieldChange?.(key, e.target.value)}
                            />
                            <button
                              type="button"
                              className="cp-btn ss-btn-sm"
                              onClick={() => onToggleEditingField?.(key, false)}
                            >
                              Done
                            </button>
                          </div>
                        ) : (
                          <div className="dl-kv-val">
                            <span>
                              {currentVal !== ""
                                ? hidePhone && isPhoneField
                                  ? maskPhone(currentVal)
                                  : String(currentVal)
                                : "N/A"}
                            </span>
                            {editable && !(hidePhone && isPhoneField) && (
                              <button
                                type="button"
                                className="dl-link"
                                onClick={() => onToggleEditingField?.(key, true)}
                              >
                                edit
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        <div className="dl-sec">
          <div className="dl-sec-head">
            <strong className="dl-sec-title">History</strong>
            <span className="ss-hint">
              {leadHistory.length} total interaction(s) · showing latest{" "}
              {Math.min(leadHistory.length, 5)} (tap to expand)
            </span>
          </div>

          {leadHistory.length > 0 ? (
            <div className="dl-hist">
              {leadHistory.slice(0, 5).map((item) => {
                const isOpen = Boolean(expandedHistoryIds[item.id]);
                const tsLabel = item.timestamp
                  ? new Date(item.timestamp).toLocaleString()
                  : "Recent interaction";
                return (
                  <div key={item.id} className="dl-hist-item">
                    <button
                      type="button"
                      className="dl-hist-btn"
                      aria-expanded={isOpen}
                      onClick={() => onToggleHistoryItem?.(item.id)}
                    >
                      <span>
                        {tsLabel} · <strong>{item.disposition}</strong>
                        {item.secondaryDisposition ? ` (${item.secondaryDisposition})` : ""}
                      </span>
                      <span>{isOpen ? "Hide ▲" : "Details ▼"}</span>
                    </button>
                    {isOpen && (
                      <div className="dl-hist-body">
                        <strong>Disposition:</strong> {item.disposition || "—"}
                        {item.secondaryDisposition ? ` (${item.secondaryDisposition})` : ""} |{" "}
                        <strong>Remark:</strong> {item.comment || "—"} |{" "}
                        <strong>Duration:</strong> {item.duration || "—"}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="ss-note ss-note--empty">No previous call history for this prospect.</div>
          )}
        </div>

        <div className="dl-sec">
          <div className="dl-sec-head">
            <strong className="dl-sec-title">Call, WhatsApp, SMS &amp; Email</strong>
            <button type="button" className="cp-btn ss-btn-sm" onClick={onToggleAddingPhone}>
              + Add Another Number
            </button>
          </div>

          <div className="dl-phone">
            {canEditPrimaryPhone && editingPrimaryPhone ? (
              <>
                <input
                  className="cp-input"
                  type="tel"
                  inputMode="tel"
                  aria-label="Primary phone"
                  value={primaryPhoneVal}
                  onChange={(e) => onPrimaryPhoneChange?.(e.target.value)}
                />
                <button type="button" className="cp-btn ss-btn-sm" onClick={() => onSetEditingPrimaryPhone?.(false)}>
                  Done
                </button>
              </>
            ) : (
              <>
                <span className="dl-phone-num">{shown(primaryPhoneVal)}</span>
                <div className="dl-acts dl-acts--start">
                  {primaryPhoneVal && (
                    <button
                      type="button"
                      className="cp-btn dl-call"
                      onClick={(e) => onLocalCallClick?.(primaryPhoneVal, e)}
                    >
                      Call {shown(primaryPhoneVal)}
                    </button>
                  )}
                  {renderChannelButtons("primary", primaryPhoneVal, primaryTokens)}
                </div>
                {canEditPrimaryPhone && (
                  <button type="button" className="dl-link" onClick={() => onSetEditingPrimaryPhone?.(true)}>
                    edit number
                  </button>
                )}
              </>
            )}
          </div>

          {composerFor("primary")}

          {extraNumbers.map((altPhone, altIdx) => {
            const altKey = `alt-${altIdx}`;
            const altTokens = {
              ...primaryTokens,
              phone: altPhone,
              mobile: altPhone,
              phone_number: altPhone,
            };
            return (
              <Fragment key={altPhone}>
                <div className="dl-phone dl-phone--alt">
                  <span className="dl-phone-num">{shown(altPhone)}</span>
                  <div className="dl-acts dl-acts--start">
                    <button
                      type="button"
                      className="cp-btn dl-call"
                      onClick={(e) => onLocalCallClick?.(altPhone, e)}
                    >
                      Call {shown(altPhone)}
                    </button>
                    {renderChannelButtons(altKey, altPhone, altTokens)}
                  </div>
                </div>
                {composerFor(altKey)}
              </Fragment>
            );
          })}

          {addingPhone && (
            <div className="dl-phone">
              <input
                className="cp-input"
                type="tel"
                inputMode="tel"
                placeholder="Enter additional phone number"
                aria-label="Additional phone number"
                value={newExtraPhoneVal}
                onChange={(e) => onNewExtraPhoneChange?.(e.target.value)}
              />
              <button
                type="button"
                className="cp-btn cp-btn--primary ss-btn-sm"
                disabled={!newExtraPhoneVal.trim()}
                onClick={onAddExtraPhone}
              >
                Add
              </button>
            </div>
          )}

          {callPlacedLocal && (
            <div className="dl-dialing" role="status">
              Dialing {shown(form.phone)} ({formatDurationClock(liveSeconds)})
            </div>
          )}
        </div>

        <div className="dl-sec">
          <strong className="dl-sec-title">Disposition ({campaignNameForLead || "Campaign"})</strong>
          {loadingConfig && campaignDispositions.length === 0 ? (
            <div className="ss-note ss-note--empty" role="status">
              <span className="ss-spin" aria-hidden="true" style={{ display: "inline-block", marginRight: 8 }} />
              Loading dispositions for {campaignNameForLead || "campaign"}...
            </div>
          ) : campaignDispositions.length > 0 ? (
            <div className="dl-choices" role="radiogroup" aria-label="Disposition">
              {campaignDispositions.map((disp) => {
                const isChecked = form.disposition === disp.name;
                return (
                  <label key={disp.id || disp.name} className={`dl-choice${isChecked ? " dl-choice--on" : ""}`}>
                    <input
                      type="radio"
                      name="dialer_disposition_choice"
                      checked={isChecked}
                      onChange={() => onDispositionChange?.(disp.name)}
                    />
                    <span>{disp.name}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="ss-note ss-note--empty">
              No dispositions configured for {campaignNameForLead || "campaign"}.
            </div>
          )}

          {secondaryDispositionOptions.length > 0 && (
            <label className="dl-label">
              <span>Secondary Disposition ({form.disposition})</span>
              <select
                className="cp-select"
                value={selectedSecondaryDisposition}
                onChange={(e) => onSecondaryDispositionChange?.(e.target.value)}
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

        {showFollowUpInput && (
          <div className="dl-fu">
            <label className="dl-label">
              Future Follow-Up Date &amp; Time *
              <input
                className="cp-input"
                type="datetime-local"
                min={minFollowUpInput}
                value={form.follow_up_at}
                onChange={(e) => onFollowUpChange?.(e.target.value)}
              />
            </label>
            <div className="dl-quick">
              {[
                { label: "+5m", hrs: 5 / 60 },
                { label: "+15m", hrs: 15 / 60 },
                { label: "+1h", hrs: 1 },
                { label: "+3h", hrs: 3 },
                { label: "+1d", hrs: 24 },
                { label: "+2d", hrs: 48 },
                { label: "+3d", hrs: 72 },
              ].map(({ label, hrs }) => (
                <button key={label} type="button" onClick={() => onQuickFollowUpOffset?.(hrs)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {matchedForms.length > 0 && (
          <div className="dl-sec">
            <strong className="dl-sec-title">Form</strong>
            {matchedForms.map((fm) => (
              <div key={fm.id} className="dl-form">
                <div className="dl-form-name">{fm.name}</div>
                <div className="dl-form-grid">
                  {(fm.fields || []).map((ff) => {
                    const fieldKey = ff.key || ff.name || ff.label;
                    const val = dynamicFormValues[fieldKey] ?? "";
                    if (ff.field_type === "select") {
                      return (
                        <label key={fieldKey} className="dl-label">
                          {ff.label || fieldKey}
                          <select
                            className="cp-select"
                            value={val}
                            onChange={(e) => onDynamicFormValueChange?.(fieldKey, e.target.value)}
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
                        <div key={fieldKey} className="dl-form-wide" role="radiogroup" aria-label={ff.label || fieldKey}>
                          <div>{ff.label || fieldKey}</div>
                          <div className="dl-radios">
                            {(ff.options || []).map((opt) => (
                              <label key={opt}>
                                <input
                                  type="radio"
                                  name={`dialer_form_${fm.id}_${fieldKey}`}
                                  checked={val === opt}
                                  onChange={() => onDynamicFormValueChange?.(fieldKey, opt)}
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <label key={fieldKey} className="dl-label">
                        {ff.label || fieldKey}
                        <input
                          className="cp-input"
                          type={inputType(ff.field_type)}
                          value={val}
                          onChange={(e) => onDynamicFormValueChange?.(fieldKey, e.target.value)}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <label className="dl-label">
          <strong className="dl-sec-title">Remark</strong>
          <input
            className="cp-input"
            type="text"
            placeholder="Enter call remark..."
            value={form.notes}
            onChange={(e) => onNotesChange?.(e.target.value)}
          />
        </label>

        {validationError && (
          <div className="dl-error" role="alert">
            {validationError}
          </div>
        )}

        <div className="dl-actions">
          <button
            type="button"
            className="cp-btn cp-btn--primary"
            disabled={savingCall}
            onClick={() => onSaveCall?.({ moveToNext: true })}
          >
            {savingCall ? "Saving..." : "Save & Next Call"}
          </button>
          <button
            type="button"
            className="cp-btn"
            disabled={savingCall}
            onClick={() => onSaveCall?.({ moveToNext: false })}
          >
            Save &amp; Stop
          </button>
          <button type="button" className="cp-btn" disabled={savingCall} onClick={onCancelWorkspace}>
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
