"use client";

import { getLeadSource } from "@/lib/leadOrigin";
import { useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import useCampaignStatuses from "@/lib/useCampaignStatuses";
import { resolveLinkedStatus } from "@/lib/dispositionConfig";
import {
  extractSecondaryOptions,
  formatCreatedDateTime,
  formatFollowUpLabel,
  getCustomFields,
  getLeadFieldValue,
  getSecondaryDisposition,
  getUploadTypeLabel,
  maskPhone,
  toLocalDateTimeInputValue,
} from "@/lib/prospectHelpers";

export default function ProspectEditForm({
  session,
  profile,
  selectedTenantScope,
  lead,
  hidePhoneNumbers = false,
  callFields = [],
  campaignDispositions = [],
  allSecondaryDispositionChoices = [],
  minAllowedFollowUpInput,
  onClose,
  onPatchLeads,
  onReload,
  onNotify,
}) {
  const initialCustom = useMemo(() => {
    const cf = getCustomFields(lead);
    const mappedCustom = {};
    for (const item of callFields || []) {
      if (item?.field_key) {
        mappedCustom[item.field_key] = getLeadFieldValue(lead, item.field_key);
      }
    }
    return { ...cf, ...mappedCustom };
  }, [lead, callFields]);

  const [editForm, setEditForm] = useState(() => ({
    name: lead.name || "",
    phone: lead.phone || "",
    email: lead.email || "",
    source: getLeadSource(lead),
    status: lead.status || "new",
    disposition: lead.disposition || "",
    secondary_disposition: String(getSecondaryDisposition(lead) || ""),
    follow_up_at: lead.follow_up_at
      ? toLocalDateTimeInputValue(lead.follow_up_at)
      : "",
    amount: String(getLeadFieldValue(lead, "amount") || ""),
    remark: String(getLeadFieldValue(lead, "remark") || lead.notes || ""),
    serial_number: String(getLeadFieldValue(lead, "serial_number") || ""),
    customFields: initialCustom,
  }));
  const [editValidationError, setEditValidationError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Statuses configured for this lead's campaign (built-in list if none).
  const { statuses: campaignStatuses } = useCampaignStatuses(
    session?.access_token || "",
    String(lead?.project_id || lead?.campaign_id || "")
  );
  const statusChoices = useMemo(() => {
    const names = campaignStatuses.map((st) => st.name);
    const current = String(editForm.status || "").trim();
    return current && !names.some((n) => n.toLowerCase() === current.toLowerCase())
      ? [...names, current]
      : names;
  }, [campaignStatuses, editForm.status]);

  // Picking a disposition / secondary applies its linked status (still editable).
  function linkedStatusFor(dispName, secName) {
    const obj = campaignDispositions.find(
      (d) => d.name.toLowerCase() === String(dispName || "").toLowerCase()
    );
    return obj ? resolveLinkedStatus(obj, secName) : "";
  }

  const editSecondaryOptions = useMemo(() => {
    const matched = campaignDispositions.find(
      (d) =>
        d.name.toLowerCase() === String(editForm.disposition || "").toLowerCase()
    );
    return extractSecondaryOptions(matched);
  }, [campaignDispositions, editForm.disposition]);

  const editableCustomFields = useMemo(
    () =>
      (callFields || []).filter(
        (cf) => !["amount", "remark", "serial_number"].includes(cf?.field_key)
      ),
    [callFields]
  );

  const fixedUploadType = getUploadTypeLabel(lead);
  const fixedCreatedAt = formatCreatedDateTime(lead);
  const currentFollowUpDisplay = editForm.follow_up_at
    ? new Date(editForm.follow_up_at).toLocaleString()
    : formatFollowUpLabel(lead);

  async function handleSaveEditedLead(e) {
    e.preventDefault();
    if (!lead?.id) return;

    const trimmedFollowUp = String(editForm.follow_up_at || "").trim();
    let nextFollowUpIso = null;
    if (trimmedFollowUp) {
      const selectedMs = new Date(trimmedFollowUp).getTime();
      const earliestMs = new Date(toLocalDateTimeInputValue(Date.now())).getTime();
      if (Number.isNaN(selectedMs) || selectedMs < earliestMs) {
        setEditValidationError(
          "Backdated follow-ups are not allowed. Choose current time or a future time, or clear the field."
        );
        return;
      }
      nextFollowUpIso = new Date(selectedMs).toISOString();
    }

    setEditValidationError("");
    setSavingEdit(true);
    try {
      const cleanSecDisp = String(editForm.secondary_disposition || "").trim();
      const mergedCustom = {
        ...getCustomFields(lead),
        ...editForm.customFields,
        secondary_disposition: cleanSecDisp,
        sub_disposition: cleanSecDisp,
        ...(editForm.amount !== "" ? { amount: editForm.amount } : {}),
        ...(editForm.remark !== "" ? { remark: editForm.remark } : {}),
        ...(editForm.serial_number !== ""
          ? { serial_number: editForm.serial_number }
          : {}),
      };

      // Keep the Source box and the campaign's "Lead Source" field the same; the one edited wins.
      const typedSource = editForm.source.trim();
      const nextSource =
        typedSource !== getLeadSource(lead)
          ? typedSource
          : String(mergedCustom.lead_source || "").trim() || typedSource;
      if ("lead_source" in mergedCustom) mergedCustom.lead_source = nextSource;

      // A follow-up date only forces "follow_up" on the plain built-in statuses;
      // a status the user (or a disposition link) chose explicitly is kept.
      const lowerStatus = String(editForm.status || "").trim().toLowerCase();
      const nextStatus = nextFollowUpIso
        ? ["", "new", "contacted"].includes(lowerStatus)
          ? "follow_up"
          : editForm.status
        : lowerStatus === "follow_up"
        ? "contacted"
        : editForm.status || "new";

      const patchPayload = {
        name: editForm.name.trim() || lead.name,
        phone: hidePhoneNumbers
          ? lead.phone
          : editForm.phone.trim() || lead.phone,
        email: editForm.email.trim() || null,
        source: nextSource || null,
        status: nextStatus,
        disposition: editForm.disposition || null,
        secondary_disposition: cleanSecDisp || null,
        sub_disposition: cleanSecDisp || null,
        follow_up_at: nextFollowUpIso,
        notes: editForm.remark.trim() || null,
        amount: editForm.amount,
        remark: editForm.remark,
        serial_number: editForm.serial_number,
        custom_fields: mergedCustom,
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
            ...(profile?.role === "super_admin" && selectedTenantScope
              ? { tenant_id: selectedTenantScope }
              : {}),
          }),
        });
        if (!res.ok) {
          onNotify?.(res.data?.error || "Failed to update prospect details.");
          return;
        }
      }

      onPatchLeads?.([lead.id], patchPayload);
      onNotify?.(
        `Updated details for ${
          patchPayload.name ||
          (hidePhoneNumbers ? maskPhone(patchPayload.phone) : patchPayload.phone)
        }.`
      );
      onClose?.();
      await onReload?.();
    } finally {
      setSavingEdit(false);
    }
  }

  const set = (key) => (e) => setEditForm((f) => ({ ...f, [key]: e.target.value }));
  const setCustom = (key) => (e) =>
    setEditForm((f) => ({
      ...f,
      customFields: { ...f.customFields, [key]: e.target.value },
    }));

  return (
    <section className="pe-wrap">
      <div className="pe-head">
        <div>
          <h3 className="pe-title">
            Edit Prospect — {lead.name || (hidePhoneNumbers ? maskPhone(lead.phone) : lead.phone)}
          </h3>
          <div className="pe-sub">
            Update prospect fields below and save to return to Prospects Browse.
          </div>
          {currentFollowUpDisplay && (
            <span className="pe-fu">Follow-up scheduled for: {currentFollowUpDisplay}</span>
          )}
        </div>

        <button type="button" className="cp-btn" disabled={savingEdit} onClick={onClose}>
          ← Back to Prospects Browse
        </button>
      </div>

      <form className="pe-form" onSubmit={handleSaveEditedLead} aria-busy={savingEdit}>
        <div className="pf-grid">
          <label className="dl-label">
            Customer Name
            <input
              className="cp-input"
              type="text"
              required
              disabled={savingEdit}
              value={editForm.name}
              onChange={set("name")}
            />
          </label>

          {hidePhoneNumbers ? (
            <div className="pe-ro">
              <div>Phone Number (Hidden)</div>
              <div className="pe-ro-val">{maskPhone(lead.phone)}</div>
            </div>
          ) : (
            <label className="dl-label">
              Phone Number
              <input
                className="cp-input"
                type="tel"
                inputMode="tel"
                required
                disabled={savingEdit}
                value={editForm.phone}
                onChange={set("phone")}
              />
            </label>
          )}

          <label className="dl-label">
            Email
            <input
              className="cp-input"
              type="email"
              inputMode="email"
              disabled={savingEdit}
              value={editForm.email}
              onChange={set("email")}
            />
          </label>

          <label className="dl-label">
            Source
            <input
              className="cp-input"
              type="text"
              disabled={savingEdit}
              value={editForm.source}
              onChange={set("source")}
            />
          </label>

          <div className="pe-ro">
            <div>Upload Type (Read-Only)</div>
            <div className="pe-ro-val">{fixedUploadType}</div>
          </div>

          <div className="pe-ro">
            <div>Created At (Read-Only)</div>
            <div className="pe-ro-val">{fixedCreatedAt}</div>
          </div>

          <label className="dl-label">
            Amount
            <input
              className="cp-input"
              type="text"
              disabled={savingEdit}
              value={editForm.amount}
              onChange={set("amount")}
            />
          </label>

          <label className="dl-label">
            Serial Number
            <input
              className="cp-input"
              type="text"
              disabled={savingEdit}
              value={editForm.serial_number}
              onChange={set("serial_number")}
            />
          </label>

          <label className="dl-label">
            Status
            <select
              className="cp-select"
              disabled={savingEdit}
              value={editForm.status}
              onChange={set("status")}
            >
              {statusChoices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="dl-label">
            Disposition
            <select
              className="cp-select"
              disabled={savingEdit}
              value={editForm.disposition}
              onChange={(e) => {
                const nextDisp = e.target.value;
                const matched = campaignDispositions.find(
                  (d) => d.name.toLowerCase() === nextDisp.toLowerCase()
                );
                const secOpts = extractSecondaryOptions(matched);
                setEditForm((f) => {
                  const nextSec = secOpts.includes(f.secondary_disposition)
                    ? f.secondary_disposition
                    : secOpts[0] || "";
                  const linked = linkedStatusFor(nextDisp, nextSec);
                  return {
                    ...f,
                    disposition: nextDisp,
                    secondary_disposition: nextSec,
                    ...(linked ? { status: linked } : {}),
                  };
                });
              }}
            >
              <option value="">-- None --</option>
              {campaignDispositions.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="dl-label">
            Secondary Disposition
            <select
              className="cp-select"
              disabled={savingEdit}
              value={editForm.secondary_disposition}
              onChange={(e) => {
                const nextSec = e.target.value;
                setEditForm((f) => {
                  const linked = linkedStatusFor(f.disposition, nextSec);
                  return {
                    ...f,
                    secondary_disposition: nextSec,
                    ...(linked ? { status: linked } : {}),
                  };
                });
              }}
            >
              <option value="">-- None --</option>
              {(editSecondaryOptions.length > 0
                ? editSecondaryOptions
                : allSecondaryDispositionChoices
              ).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <div className="dl-label">
            <div className="pe-label-row">
              <span>Follow-Up Date &amp; Time</span>
              {editForm.follow_up_at && (
                <button
                  type="button"
                  className="dl-link"
                  disabled={savingEdit}
                  onClick={() => {
                    setEditForm((f) => ({ ...f, follow_up_at: "" }));
                    setEditValidationError("");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            <input
              className="cp-input"
              type="datetime-local"
              aria-label="Follow-up date and time"
              min={minAllowedFollowUpInput}
              disabled={savingEdit}
              value={editForm.follow_up_at}
              onChange={(e) => {
                const picked = e.target.value;
                const earliest = toLocalDateTimeInputValue(Date.now());
                if (picked && picked < earliest) {
                  setEditForm((f) => ({ ...f, follow_up_at: earliest }));
                  setEditValidationError("Cannot pick a past date/time. Reset to current time.");
                  return;
                }
                setEditValidationError("");
                setEditForm((f) => ({
                  ...f,
                  follow_up_at: picked,
                  ...(picked &&
                  ["", "new", "contacted"].includes(String(f.status || "").trim().toLowerCase())
                    ? { status: "follow_up" }
                    : {}),
                }));
              }}
            />
          </div>

          <label className="dl-label ss-span">
            Remark / Notes
            <input
              className="cp-input"
              type="text"
              disabled={savingEdit}
              value={editForm.remark}
              onChange={set("remark")}
            />
          </label>
        </div>

        {editValidationError && (
          <div className="dl-error" role="alert">
            {editValidationError}
          </div>
        )}

        {editableCustomFields.length > 0 && (
          <div className="pe-custom">
            <strong className="dl-sec-title">Campaign Custom Fields</strong>
            <div className="pf-grid">
              {editableCustomFields.map((cf) => {
                const key = cf.field_key;
                const val = editForm.customFields?.[key] ?? "";
                return (
                  <label key={cf.id || key} className="dl-label">
                    {cf.label || key}
                    {cf.field_type === "select" ? (
                      <select
                        className="cp-select"
                        disabled={savingEdit}
                        value={val}
                        onChange={setCustom(key)}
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
                        className="cp-input"
                        type={
                          cf.field_type === "number" ? "number" : cf.field_type === "date" ? "date" : "text"
                        }
                        disabled={savingEdit}
                        value={val}
                        onChange={setCustom(key)}
                      />
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="pe-actions">
          <button type="submit" className="cp-btn cp-btn--primary" disabled={savingEdit}>
            {savingEdit ? "Saving..." : "Save"}
          </button>
          <button type="button" className="cp-btn" disabled={savingEdit} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
