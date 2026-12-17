import { normalizeRoleName } from "./hierarchy";

export function getAllowedGuides(role) {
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
  // Default: Telecaller / Agent
  return ["agent"];
}
