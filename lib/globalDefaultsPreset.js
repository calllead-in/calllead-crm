// Industry-standard starter setup for new campaigns (telecalling / lead
// management). Loaded by "Load New Defaults" in Global Settings; the super
// admin can edit everything and click "Save Global Settings" to keep it.
// Call result: connected = a person was reached, not_connected = no live
// conversation (switched off, busy, RNR, wrong number...).

const C = "connected";
const N = "not_connected";

// [name, followUp, linkedStatus ("" = same as primary), callResult ("" = same as primary)]
function disp(name, { result, status, secs }) {
  const config = secs.map(([n, fu, st = "", cr = ""]) => ({
    name: n,
    requires_followup: fu,
    linked_status: st === status ? "" : st,
    call_result: cr,
  }));
  return {
    name,
    requires_followup: config.some((s) => s.requires_followup),
    linked_status: status,
    call_result: result,
    secondary_options: secs.map((s) => s[0]),
    secondary_config: config,
  };
}

export const PRESET_STATUSES = [
  { name: "new", status_type: "open" },
  { name: "attempting", status_type: "open" },
  { name: "contacted", status_type: "open" },
  { name: "qualified", status_type: "open" },
  { name: "follow_up", status_type: "follow_up" },
  { name: "appointment_set", status_type: "follow_up" },
  { name: "negotiation", status_type: "open" },
  { name: "converted", status_type: "closed" },
  { name: "lost", status_type: "closed" },
  { name: "not_interested", status_type: "closed" },
  { name: "invalid", status_type: "closed" },
  { name: "dnd", status_type: "closed" },
  { name: "closed", status_type: "closed" },
];

export const PRESET_DISPOSITIONS = [
  disp("Not Reachable", {
    result: N,
    status: "attempting",
    secs: [["Switched Off", true], ["Out of Coverage", true], ["Network Issue", true]],
  }),
  disp("No Answer", {
    result: N,
    status: "attempting",
    secs: [["RNR", true], ["Busy", true], ["Call Rejected", true], ["Voicemail", true]],
  }),
  disp("Invalid Number", {
    result: N,
    status: "invalid",
    secs: [["Wrong Number", false], ["Number Does Not Exist", false], ["Landline / Fax", false]],
  }),
  disp("Interested", {
    result: C,
    status: "qualified",
    secs: [
      ["Demo Requested", true, "appointment_set"],
      ["Quote Requested", true, "negotiation"],
      ["Site Visit", true, "appointment_set"],
      ["Send Details", true, "follow_up"],
      ["Ready to Buy", true, "negotiation"],
    ],
  }),
  disp("Callback Requested", {
    result: C,
    status: "follow_up",
    secs: [["Call Later Today", true], ["Call Tomorrow", true], ["Specific Date & Time", true], ["Customer Busy Now", true]],
  }),
  disp("Follow Up", {
    result: C,
    status: "follow_up",
    secs: [["Morning", true], ["Evening", true], ["Callback Scheduled", true]],
  }),
  disp("Need More Info", {
    result: C,
    status: "contacted",
    secs: [
      ["Brochure on WhatsApp", true, "follow_up"],
      ["Pricing on Email", true, "follow_up"],
      ["Technical Query", true, "follow_up"],
      ["Discussing Internally", true, "follow_up"],
    ],
  }),
  disp("Wrong Person", {
    result: C,
    status: "contacted",
    secs: [
      ["Referred to Another Person", true, "follow_up"],
      ["Decision Maker Unavailable", true, "follow_up"],
      ["Language Barrier", true, "follow_up"],
    ],
  }),
  disp("Not Interested", {
    result: C,
    status: "not_interested",
    secs: [
      ["Price High", false],
      ["Using Competitor", false],
      ["Not Looking Now", true, "follow_up"],
      ["No Requirement", false],
      ["Bad Past Experience", false],
    ],
  }),
  disp("Not Qualified", {
    result: C,
    status: "lost",
    secs: [["Out of Service Area", false], ["Budget Mismatch", false], ["Not Eligible", false]],
  }),
  disp("Do Not Call", {
    result: C,
    status: "dnd",
    secs: [["DND Request", false], ["Complaint Raised", false]],
  }),
  disp("Close", {
    result: C,
    status: "closed",
    secs: [["Converted", false, "converted"], ["Closed Lost", false, "lost"], ["Duplicate Lead", false, "closed"]],
  }),
];

