export const isGlobalStaffProfile = (p) => ["billing", "noc", "support"].includes(p?.role) && !p?.tenant_id;
