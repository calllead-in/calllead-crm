// Whose logins and calls the hourly report shows:
//   admin: supervisors, team leaders and agents
//   supervisor: own login, their team leaders and agents
//   team leader: own login and their agents
//   agent: own login
const TEAM = ["supervisor", "team_leader", "team_lead", "agent", "telecaller"];
const BELOW = {
  supervisor: ["team_leader", "team_lead", "agent", "telecaller"],
  team_leader: ["agent", "telecaller"],
  team_lead: ["agent", "telecaller"],
  agent: [],
};

const norm = (v) => String(v || "").trim().toLowerCase();

// users must already be limited to the viewer's own reporting line.
export function hourlyReportUsers(users, viewer) {
  const me = String(viewer?.id || "");
  const role = norm(viewer?.role);
  const below = BELOW[role];
  return (users || []).filter((u) => {
    if (!u?.id) return false;
    if (!below) return TEAM.includes(norm(u.role));
    return String(u.id) === me || below.includes(norm(u.role));
  });
}