const sel = (key, label, options) => ({ key, label, field_type: "select", options, allow_customer_edit: true });
const txt = (key, label) => ({ key, label, field_type: "text", options: [], allow_customer_edit: true });
const dat = (key, label) => ({ key, label, field_type: "date", options: [], allow_customer_edit: true });
const num = (key, label) => ({ key, label, field_type: "number", options: [], allow_customer_edit: true });

export const PRESET_FORMS = [
  {
    id: "global-form-interested",
    name: "Interested - Requirement Capture",
    linked_dispositions: ["Interested"],
    fields: [
      txt("product_interest", "Product / Service of Interest"),
      sel("budget_range", "Budget Range", ["Below 50K", "50K - 2L", "2L - 10L", "Above 10L"]),
      sel("purchase_timeline", "Purchase Timeline", ["Immediate", "Within 1 month", "1 - 3 months", "3+ months"]),
      sel("decision_maker", "Is Decision Maker", ["Yes", "No", "Influencer"]),
      dat("next_action_date", "Next Action Date"),
    ],
  },
  {
    id: "global-form-callback",
    name: "Callback / Follow-Up Details",
    linked_dispositions: ["Callback Requested", "Follow Up", "Need More Info"],
    fields: [
      dat("callback_date", "Callback Date"),
      sel("preferred_time", "Preferred Time", ["Morning", "Afternoon", "Evening"]),
      sel("preferred_channel", "Preferred Channel", ["Call", "WhatsApp", "Email"]),
      txt("reason_or_notes", "Notes"),
    ],
  },
  {
    id: "global-form-lost-reason",
    name: "Not Interested / Not Qualified - Reason",
    linked_dispositions: ["Not Interested", "Not Qualified"],
    fields: [
      sel("lost_reason", "Primary Reason", ["Price", "Competitor", "No Need", "Timing", "Trust", "Other"]),
      txt("competitor_name", "Competitor Name"),
      txt("reason_or_notes", "Notes"),
    ],
  },
  {
    id: "global-form-referral",
    name: "Wrong Person - Referral Details",
    linked_dispositions: ["Wrong Person"],
    fields: [
      txt("referred_name", "Referred Contact Name"),
      txt("referred_phone", "Referred Phone"),
      txt("referred_designation", "Designation"),
      txt("best_time", "Best Time to Reach"),
    ],
  },
  {
    id: "global-form-dnd",
    name: "Do Not Call - Request Details",
    linked_dispositions: ["Do Not Call"],
    fields: [
      sel("dnd_scope", "Stop Contact On", ["All channels", "Calls only", "WhatsApp / SMS only", "Email only"]),
      txt("reason_or_notes", "Reason"),
    ],
  },
  {
    id: "global-form-close",
    name: "Close - Conversion Details",
    linked_dispositions: ["Close"],
    fields: [
      num("deal_value", "Deal Value"),
      txt("product_sold", "Product / Plan Sold"),
      sel("payment_mode", "Payment Mode", ["Online", "Cheque", "Cash", "EMI / Finance"]),
      dat("closure_date", "Closure Date"),
    ],
  },
];

const base = { variable_mode: "variable_and_fixed", fixed_value: "SmartCall", allow_customer_edit: true };
let n = 0;
const tpl = (prefix, name, body, extra = {}) => ({ id: `global-${prefix}-${++n}`, name, body, ...base, ...extra });

export const PRESET_WHATSAPP = [
  tpl("wa", "Missed Call - Not Reachable", "Hello {{customer_name}}, this is {{agent_name}} from {{campaign_name}}. I tried reaching you but could not connect. Please let me know a convenient time to talk.", { category: "followup" }),
  tpl("wa", "Thanks & Info Share", "Hi {{customer_name}}, thank you for speaking with {{agent_name}}. As discussed, here are the details about {{campaign_name}}. Please reply here if you have any questions.", { category: "info" }),
  tpl("wa", "Callback Confirmation", "Hello {{customer_name}}, as requested, we will call you back on {{follow_up_at}}. - {{agent_name}}, {{campaign_name}}", { category: "followup" }),
  tpl("wa", "Appointment / Demo Confirmation", "Hi {{customer_name}}, your appointment for {{campaign_name}} is confirmed for {{follow_up_at}}. Please reply to reschedule. - {{agent_name}}", { category: "appointment" }),
  tpl("wa", "Quote Follow-Up", "Hello {{customer_name}}, following up on the quote shared for {{campaign_name}}. Do you have any questions or need changes? - {{agent_name}}", { category: "sales" }),
  tpl("wa", "Thank You", "Thank you {{customer_name}} for choosing {{campaign_name}}! We are happy to help anytime. - {{agent_name}}", { category: "general" }),
];

