import { publicContext, preflight, reply, rateLimit, hashToken, sameHash } from "@/lib/chatPublic.server";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}
 
// Public: the widget polls this every few seconds. Needs the conversation id AND the visitor's private token.
export async function GET(req) {
  const u = new URL(req.url);
  const ctx = await publicContext(req, u.searchParams.get("key"));
  if (ctx.error) return ctx.error;
  const { supabase, tenantId } = ctx;

  const id = String(u.searchParams.get("id") || "");
  const token = String(u.searchParams.get("token") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !token) return reply(req, { error: "Chat not found." }, 404);

  if (!(await rateLimit(supabase, `status:${id}`, 40, 60))) return reply(req, { error: "Slow down." }, 429);

  const { data: convo } = await supabase
    .from("chat_conversations").select("*").eq("id", id).eq("tenant_id", tenantId).maybeSingle();
  if (!convo || !(sameHash(convo.visitor_token_hash, hashToken(token)) || sameHash(convo.visitor_token, hashToken(token)))) return reply(req, { error: "Chat not found." }, 404);

  const after = u.searchParams.get("after");
  let q = supabase
    .from("chat_messages")
    .select("id, sender_type, body, created_at")
    .eq("conversation_id", id)
    .neq("sender_type", "visitor")
    .neq("sender_type", "system")
    .order("created_at", { ascending: true })
    .limit(50);
  if (after && !Number.isNaN(Date.parse(after))) q = q.gt("created_at", after);
  const { data: messages } = await q;

  return reply(req, { ok: true, status: convo.status, messages: messages || [] });
}
