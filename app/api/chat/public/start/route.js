import { publicContext, preflight, reply, rateLimit, clientIp, newVisitorToken, hashToken } from "@/lib/chatPublic.server";
import { normalizeAndValidatePhone } from "@/lib/ingestHelpers";
import { assignConversation, explainNoAgent } from "@/lib/chatRouting.server";
import { pushToAgent } from "@/lib/chatNotify.server";
import { insertChatMessage } from "@/lib/chatMessages.server";
import { POLICY_VERSION } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Columns the lead cannot be saved without. Anything else is dropped if this database does not accept it.
const REQUIRED_LEAD_COLUMNS = new Set(["tenant_id", "project_id", "phone"]);

function rejectedColumn(err) {
  const msg = String(err?.message || "");
  const m =
    msg.match(/Could not find the '([^']+)' column/i) ||
    msg.match(/column "?(?:leads\.)?([a-z_]+)"? (?:of relation "?leads"? )?does not exist/i) ||
    msg.match(/non-DEFAULT value into column "?([a-z_]+)"?/i) ||
    msg.match(/column "?([a-z_]+)"? can only be updated to DEFAULT/i);
  return m ? m[1] : null;
}

async function insertLead(supabase, payload) {
  let row = payload;
  let res = await supabase.from("leads").insert(row).select("id").single();
  for (let i = 0; i < 12 && res.error; i += 1) {
    const col = rejectedColumn(res.error);
    if (!col || REQUIRED_LEAD_COLUMNS.has(col) || !(col in row)) break;
    row = { ...row };
    delete row[col];
    res = await supabase.from("leads").insert(row).select("id").single();
  }
  return res;
}

// Saves the conversation. Columns this database does not have are dropped and the insert is retried.
const REQUIRED_CONVO_COLUMNS = new Set(["tenant_id", "status"]);
async function insertConversation(supabase, payload) {
  let row = payload;
  let res = await supabase.from("chat_conversations").insert(row).select("id").single();
  for (let i = 0; i < 12 && res.error; i += 1) {
    const col = rejectedColumn(res.error);
    if (!col || REQUIRED_CONVO_COLUMNS.has(col) || !(col in row)) break;
    row = { ...row };
    delete row[col];
    res = await supabase.from("chat_conversations").insert(row).select("id").single();
  }
  return res;
}

