// SERVER ONLY. Loads the rows behind the agent report (screen, CSV and emailed report).
import { fetchAllRows } from "@/lib/fetchAllRows";
import { pairCalls } from "@/lib/agentReport";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function loadAgentReportData(supabase, { tenantId, ids, from, to, campaignId }) {
  const iso = (ms) => new Date(ms).toISOString();
  const page = (query) => fetchAllRows((a, b) => query().range(a, b));

  // Calls are read a little wider than the range: phones sync late, and a follow-up can be completed afterwards.
  const [callsRes, sessionsRes, followRes] = await Promise.all([
    page(() =>
      supabase.from("call_logs").select("*").eq("tenant_id", tenantId)
        .gte("created_at", iso(from - DAY_MS)).lte("created_at", iso(Math.min(Date.now(), to + 7 * DAY_MS)))
        .order("created_at", { ascending: true }).order("id", { ascending: true })
    ),
    ids.length
      ? page(() =>
          supabase.from("user_session_logs")
            .select("id, user_id, status, logged_in_at, last_seen_at, ended_at")
            .eq("tenant_id", tenantId).in("user_id", ids)
            .lte("logged_in_at", iso(to)).or(`ended_at.is.null,ended_at.gte."${iso(from)}"`)
            .order("logged_in_at", { ascending: true }).order("id", { ascending: true })
        )
      : { data: [] },
    page(() => {
      let q = supabase.from("follow_ups")
        .select("id, lead_id, agent_id, project_id, scheduled_at, created_at, closed_at")
        .eq("tenant_id", tenantId).gte("scheduled_at", iso(from)).lte("scheduled_at", iso(to))
        .order("scheduled_at", { ascending: true }).order("id", { ascending: true });
      if (campaignId) q = q.eq("project_id", campaignId);
      return q;
    }),
  ]);
  return {
    error: callsRes.error || sessionsRes.error || null,
    calls: pairCalls(callsRes.data),
    sessions: sessionsRes.data || [],
    followUps: followRes.error ? null : followRes.data, // null until the migration is run
  };
}
