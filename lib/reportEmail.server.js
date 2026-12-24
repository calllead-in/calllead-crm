// SERVER ONLY. Builds one company's report workbook and emails it.
import { loadAgentReportData } from "@/lib/agentReportData.server";
import { buildAgentRows } from "@/lib/agentReport";
import { buildWorkbookXml } from "@/lib/workbookXml";
import { sendBrevoTransactionalEmail, escapeHtml } from "@/lib/signupHelpers";
import { ADMIN_ROLES, reportPeriod } from "@/lib/reportSchedule";

const MAX_CALL_ROWS = 10000; // keeps the attachment within the mail provider's size limit
const ist = (ms) => (ms ? new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: true }) : "");
const hms = (s) =>
  s === null || s === undefined ? "" : [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
// Stops a customer-typed value from running as a spreadsheet formula.
const safe = (v) => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /^[=+\-@]/.test(s) && !/^[+-]?[\d\s().,-]+$/.test(s) ? `'${s}` : s;
};

async function byIds(supabase, table, columns, ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from(table).select(columns).in("id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    for (const r of data || []) out.set(r.id, r);
  }
  return out;
}

export async function sendScheduledReport(supabase, schedule, at = Date.now()) {
  const tenantId = schedule.tenant_id;
  const [{ data: tenant }, { data: owner }] = await Promise.all([
    supabase.from("tenants").select("name, status").eq("id", tenantId).maybeSingle(),
    supabase.from("profiles").select("tenant_id, role, is_active").eq("id", schedule.created_by).maybeSingle(),
  ]);
  if (!tenant || tenant.status !== "active") return { ok: false, reason: "Company account is not active." };
  // The person who set it up must still be allowed to receive company data.
  const stillAllowed =
    owner && owner.is_active !== false && ADMIN_ROLES.includes(owner.role) &&
    (owner.role === "super_admin" || owner.tenant_id === tenantId);
  if (!stillAllowed) return { ok: false, reason: "The admin who created this schedule no longer has access." };

  const period = reportPeriod(schedule.frequency, at);
  const { data: profiles, error } = await supabase
    .from("profiles").select("id, full_name, email, role").eq("tenant_id", tenantId).limit(2000);
  if (error) return { ok: false, reason: error.message };
  const names = new Map(profiles.map((p) => [p.id, p.full_name || p.email]));
  const agents = profiles
    .filter((p) => ["agent", "team_leader", "team_lead", "supervisor", "manager"].includes(p.role))
    .map((p) => ({ id: p.id, name: p.full_name || p.email, role: p.role }));

  const data = await loadAgentReportData(supabase, { tenantId, ids: agents.map((a) => a.id), from: period.from, to: period.to });
  if (data.error) return { ok: false, reason: data.error.message };
  const rows = buildAgentRows({ ...data, agents, from: period.from, to: period.to });

  const inPeriod = data.calls.filter((c) => c.at >= period.from && c.at <= period.to).sort((a, b) => a.at - b.at);
  const calls = inPeriod.slice(0, MAX_CALL_ROWS);
  const leads = await byIds(supabase, "leads", "id, name, full_name, customer_name, phone", [...new Set(calls.map((c) => c.lead_id).filter(Boolean))]);
  const campaigns = await byIds(supabase, "projects", "id, name", [...new Set(calls.map((c) => c.project_id).filter(Boolean))]);
  const forms = calls.map((c) => c.web?.custom_fields?.form_responses || {});
  const formKeys = [...new Set(forms.flatMap((f) => Object.keys(f)))].slice(0, 60);

  const workbook = buildWorkbookXml([
    {
      name: "Agent Summary",
      headers: ["Rank", "Agent", "Role", "Login", "Calls", "Inbound", "Outbound", "Answered", "Missed inbound", "Not answered", "AHT", "Voicemail", "Non-call", "Avg wrap", "Talk to wrap", "Utilisation %", "Follow-up SLA %"],
      rows: rows.map((r) => [r.rank, safe(r.name), r.role, hms(r.login), r.calls, r.inbound, r.outbound, r.answered, r.missed, r.no_answer, hms(r.aht), r.voicemail, hms(r.non_call), hms(r.wrap_avg), r.talk_to_wrap, r.utilisation, r.fu_sla]),
    },
    {
      name: "Call Details",
      headers: ["Time (IST)", "Agent", "Customer", "Phone", "Campaign", "Direction", "Answered", "Disposition", "Secondary", "Talk (sec)", "Remark", ...formKeys.map(safe)],
      rows: calls.map((c, i) => {
        const lead = leads.get(c.lead_id) || {};
        const row = c.web || c.phone;
        return [
          ist(c.at), safe(names.get(c.agent_id)), safe(lead.name || lead.full_name || lead.customer_name),
          safe(lead.phone || row.phone), safe(campaigns.get(c.project_id)?.name), c.inbound ? "Inbound" : "Outbound",
          c.answered ? "Yes" : "No", safe(row.disposition), safe(row.custom_fields?.secondary_disposition), c.talk,
          safe(row.notes), ...formKeys.map((k) => safe(forms[i][k])),
        ];
      }),
    },
  ]);

  const subject = `${tenant.name}: ${schedule.name} (${period.label})`;
  const cut = inPeriod.length > calls.length ? ` Only the first ${MAX_CALL_ROWS} of ${inPeriod.length} calls are included.` : "";
  const text = `Attached is the CallLead report for ${period.label}: ${inPeriod.length} calls.${cut}`;
  const attachment = [{ name: `calllead-report-${period.label.replace(/ /g, "-")}.xls`, content: Buffer.from(workbook, "utf8").toString("base64") }];

  const failures = [];
  for (const toEmail of schedule.recipients) {
    const r = await sendBrevoTransactionalEmail({ toEmail, subject, textContent: text, htmlContent: `<p>${escapeHtml(text)}</p>`, attachment });
    if (!r.sent) failures.push(`${toEmail}: ${String(r.reason).slice(0, 150)}`);
  }
  return failures.length ? { ok: false, sent: schedule.recipients.length - failures.length, reason: failures.join("; ") } : { ok: true };
}

// Marks the schedule as taken first, so two runs at once cannot mail it twice.
export async function runSchedule(supabase, schedule, at = Date.now()) {
  let claim = supabase.from("report_schedules").update({ last_sent_at: new Date(at).toISOString() }).eq("id", schedule.id);
  claim = schedule.last_sent_at ? claim.eq("last_sent_at", schedule.last_sent_at) : claim.is("last_sent_at", null);
  const { data: claimed } = await claim.select("id");
  if (!claimed?.length) return { ok: false, reason: "Already being sent." };

  let result;
  try {
    result = await sendScheduledReport(supabase, schedule, at);
  } catch (err) {
    result = { ok: false, reason: err?.message || "Could not build the report." };
  }
  await supabase
    .from("report_schedules")
    .update({
      last_error: result.ok ? null : result.reason.slice(0, 500),
      // nothing went out: keep it due so the next run tries again
      ...(!result.ok && !result.sent ? { last_sent_at: schedule.last_sent_at } : {}),
    })
    .eq("id", schedule.id);
  return result;
}