export const PRESET_SMS = [
  tpl("sms", "Missed Call", "Hi {{customer_name}}, we tried calling you regarding {{campaign_name}}. Please call us back at your convenience. - {{agent_name}}", { sender_id: "", dlt_template_id: "" }),
  tpl("sms", "Callback Confirmation", "Hi {{customer_name}}, we will call you back on {{follow_up_at}} regarding {{campaign_name}}. - {{agent_name}}", { sender_id: "", dlt_template_id: "" }),
  tpl("sms", "Appointment Reminder", "Reminder: your appointment for {{campaign_name}} is on {{follow_up_at}}. Reply to reschedule. - {{agent_name}}", { sender_id: "", dlt_template_id: "" }),
  tpl("sms", "Info Shared", "Hi {{customer_name}}, thank you for your interest in {{campaign_name}}. Our team will share the details shortly. - {{agent_name}}", { sender_id: "", dlt_template_id: "" }),
  tpl("sms", "Thank You", "Thank you {{customer_name}} for choosing {{campaign_name}}. - {{agent_name}}", { sender_id: "", dlt_template_id: "" }),
];

export const PRESET_EMAIL = [
  tpl("email", "Introduction", "Hi {{customer_name}},\n\nI am {{agent_name}} from {{campaign_name}}. It was nice speaking with you. I would be glad to help with your requirement.\n\nBest regards,\n{{agent_name}}", { subject: "Introduction from {{agent_name}} - {{campaign_name}}" }),
  tpl("email", "Information / Brochure", "Hi {{customer_name}},\n\nAs discussed, please find the details of {{campaign_name}} below. Let me know if you would like to go through them on a call.\n\nBest regards,\n{{agent_name}}", { subject: "Details you requested - {{campaign_name}}" }),
  tpl("email", "Quote / Proposal Follow-Up", "Hi {{customer_name}},\n\nI am following up on the proposal shared for {{campaign_name}}. Please share your feedback or any changes you need.\n\nBest regards,\n{{agent_name}}", { subject: "Following up on your proposal - {{campaign_name}}" }),
  tpl("email", "Appointment Confirmation", "Hi {{customer_name}},\n\nThis confirms your appointment for {{campaign_name}} on {{follow_up_at}}. Reply to this email if you need to reschedule.\n\nBest regards,\n{{agent_name}}", { subject: "Appointment confirmed - {{campaign_name}}" }),
  tpl("email", "Welcome / Thank You", "Hi {{customer_name}},\n\nThank you for choosing {{campaign_name}}. We are delighted to have you and are here for anything you need.\n\nBest regards,\n{{agent_name}}", { subject: "Welcome, {{customer_name}}!" }),
];

const cf = (field_key, label, field_type = "text", options = []) => ({
  field_key, label, field_type, options, is_editable: true, allow_customer_edit: true, is_displayed: true,
});

export const PRESET_CALL_FIELDS = [
  cf("email", "Email", "email"),
  cf("city", "City"),
  cf("company_name", "Company Name"),
  cf("designation", "Designation"),
  cf("alternate_phone", "Alternate Phone"),
  cf("lead_source", "Lead Source", "select", ["Website", "Referral", "Campaign", "Walk-in", "Cold Call", "Social Media"]),
  cf("product_interest", "Product / Requirement"),
  cf("budget", "Budget", "select", ["Below 50K", "50K - 2L", "2L - 10L", "Above 10L"]),
  cf("follow_up_date", "Follow-Up Date", "date"),
  cf("remark", "Remark"),
];

export const INDUSTRY_PRESET = {
  statuses: PRESET_STATUSES,
  dispositions: PRESET_DISPOSITIONS,
  forms: PRESET_FORMS,
  whatsapp_templates: PRESET_WHATSAPP,
  sms_templates: PRESET_SMS,
  email_templates: PRESET_EMAIL,
  call_fields: PRESET_CALL_FIELDS,
};
