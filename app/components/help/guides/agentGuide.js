const agentGuide = {
  key: "agent",
  title: "Telecaller / Agent Guide",
  subtitle: "Daily calling, follow-ups, WhatsApp/SMS/email, and personal reports",
  sections: [
    {
      heading: "1. Login & Dual-Device Setup",
      items: [
        "Sign in on the web portal and the Android companion app with the same credentials.",
        "One active web session and one active mobile session are allowed per calling user.",
        "When Mobile Online appears in the header, click-to-call, SMS, and WhatsApp actions sent from your laptop reach your Android phone.",
        "Keep Android notifications and unrestricted battery enabled so alerts appear even when the app is in the background.",
      ],
    },
    {
      heading: "2. Three Ways to Call Leads",
      items: [
        "Prospects tab (Prospect Browser): Manually search, filter, and open any single lead to call.",
        "Campaigns > Pending Calls: Continuous filtered preview queue. Click Start Calling, then use Save & Next, Save & Stop, or Skip.",
        "Dialer tab: Progressive click-to-call dialing through your assigned queue.",
      ],
    },
    {
      heading: "3. Calling, Messages & History",
      items: [
        "Click Call on the laptop to dial directly or send the action to your Android phone.",
        "WhatsApp automatically formats 10-digit Indian numbers with +91 so messages open the customer chat properly.",
        "SMS and Email buttons open pre-filled templates using the lead's details.",
        "History shows the latest 3 interactions by default. Click View details on any row to expand it, or toggle Show all / Show latest 3.",
      ],
    },
    {
      heading: "4. Dispositions, Follow-Ups & Reports",
      items: [
        "After each call, select the Disposition (and Sub-disposition if shown), add Remarks, and fill any linked form fields.",
        "If a disposition requires a follow-up, pick a current or future date/time (quick presets: +5m, +15m, +1h, +3h, +1d, +2d, +3d).",
        "In Reports, you see only your own calls, connected vs. not connected counts, dispositions, and follow-ups.",
      ],
    },
  ],
};

export default agentGuide;
