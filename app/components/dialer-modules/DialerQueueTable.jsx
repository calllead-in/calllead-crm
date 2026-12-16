"use client";

import { useState } from "react";
import {
  getCustomFields,
  getLeadEmail,
  isOverdueOrDueFollowUp,
  maskPhone,
} from "./dialerHelpers";
import { UnifiedChannelComposerBox } from "./DialerTemplateComposers";

export default function DialerQueueTable({
  paginatedQueueLeads = [],
  projectById = {},
  nowTick,
  isAgent = false,
  agentDisplayName = "",
  whatsappTemplates = [],
  smsTemplates = [],
  emailTemplates = [],
  onRowDirectCall,
  onNotify,
}) {
  const [openComposer, setOpenComposer] = useState(null);

  function toggleComposer(rowKey, channel, payload) {
    setOpenComposer((prev) =>
      prev?.rowKey === rowKey && prev?.channel === channel
        ? null
        : { rowKey, channel, ...payload }
    );
  }

  return (
    <div className="pc-tablewrap">
      <table className="pc-table">
        <thead>
          <tr>
            <th>Prospect</th>
            <th>Campaign</th>
            <th>Phone</th>
            <th>Type / Follow-Up</th>
            <th>Created</th>
            <th style={{ textAlign: "right" }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {paginatedQueueLeads.map((lead, idx) => {
            const isFu = isOverdueOrDueFollowUp(lead, nowTick);
            const rowProj =
              projectById[lead.project_id || lead.campaign_id] || null;
            const projName = rowProj?.name || "—";
            const rowHidePhone = Boolean(rowProj?.hide_phone_numbers);
            const rowKey = `row-${lead.id || idx}`;
            const emailAddr = getLeadEmail(lead);
            const displayName = lead?.name || "Customer";
            const cf = getCustomFields(lead);

            const rowWaTemplates =
              Array.isArray(rowProj?.whatsapp_templates) &&
              rowProj.whatsapp_templates.length > 0
                ? rowProj.whatsapp_templates
                : whatsappTemplates;

            const rowTokens = {
              customer_name: displayName,
              first_name: displayName,
              customer: displayName,
              name: displayName,
              phone: lead?.phone || "",
              mobile: lead?.phone || "",
              email: emailAddr,
              customer_email: emailAddr,
              campaign_name: projName,
              campaign: projName,
              agent_name: agentDisplayName || "Agent",
              disposition: lead?.disposition || "",
              secondary_disposition:
                lead?.secondary_disposition || lead?.sub_disposition || "",
              follow_up_at: lead?.follow_up_at || "",
              remark: lead?.notes || "",
              ...(typeof cf === "object"
                ? Object.fromEntries(
                    Object.entries(cf).filter(
                      ([, v]) => typeof v === "string" || typeof v === "number"
                    )
                  )
                : {}),
            };

            const payload = {
              phone: lead.phone || "",
              email: emailAddr,
              customerName: displayName,
              hidePhone: rowHidePhone,
              waTemplates: rowWaTemplates,
              mergeTokens: rowTokens,
            };
            const isThisRowOpen = openComposer?.rowKey === rowKey;
            const pressed = (ch) => isThisRowOpen && openComposer.channel === ch;

            return (
              <tr key={lead.id || idx}>
                <td className="pc-td-name" data-label="Prospect">
                  <strong>{lead.name || "Unnamed Prospect"}</strong>
                  {isAgent && !lead.assigned_to && (
                    <span className="pc-tag pc-tag--fu dl-flag">Unassigned</span>
                  )}
                </td>
                <td data-label="Campaign">{projName}</td>
                <td data-label="Phone">
                  {rowHidePhone ? maskPhone(lead.phone) : lead.phone || "—"}
                </td>
                <td data-label="Type">
                  {isFu ? (
                    <span>
                      <span className="pc-tag pc-tag--fu">Follow-Up (Due)</span>
                      {lead.follow_up_at && (
                        <span className="dl-sub">
                          {new Date(lead.follow_up_at).toLocaleString()}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="pc-tag pc-tag--fresh">Fresh</span>
                  )}
                </td>
                <td className="pc-muted" data-label="Created">
                  {lead.created_at
                    ? new Date(lead.created_at).toLocaleDateString()
                    : "—"}
                </td>
                <td className="pc-td-act" style={{ textAlign: "right" }}>
                  <div className="dl-acts">
                    <button
                      type="button"
                      className="cp-btn dl-call"
                      onClick={() => onRowDirectCall?.(lead, rowHidePhone)}
                    >
                      Call
                    </button>
                    {lead.phone && (
                      <button
                        type="button"
                        className="pc-ch pc-ch--wa"
                        aria-pressed={pressed("whatsapp")}
                        onClick={() => toggleComposer(rowKey, "whatsapp", payload)}
                      >
                        WhatsApp
                      </button>
                    )}
                    {lead.phone && (
                      <button
                        type="button"
                        className="pc-ch pc-ch--sms"
                        aria-pressed={pressed("sms")}
                        onClick={() => toggleComposer(rowKey, "sms", payload)}
                      >
                        SMS
                      </button>
                    )}
                    <button
                      type="button"
                      className="pc-ch pc-ch--email"
                      aria-pressed={pressed("email")}
                      onClick={() => toggleComposer(rowKey, "email", payload)}
                    >
                      Email
                    </button>
                  </div>

                  {isThisRowOpen && (
                    <UnifiedChannelComposerBox
                      channel={openComposer.channel}
                      phone={openComposer.phone}
                      email={openComposer.email}
                      customerName={openComposer.customerName}
                      hidePhone={openComposer.hidePhone}
                      waTemplates={openComposer.waTemplates}
                      smsTemplates={smsTemplates}
                      emailTemplates={emailTemplates}
                      mergeTokens={openComposer.mergeTokens}
                      onClose={() => setOpenComposer(null)}
                      onNotify={onNotify}
                    />
                  )}
                </td>
              </tr>
            );
          })}
          {paginatedQueueLeads.length === 0 && (
            <tr>
              <td colSpan="6" className="pc-note pc-td-note">
                No pending calls match the selected campaigns and filters.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
