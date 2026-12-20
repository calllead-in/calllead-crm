const tenantAdminGuide = {
  key: "tenant_admin",
  title: "Tenant Admin Guide",
  subtitle: "Company users, seats, inactivity timeout, payments, KYC, and audit logs",
  sections: [
    {
      heading: "1. User Configuration & Hierarchy",
      items: [
        "Open Account Setup > User Configuration to create, edit, disable, delete, or reset passwords for Agents, Team Leaders, and Supervisors.",
        "Set Reports To for every user to control lead visibility and reporting hierarchy.",
        "Choose Telephony Option: mobile (phone optional) or CallLead calling (10-digit phone required).",
        "Tenant Admin accounts do not consume a paid license seat and cannot be disabled here.",
      ],
    },
    {
      heading: "2. Inactivity Auto-Logout & Activity Tracker",
      items: [
        "Set the company default idle logout timeout (15, 20, 30, 45, or 60 minutes) or override it per user.",
        "Use Account Setup > Activity Tracker to inspect campaign changes, lead uploads/deletes, disposition edits, and forced idle logouts (last 7 days).",
      ],
    },
    {
      heading: "3. Seats, Payment & KYC",
      items: [
        "Check Total, Used, and Available seats in Account Setup or License History.",
        "Submit license payments and upload payment proof in Account Setup > Payment.",
        "Upload business PAN, GSTIN, and KYC documents in Account Setup > KYC.",
      ],
    },
    {
      heading: "4. Reporting Scope",
      items: [
        "You see all users, leads, calls, and campaigns inside your own company only.",
        "Global platform staff, other tenants, and Super Admin settings are never visible to Tenant Admins.",
      ],
    },
  ],
};

export default tenantAdminGuide;
