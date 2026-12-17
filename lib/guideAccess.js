import { normalizeRoleName } from "@/lib/hierarchy";

export const GUIDE_META = {
  agent: { key: "agent", label: "Telecaller", icon: "🎧" },
  tl: { key: "tl", label: "Team Leader", icon: "👥" },
  sv: { key: "sv", label: "Supervisor", icon: "👁️" },
  tenant_admin: { key: "tenant_admin", label: "Tenant Admin", icon: "🏢" },
  super_admin: { key: "super_admin", label: "Super Admin", icon: "🛡️" },
};

export function getAllowedGuideKeys(role) {
  const r = normalizeRoleName(role);
  if (r === "super_admin") {
    return ["agent", "tl", "sv", "tenant_admin", "super_admin"];
  }
  if (r === "tenant_admin" || r === "admin") {
    return ["agent", "tl", "sv", "tenant_admin"];
  }
  if (r === "supervisor" || r === "sv" || r === "manager") {
    return ["agent", "tl", "sv"];
  }
  if (r === "team_leader" || r === "team_lead" || r === "tl") {
    return ["agent", "tl"];
  }
  return ["agent"];
}
