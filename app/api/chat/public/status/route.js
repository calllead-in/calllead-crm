import { publicContext, preflight, reply, rateLimit, hashToken, sameHash } from "@/lib/chatPublic.server";
import { fetchChatMessages } from "@/lib/chatMessages.server";
import { sweepOverdue } from "@/lib/chatSweep.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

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

  // Fallback timer: if the agent has not replied in time, hand this chat to another agent (Step 8).
  await sweepOverdue(supabase, tenantId, { conversationId: id, limit: 1 }).catch(() => {});

  const after = u.searchParams.get("after");
  // `after` is inclusive and the widget removes repeats by id. (Comparing timestamp TEXT here is unsafe: Postgres
  // drops trailing zeros, so ".5+00:00" sorts before ".49+00:00" and a newer message could be skipped forever.)
  const { data: all, error: msgErr } = await fetchChatMessages(supabase, id, { after, limit: 200 });
  if (msgErr) console.error("chat status: messages load failed:", msgErr.message);
  const messages = (all || [])
    .filter((m) => m.sender_type !== "visitor" && m.sender_type !== "system")
    .slice(0, 50);
  const { data: fresh } = await supabase.from("chat_conversations").select("*").eq("id", id).maybeSingle();
  let status = fresh ? (fresh.ended_at ? "ended" : fresh.status) : convo.status;
  // Marked "no response" by the agent: the visitor's window stays usable. Their next message starts a new chat.
  if (fresh?.ended_at && fresh.end_reason === "no_response") status = "quiet";

  return reply(req, { ok: true, status, messages, ...(msgErr ? { detail: String(msgErr.message || "").slice(0, 160) } : {}) });
}
