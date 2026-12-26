// Help guides shown at /guides. Each: direct answer first, then short steps. Only real CallLead features.
export const GUIDES_UPDATED = "2026-12-26";

export const GUIDES = [
  {
    slug: "what-is-a-telecalling-crm",
    title: "What is a telecalling CRM?",
    description: "A telecalling CRM keeps leads, calls, outcomes and follow-ups in one place. Learn what it does, who needs it and how a calling team uses it daily.",
    answer: "A telecalling CRM is software that gives a calling team one place for leads, calls, call outcomes and follow-ups. Agents work a queue of leads and managers see what happened.",
    points: ["Import leads and split them into campaigns.", "Allocate leads to agents.", "Record an outcome after every call.", "Set a callback date and get an alert when it is due.", "Review calls, talk time and outcomes in reports."],
    link: ["/features", "See CallLead lead management features"],
  },
  {
    slug: "android-call-log-sync",
    title: "How does Android call log sync work in a CRM?",
    description: "Android call log sync adds call number, time, duration and type to the matching lead. See the permissions needed, what is not recorded and iPhone limits.",
    answer: "With your permission, the CallLead Android app reads call details and adds them to the matching lead. It only does this for numbers that exist in your CRM, and it never records audio.",
    points: ["Install the app and sign in with your CRM account.", "Allow the phone, call log and notification permissions you want to use.", "Call your leads as usual.", "Check the lead history for direction, duration and time.", "iPhone does not allow apps to read the call log, so sync is Android only."],
    link: ["/download", "Download the call log sync app"],
  },
  {
    slug: "follow-up-reminders",
    title: "How do you stop missing sales follow-ups?",
    description: "Stop missing callbacks by setting a follow-up date after each call, keeping notes on the lead and reviewing due and overdue follow-ups every day.",
    answer: "Set a callback date before you leave each call, and work from one list of due and overdue follow-ups. A CRM reminds the right agent at the right time.",
    points: ["Record the call outcome immediately.", "Choose the callback date and time while the lead is open.", "Add a short note on what was promised.", "Start each day with overdue follow-ups.", "Have team leaders review missed callbacks weekly."],
    link: ["/use-cases", "See how different teams use follow-ups"],
  },
  {
    slug: "lead-distribution-for-telecallers",
    title: "How should you distribute leads to telecallers?",
    description: "Distribute leads to telecallers by campaign, give each lead one clear owner, remove duplicate numbers and move untouched leads to another agent.",
    answer: "Group leads into campaigns and give every lead one owner. Then check regularly for untouched leads and transfer them.",
    points: ["Create a campaign for each product or lead source.", "Import a CSV; duplicate numbers are detected.", "Allocate leads according to each agent's capacity and language.", "Transfer leads when an agent is away.", "Compare outcomes by campaign in reports."],
    link: ["/features", "See campaigns and lead allocation"],
  },
  {
    slug: "whatsapp-sms-without-gateway",
    title: "How to send WhatsApp and SMS without a gateway?",
    description: "Yes. Send WhatsApp, SMS and email from the agent's own phone using CRM templates. Learn how it works and which normal operator charges still apply.",
    answer: "Yes. In CallLead, messages are sent from the agent's own phone using ready templates, so no paid gateway is needed. Your mobile operator's normal charges still apply.",
    points: ["Create templates with the lead's name filled in.", "Open the lead and choose WhatsApp, SMS or email.", "Review the message and send it from your phone.", "Started on a laptop? Finish it on the phone from the app alert.", "Message only people who have agreed to be contacted."],
    link: ["/features", "See messaging features"],
  },
  {
    slug: "choose-telecalling-crm-india",
    title: "How do you choose a telecalling CRM in India?",
    description: "Choose a telecalling CRM in India by checking call log sync, follow-ups, role access, messaging costs, data protection and price per user before buying.",
    answer: "Test each CRM with your own leads and compare how it handles calling, follow-ups, access control, data protection and total monthly cost.",
    points: ["Check whether calls are logged automatically on your agents' phones.", "Ask what messaging costs beyond the licence.", "Confirm agents see only the leads they should.", "Read the privacy policy and ask how consent is handled.", "Run a free trial with a few agents before paying."],
    link: ["/pricing", "Check telecalling CRM pricing"],
  },
];
