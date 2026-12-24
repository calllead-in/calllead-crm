"use client";
// The one calling page. Prospects, Pending Calls and Dialer all use it, so change the layout here only.
// It only draws the screen: loading, saving and call logic stay in each parent.
// Each parent passes its own contact row (renderContact) and bottom buttons (actions).
import { useEffect, useRef, useState } from "react";
import CallSourceBadge from "@/app/components/CallSourceBadge";
import LeadChatHistory from "@/app/components/prospects/LeadChatHistory";

const QUICK_OFFSETS = [
  { label: "+5m", hours: 5 / 60 },
  { label: "+15m", hours: 15 / 60 },
  { label: "+1h", hours: 1 },
  { label: "+3h", hours: 3 },
  { label: "+1d", hours: 24 },
  { label: "+2d", hours: 48 },
  { label: "+3d", hours: 72 },
];

const inputType = (t) => (t === "number" ? "number" : t === "date" ? "date" : "text");

function History({ items, expandedIds, onToggle }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, 3);
  return (
    <details className="cw-fold">
      <summary className="cw-title">History ({items.length})</summary>
      <div className="cw-stack-6">
        <div className="cw-bar-plain">
          <span className="cw-muted-sm">
            {items.length} total interaction(s) · showing {showAll ? "all" : `latest ${Math.min(3, items.length)}`} (tap to expand)
          </span>
          {items.length > 3 && (
            <button type="button" className="cw-history-toggle" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show latest 3" : `Show all ${items.length} interactions`}
            </button>
          )}
        </div>

        {shown.length === 0 && <div className="cw-empty">No previous call history for this prospect.</div>}
        {shown.map((item) => {
          const isOpen = Boolean(expandedIds[item.id]);
          return (
            <div key={item.id} className="cw-history">
              <button type="button" className="cw-history-toggle" aria-expanded={isOpen} onClick={() => onToggle(item.id)}>
                <span>
                  {item.timestamp ? new Date(item.timestamp).toLocaleString() : "Recent interaction"} · <strong>{item.disposition}</strong>
                  {item.secondaryDisposition ? ` (${item.secondaryDisposition})` : ""}
                  <CallSourceBadge source={item.source} direction={item.direction} call_outcome={item.call_outcome} call_direction={item.call_direction} call_status={item.call_status} />
                </span>
                <span>{isOpen ? "Hide details ▲" : "View details ▼"}</span>
              </button>
              {isOpen && (
                <div className="cw-history-body">
                  <div><strong>Disposition:</strong> {item.disposition || "—"}</div>
                  {item.secondaryDisposition && (
                    <div><strong>Secondary Disposition:</strong> {item.secondaryDisposition}</div>
                  )}
                  <div><strong>Comment / Remark:</strong> {item.comment || "—"}</div>
                  <div><strong>Call Duration:</strong> {item.duration || "—"}</div>
                  {item.details && <div><strong>Call Info:</strong> {item.details}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}

export default function CallingPage({
  leadId, busy = false, barInfo, backLabel, onBack,
  // name and details
  title, nameValue, editingName, onNameChange, onEditName, followUpLabel,
  detailsOpen, onToggleDetails, detailRows = [],
  fields = [], getFieldValue, fieldEdits = {}, editingKeys = {}, onFieldChange, onEditField,
  savedForm = {}, savedFormName, hidePhone = false, mask,
  // numbers
  primaryPhone, canEditPhone, editingPhone, onPhoneChange, onEditPhone, renderContact,
  extraNumbers = [], addingNumber, onToggleAddNumber, newNumber, onNewNumberChange, onAddNumber, callNote,
  // disposition and form
  radioName, dispositions = [], dispositionLoading, disposition, onDisposition,
  secondaryOptions = [], secondary, onSecondary,
  forms = [], formValues = {}, onFormValue,
  showFollowUp, followUp, minFollowUp, onFollowUp, onQuickFollowUp, remark, onRemark,
  // history and bottom bar
  history = [], expandedIds = {}, onToggleHistory, error, actions,
  followUpRequired = true, remarkRows,
}) {
  const isPhone = (key, label) => key === "phone" || String(label || "").toLowerCase().includes("phone");

  // Keys 1-9 pick a disposition, except while typing or in a dialog.
  const rootRef = useRef(null);
  useEffect(() => {
    function onKey(e) {
      if (busy || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      if (e.target.closest?.('input:not([type="radio"]), textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const radio = rootRef.current?.querySelectorAll('.cw-radios input[type="radio"]')[Number(e.key) - 1];
      if (!radio || !radio.offsetParent) return;
      e.preventDefault();
      radio.click();
      radio.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy]);

  return (
    <section ref={rootRef} className="cw-stack-14 cl-callpage" aria-busy={busy}>
      <div className="cw-bar">
        <div className="cl-barinfo">{barInfo}</div>
        <button type="button" onClick={onBack} disabled={busy} className="cw-btn-ghost-lg">
          {backLabel}
        </button>
      </div>

      <div className="cw-card">
        <div className="cw-head">
          <div className="cw-stack-4">
            <h3 className="cw-name">{title}</h3>
            {followUpLabel && <div className="cw-warn">Follow-up scheduled for: {followUpLabel}</div>}
          </div>
          <button type="button" aria-expanded={detailsOpen} onClick={onToggleDetails} className={`cw-btn-details${detailsOpen ? " is-open" : ""}`}>
            {detailsOpen ? "Hide Prospect Details ▲" : "Show Prospect Details ▼"}
          </button>
        </div>

        {detailsOpen && (
          <div className="cw-details">
            <div className="cw-details-head">Prospect details</div>
            <div className="cw-details-body">
              <div className="cw-kv-mid">
                <strong className="cw-key">Name</strong>
                {editingName ? (
                  <div className="cw-inline">
                    <input type="text" aria-label="Name" value={nameValue} onChange={(e) => onNameChange(e.target.value)} className="cw-input-md" />
                    <button type="button" onClick={() => onEditName(false)} className="cw-btn-soft">Done</button>
                  </div>
                ) : (
                  <div className="cw-inline-10">
                    <span>{nameValue || "—"}</span>
                    {onEditName && <button type="button" onClick={() => onEditName(true)} className="cw-btn-mini">edit</button>}
                  </div>
                )}
              </div>

              {detailRows.map(([label, value]) => (
                <div className="cw-kv" key={label}>
                  <strong className="cw-key">{label}</strong>
                  <span className="cw-value">{value}</span>
                </div>
              ))}
              <div className="cw-kv">
                <strong className="cw-key">Follow-Up Detail</strong>
                <span className={`cw-due${followUpLabel ? " is-due" : ""}`}>
                  {followUpLabel ? `Follow-up on ${followUpLabel}` : "No follow-up set"}
                </span>
              </div>

              <div className="cw-section">
                {onFieldChange && <div className="cw-sub">Custom Fields</div>}
                {fields.map((cf, i) => {
                  const key = cf.field_key || cf.key || `custom_${i}`;
                  const locked = hidePhone && isPhone(key, cf.label);
                  const editable = cf.is_editable !== false && !locked;
                  const value = key in fieldEdits ? fieldEdits[key] : getFieldValue(key);
                  return (
                    <div key={cf.id || key} className="cw-kv-mid">
                      <strong className="cw-key">{cf.label || key}</strong>
                      {editable && editingKeys[key] ? (
                        <div className="cw-inline">
                          {cf.field_type === "select" ? (
                            <select aria-label={cf.label || key} value={value} onChange={(e) => onFieldChange(key, e.target.value)} className="cw-select">
                              <option value="">-- Select --</option>
                              {(cf.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                          ) : (
                            <input type={inputType(cf.field_type)} aria-label={cf.label || key} value={value} onChange={(e) => onFieldChange(key, e.target.value)} className="cw-input-sm" />
                          )}
                          <button type="button" onClick={() => onEditField(key, false)} className="cw-btn-soft">Done</button>
                        </div>
                      ) : (
                        <div className="cw-inline-10">
                          <span>{value !== "" ? (locked ? mask(value) : String(value)) : "N/A"}</span>
                          {editable && (
                            <button type="button" onClick={() => onEditField(key, true)} className="cw-btn-mini">edit</button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {onFieldChange && fields.length === 0 && <div className="cw-muted">No custom fields configured for this campaign.</div>}

                {Object.keys(savedForm).length > 0 && (
                  <details className="cw-section-dashed">
                    <summary className="cw-sub-teal">Saved Form Data{savedFormName ? ` (${savedFormName})` : ""}</summary>
                    {Object.entries(savedForm).map(([k, v]) => (
                      <div key={k} className="cw-kv">
                        <strong className="cw-key">{k}</strong>
                        <span>{hidePhone && k.toLowerCase().includes("phone") ? mask(v) : String(v)}</span>
                      </div>
                    ))}
                  </details>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="cw-stack-8">
          <div className="cw-bar-plain">
            <strong className="cw-title">Call</strong>
            {onToggleAddNumber && (
            <button type="button" aria-expanded={addingNumber} onClick={onToggleAddNumber} className="cw-btn-soft-dark">
              {addingNumber ? "Close Secondary Number" : "+ Add Another Number"}
            </button>
            )}
          </div>

          <div className="cw-call-row">
            {canEditPhone && editingPhone ? (
              <>
                <input type="tel" inputMode="tel" aria-label="Primary phone number" value={primaryPhone} onChange={(e) => onPhoneChange(e.target.value)} className="cw-input-sm-2" />
                <button type="button" onClick={() => onEditPhone(false)} className="cw-btn-soft">Done</button>
              </>
            ) : (
              <>
                {!primaryPhone && <strong>No primary number</strong>}
                {primaryPhone && renderContact(primaryPhone, "primary")}
                {canEditPhone && (
                  <button type="button" onClick={() => onEditPhone(true)} className="cw-btn-mini-dark">edit number</button>
                )}
              </>
            )}
          </div>

          {extraNumbers.map((num, idx) => (
            <div key={`${num}-${idx}`} className="cw-call-row">
              <span className="cw-muted-sm">(Secondary)</span>
              {renderContact(num, `secondary-${idx}`)}
            </div>
          ))}

          {addingNumber && (
            <div className="cw-row-mt">
              <input type="tel" inputMode="tel" aria-label="Additional phone number" placeholder="Enter additional phone number..." value={newNumber} onChange={(e) => onNewNumberChange(e.target.value)} className="cw-input-alt" />
              <button type="button" onClick={onAddNumber} disabled={!newNumber.trim()} className="cw-btn-blue">Add Number</button>
            </div>
          )}
          {callNote}
        </div>

        <div className="cw-stack-8">
          <strong className="cw-title">Disposition</strong>
          {dispositions.length > 0 ? (
            <div className="cw-radios" role="radiogroup" aria-label="Disposition">
              {dispositions.map((d) => (
                <label key={d.id || d.name} className="cw-radio">
                  <input type="radio" name={radioName} value={d.name} checked={disposition === d.name} onChange={() => onDisposition(d.name)} />
                  <span>{d.name}</span>
                </label>
              ))}
            </div>
          ) : dispositionLoading ? (
            <div className="cw-empty" role="status">{dispositionLoading}</div>
          ) : (
            <div className="cw-alert">No disposition configured for this campaign.</div>
          )}

          {secondaryOptions.length > 0 && (
            <label className="cw-outcome">
              <span>Secondary Disposition ({disposition})</span>
              <select value={secondary} onChange={(e) => onSecondary(e.target.value)} className="cw-select-lg">
                {secondaryOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </label>
          )}
        </div>

        {forms.length > 0 && (
          <div className="cw-panel">
            <strong className="cw-title">Form</strong>
            {forms.map((fm) => (
              <div key={fm.id} className="cw-stack-8">
                <div className="cw-subhead">{fm.name}</div>
                <div className="cw-form-grid">
                  {(fm.fields || []).map((ff) => {
                    const key = ff.key || ff.name || ff.label;
                    const val = formValues[key] ?? "";
                    if (ff.field_type === "radio") {
                      return (
                        <div key={key} className="cw-label" role="radiogroup" aria-label={ff.label || key}>
                          <div>{ff.label || key}</div>
                          <div className="cw-choices">
                            {(ff.options || []).map((opt) => (
                              <label key={opt} className="cw-choice">
                                <input type="radio" name={`${radioName}_${fm.id}_${key}`} checked={val === opt} onChange={() => onFormValue(key, opt)} /> {opt}
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <label key={key} className="cw-label">
                        {ff.label || key}
                        {ff.field_type === "select" ? (
                          <select value={val} onChange={(e) => onFormValue(key, e.target.value)} className="cw-control">
                            <option value="">-- Select --</option>
                            {(ff.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                          </select>
                        ) : (
                          <input type={inputType(ff.field_type)} value={val} onChange={(e) => onFormValue(key, e.target.value)} className="cw-control-2" />
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="cw-split">
          {showFollowUp && (
            <div className={`cw-callback${error ? " is-invalid" : ""}`}>
              <label className="cw-label-2">
                {followUpRequired ? "Future Follow-Up Date & Time * (Current or Future Only)" : "Next follow-up date & time (optional)"}
                <input type="datetime-local" min={minFollowUp} value={followUp} onChange={(e) => onFollowUp(e.target.value)} className="cw-control-2" />
              </label>
              <div className="cw-chips">
                {QUICK_OFFSETS.map((p) => (
                  <button key={p.label} type="button" onClick={() => onQuickFollowUp(p.hours)} className="cw-chip">{p.label}</button>
                ))}
              </div>
            </div>
          )}
          <label className="cw-label-2">
            Remark
            {remarkRows ? (
              <textarea rows={remarkRows} placeholder="Enter call remark..." value={remark} onChange={(e) => onRemark(e.target.value)} className="cw-control-3" />
            ) : (
              <input type="text" placeholder="Enter call remark..." value={remark} onChange={(e) => onRemark(e.target.value)} className="cw-control-3" />
            )}
          </label>
        </div>

        {/* keyed by lead so it closes again when the next lead opens */}
        {history && <History key={leadId} items={history} expandedIds={expandedIds} onToggle={onToggleHistory} />}
        <LeadChatHistory leadId={leadId} />

        {error && <div role="alert" className="cw-error">{error}</div>}
        <div className="cw-actions">{actions}</div>
      </div>
    </section>
  );
}
