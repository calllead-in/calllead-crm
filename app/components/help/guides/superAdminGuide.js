const superAdminGuide = {
  key: "super_admin",
  title: "Super Admin & Global Staff Guide",
  subtitle: "Multi-tenant lifecycle, seat blocks, approvals, and global staff access",
  sections: [
    {
      heading: "1. Tenants & Licenses",
      items: [
        "Open Platform Setup > Tenants & Licenses to create new customer tenants, enable/disable tenants, add time-bound seat blocks, or end active blocks.",
        "Use the tenant picker bar (TenantScopeBar) to switch into any tenant for troubleshooting.",
      ],
    },
    {
      heading: "2. Finance & Compliance",
      items: [
        "Review and approve pending payment proofs in Platform Setup > Payment.",
        "Review and approve or reject tenant KYC submissions in Platform Setup > KYC.",
      ],
    },
    {
      heading: "3. Global Staff & Access Control",
      items: [
        "Manage internal roles (Billing, Provisioning, NOC, Support) and toggle granular permissions per user.",
        "Configure starter templates, fields, and dispositions in Global Settings (New Campaigns).",
      ],
    },
  ],
};

export default superAdminGuide;
