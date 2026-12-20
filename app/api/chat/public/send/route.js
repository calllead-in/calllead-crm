import { publicContext, preflight, reply, rateLimit, hashToken, sameHash } from "@/lib/chatPublic.server";
import { updateTolerant, UUID_RE } from "@/lib/chatAgent.server";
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
  if (convo.ended_at || ["ended", "closed"].includes(convo.status)) return reply(req, { error: "This chat has ended." }, 409);

  const { error } = await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: id, sender_type: "visitor", body: text });
  if (error) {
    console.error("chat visitor send failed:", error.message);
    return reply(req, { error: "Could not send. Please try again.", detail: String(error.message || "").slice(0, 160) }, 500);
  }
  const now = new Date().toISOString();
  await updateTolerant(supabase, "chat_conversations", id, { last_visitor_message_at: now, updated_at: now }, { updated_at: now });
  // Android push for the visitor's message: at most one per chat every 30 seconds.
  if (convo.assigned_to && (await rateLimit(supabase, `chatpush:${id}`, 1, 30))) {
    await pushToAgent(supabase, convo.assigned_to, { title: `Message from ${convo.visitor_name || "visitor"}`, body: text.slice(0, 80), tag: `chat-${id}` });
  }
  return reply(req, { ok: true });
}