// Public: visitor chose "Talk to agent". Creates (or reuses) the lead in the chat campaign and opens a conversation.
export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const ctx = await publicContext(req, body.key);
  if (ctx.error) return ctx.error;
  const { supabase, settings, tenantId } = ctx;

  // No hidden "trap" field any more: browser autofill filled it for real visitors, who then saw "Thank you." and were never connected.
  // Spam is limited by the per-IP and per-phone rate limits below.

  const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const emailRaw = String(body.email || "").trim().toLowerCase().slice(0, 120);
  const phoneCheck = normalizeAndValidatePhone(body.phone);
  if (name.length < 2) return reply(req, { error: "Please enter your name." }, 400);
  if (!phoneCheck.valid) return reply(req, { error: "Please enter a valid 10-digit mobile number." }, 400);
  if (emailRaw && !EMAIL_RE.test(emailRaw)) return reply(req, { error: "That email address does not look right." }, 400);
  if (body.consent !== true) return reply(req, { error: "Please tick the consent box." }, 400);
  if (!settings.project_id) return reply(req, { error: "Chat is not ready yet. Please try again later." }, 503);

  const phone = phoneCheck.normalized;
  if (!(await rateLimit(supabase, `start-ip:${tenantId}:${clientIp(req)}`, 5, 600))) {
    return reply(req, { error: "Too many requests. Please try again in a few minutes." }, 429);
  }
  if (!(await rateLimit(supabase, `start-phone:${tenantId}:${phone}`, 3, 3600))) {
    return reply(req, { error: "We already have your request. An agent will contact you." }, 429);
  }

  // DPDP proof of consent. A failure is logged but does not stop the visitor from reaching an agent.
  const { error: consentErr } = await supabase.from("consent_records").insert({
    tenant_id: tenantId, phone, email: emailRaw || null, policy_version: POLICY_VERSION, source: "website_chat",
  });
  if (consentErr) console.error("chat start: consent not saved:", consentErr.message);

  // Reuse the lead when this phone is already in the chat campaign.
  let leadId = null;
  const { data: existing } = await supabase
    .from("leads").select("id, email").eq("tenant_id", tenantId).eq("project_id", settings.project_id).eq("phone", phone).limit(1);
  if (existing?.[0]) {
    leadId = existing[0].id;
    if (emailRaw && !existing[0].email) await supabase.from("leads").update({ email: emailRaw }).eq("id", leadId);
  } else {
    const parts = name.split(" ");
    const pageUrl = String(body.page_url || "").slice(0, 300);
    const created = await insertLead(supabase, {
      tenant_id: tenantId,
      project_id: settings.project_id,
      campaign_id: settings.project_id,
      customer_name: name,
      name,
      full_name: name,
      first_name: parts[0],
      last_name: parts.slice(1).join(" "),
      phone,
      email: emailRaw || null,
      source: "website_chat",
      lead_origin: "chat",
      status: "new",
      call_status: "pending",
      notes: "Started a chat on the website.",
      custom_fields: pageUrl ? { chat_page_url: pageUrl } : {},
    });
    if (created.error) {
      console.error("chat start: lead insert failed:", created.error.message);
      return reply(req, { error: "Could not save your details. Please try again.", detail: String(created.error.message || "").slice(0, 200) }, 500);
    }
    leadId = created.data.id;
  }

  // A visitor who starts again (same phone) replaces their older open request, so test or repeat chats never pile up on agents.
  await supabase
    .from("chat_conversations")
    .update({ status: "ended", ended_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .eq("visitor_phone", phone)
    .is("ended_at", null)
    .not("status", "in", "(ended,closed)")
    .then(() => {}, () => {});

  const token = newVisitorToken();
  const tokenHash = hashToken(token);
  const { data: convo, error: convoErr } = await insertConversation(supabase, {
    tenant_id: tenantId,
    project_id: settings.project_id,
    lead_id: leadId,
    status: "waiting",
    visitor_token_hash: tokenHash,
    // Older chat tables also have a required "visitor_token" column. It holds the hash, never the visitor's real token.
    visitor_token: tokenHash,
    visitor_name: name,
    visitor_phone: phone,
    visitor_email: emailRaw || null,
    source_url: String(body.page_url || "").slice(0, 300) || null,
    page_url: String(body.page_url || "").slice(0, 300) || null,
    started_at: new Date().toISOString(),
    transfer_count: 0,
  });
  if (convoErr) {
    console.error("chat start: conversation insert failed:", convoErr.message);
    return reply(req, { error: "Could not start the chat. Please try again.", detail: String(convoErr.message || "").slice(0, 200) }, 500);
  }

  // Pick an available agent (fewest open chats first). If nobody is free the chat stays "waiting" and the lead is kept.
  let agent = null;
  try {
    const picked = await assignConversation(supabase, { tenantId, projectId: settings.project_id, conversationId: convo.id });
    agent = picked.agent;
    if (!agent) console.error("chat start: no agent picked -", picked.error || "", await explainNoAgent(supabase, { tenantId, projectId: settings.project_id }));
  } catch (e) {
    console.error("chat start: assignment failed:", e?.message || e);
  }

  // Not essential: first lines of the transcript.
  await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: convo.id, sender_type: "system", body: `${name} asked to talk to an agent.` });
  if (agent) await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: convo.id, sender_type: "system", body: `Assigned to ${agent.name}.` });

  // Android push to the agent who got the chat (one per new chat). Best effort.
  if (agent) await pushToAgent(supabase, agent.id, { title: `New chat: ${name}`, body: "A website visitor wants to talk. Tap to open.", tag: `chat-${convo.id}` });

  const first = name.split(" ")[0];
  return reply(req, {
    ok: true,
    conversation_id: convo.id,
    token,
    agent_assigned: Boolean(agent),
    message: agent
      ? `Thanks ${first}! ${agent.name.split(" ")[0]} from our team will reply here shortly.`
      : settings.no_agent_message || `Thanks ${first}! We have your details and an agent will get back to you shortly.`,
  });
}
