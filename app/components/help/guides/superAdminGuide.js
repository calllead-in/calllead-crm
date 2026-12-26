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
    {
      heading: "4. Website Chat FAQs",
      items: [
        "In Chat FAQs, use Download my FAQs to keep a CSV backup before making large changes.",
        "To change many answers, edit that file and upload it with 'Replace all existing FAQs'. 'Add' skips questions that already exist. Replacing also turns switched-off FAQs on again.",
      ],
    },
    {
      heading: "5. Coupons & Website Offers",
      items: [
        "A coupon appears on the public Home and Pricing pages only if it is active, within its dates, not used up, set to Any tenant and marked Show to tenants.",
        "Single-tenant and hidden coupons never appear publicly. Website changes can take about 5 minutes.",
        "Visitors only preview the discount. It is applied when the code is entered on the payment screen.",
      ],
    },
    {
      heading: "6. Website Prices, Social Links & Backups",
      items: [
        "Prices come from lib/pricing.js and social page links from lib/socialLinks.js. Changing either needs a new deployment.",
        "The Database backup workflow saves the database only, not files in Supabase Storage. Keep a separate copy of those files.",
      ],
    },
  ],
};

export default superAdminGuide;
