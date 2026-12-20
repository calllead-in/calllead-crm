import { publicContext, preflight, reply, rateLimit, hashToken, sameHash } from "@/lib/chatPublic.server";
import { updateTolerant, UUID_RE, rejectedColumn } from "@/lib/chatAgent.server";
import { pushToAgent } from "@/lib/chatNotify.server";
import { insertChatMessage } from "@/lib/chatMessages.server";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}

// Public: the visitor types a message to the agent. Needs the conversation id AND the visitor's private token.
export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const ctx = await publicContext(req, body.key);
  if (ctx.error) return ctx.error;
  const { supabase, tenantId } = ctx;

  const id = String(body.id || "");
  const token = String(body.token || "");
  const text = String(body.message || "").trim().slice(0, 500);
  if (!UUID_RE.test(id) || !token) return reply(req, { error: "Chat not found." }, 404);
  if (!text) return reply(req, { error: "Type a message first." }, 400);
  if (!(await rateLimit(supabase, `send:${id}`, 20, 60))) return reply(req, { error: "Please slow down a little." }, 429);

  const { data: convo } = await supabase.from("chat_conversations").select("*").eq("id", id).eq("tenant_id", tenantId).maybeSingle();
  const h = hashToken(token);
  if (!convo || !(sameHash(convo.visitor_token_hash, h) || sameHash(convo.visitor_token, h))) return reply(req, { error: "Chat not found." }, 404);
  let convoId = id;
  let target = convo;
  let reopened = false;
  if (convo.ended_at || ["ended", "closed"].includes(convo.status)) {
    // Marked "no response" by the agent, and now the customer writes again: continue in a NEW chat linked to the old one.
    if (convo.end_reason !== "no_response") return reply(req, { error: "This chat has ended." }, 409);
    const { data: kids } = await supabase.from("chat_conversations").select("*").eq("parent_conversation_id", id).is("ended_at", null).limit(1);
    if (kids?.[0]) {
      target = kids[0];
    } else {
      const nowIso = new Date().toISOString();
      let row = {
        tenant_id: tenantId, project_id: convo.project_id, lead_id: convo.lead_id,
        status: convo.assigned_to ? "assigned" : "waiting", assigned_to: convo.assigned_to || null, assigned_at: convo.assigned_to ? nowIso : null,
        visitor_token_hash: convo.visitor_token_hash, visitor_token: convo.visitor_token,
        visitor_name: convo.visitor_name, visitor_phone: convo.visitor_phone, visitor_email: convo.visitor_email,
        source_url: convo.source_url, page_url: convo.page_url, started_at: nowIso, transfer_count: 0, parent_conversation_id: id,
      };
      let res = await supabase.from("chat_conversations").insert(row).select("*").single();
      for (let i = 0; i < 12 && res.error; i += 1) {
        const col = rejectedColumn(res.error);
        if (!col || ["tenant_id", "status"].includes(col) || !(col in row)) break;
        row = { ...row }; delete row[col];
        res = await supabase.from("chat_conversations").insert(row).select("*").single();
      }
      if (res.error) {
        console.error("chat reopen failed:", res.error.message);
        return reply(req, { error: "Could not send. Please try again.", detail: String(res.error.message || "").slice(0, 160) }, 500);
      }
      target = res.data;
      reopened = true;
      await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: target.id, sender_type: "system", body: "Customer replied after no response. New chat started." });
    }
    convoId = target.id;
  }

  const { error } = await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: convoId, sender_type: "visitor", body: text });
  if (error) {
    console.error("chat visitor send failed:", error.message);
    return reply(req, { error: "Could not send. Please try again.", detail: String(error.message || "").slice(0, 160) }, 500);
  }
  const now = new Date().toISOString();
  await updateTolerant(supabase, "chat_conversations", convoId, { last_visitor_message_at: now, updated_at: now }, { updated_at: now });
  // Android push for the visitor's message: at most one per chat every 30 seconds (always for a re-opened chat).
  if (target.assigned_to && (reopened || (await rateLimit(supabase, `chatpush:${convoId}`, 1, 30)))) {
    await pushToAgent(supabase, target.assigned_to, { title: `Message from ${target.visitor_name || "visitor"}`, body: text.slice(0, 80), tag: `chat-${convoId}` });
  }
  return reply(req, { ok: true, conversation_id: convoId });
}
