import { publicContext, preflight, reply, rateLimit, clientIp } from "@/lib/chatPublic.server";
import { matchFaq } from "@/lib/chatFaq";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}

// Public: answers a visitor question from the company's active FAQs (no AI).
export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const ctx = await publicContext(req, body.key);
  if (ctx.error) return ctx.error;

  const message = String(body.message || "").trim().slice(0, 300);
  if (!message) return reply(req, { error: "Type your question." }, 400);

  if (!(await rateLimit(ctx.supabase, `ask:${ctx.tenantId}:${clientIp(req)}`, 30, 60))) {
    return reply(req, { error: "Too many messages. Please wait a moment." }, 429);
  }

  const { data: faqs, error } = await ctx.supabase
    .from("chat_faqs")
    .select("id, question, answer, keywords, is_active")
    .eq("tenant_id", ctx.tenantId)
    .eq("is_active", true)
    .limit(500);
  if (error) return reply(req, { error: "Chat is not available." }, 503);

  const { match, suggestions } = matchFaq(message, faqs || []);
  return reply(req, {
    ok: true,
    answer: match ? match.faq.answer : null,
    suggestions: match ? [] : suggestions.map((f) => f.question),
  });
}
