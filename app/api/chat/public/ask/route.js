import { publicContext, preflight, reply, rateLimit, clientIp } from "@/lib/chatPublic.server";
import { matchFaq, relatedFaqs } from "@/lib/chatFaq";
import { smallTalk } from "@/lib/chatSmallTalk";
import { exampleQuestions } from "@/lib/chatPublic.server";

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
  // Questions already shown to this visitor, so suggestions keep moving forward instead of repeating.
  const exclude = (Array.isArray(body.exclude) ? body.exclude : []).slice(-20).map((x) => String(x || "").slice(0, 300));
  if (!message) return reply(req, { error: "Type your question." }, 400);

  if (!(await rateLimit(ctx.supabase, `ask:${ctx.tenantId}:${clientIp(req)}`, 30, 60))) {
    return reply(req, { error: "Too many messages. Please wait a moment." }, 429);
  }

  const { data: faqs, error } = await ctx.supabase
    .from("chat_faqs")
    .select("id, question, answer, keywords, is_active, sort_order")
    .eq("tenant_id", ctx.tenantId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .limit(500);
  if (error) return reply(req, { error: "Chat is not available." }, 503);
 
  const { match, suggestions } = matchFaq(message, faqs || []);
  if (match) {
    // After a greeting show example questions; after any other answer show related ones.
    const greet = smallTalk(message, ctx.settings.bot_name)?.kind === "greeting";
    const list = greet
      ? exampleQuestions(faqs, 4)
      : relatedFaqs(match.faq, faqs, { limit: 3, exclude: [...exclude, message] });
    return reply(req, {
      ok: true,
      answer: match.faq.answer,
      suggestions: list,
      prompt: list.length ? (greet ? "You can try asking:" : "You may also want to know:") : "",
    });
  }

  // Everyday chit-chat (hi, thanks, bye ...) when the company has no FAQ for it.
  const talk = smallTalk(message, ctx.settings.bot_name);
  if (talk) {
    const ex = talk.prompt || talk.kind === "help" ? exampleQuestions(faqs, 4) : [];
    return reply(req, { ok: true, answer: talk.answer, suggestions: ex, prompt: ex.length ? talk.prompt || "" : "" });
  }

  // Nothing matched: offer related questions, or a few examples, so the visitor can pick one.
  const related = suggestions.map((f) => f.question).filter((q) => !exclude.includes(q));
  const list = related.length ? related : exampleQuestions(faqs, 4);
  return reply(req, {
    ok: true,
    answer: null,
    suggestions: list,
    prompt: related.length ? "I could not find an exact answer. Did you mean one of these?" : "I could not find an answer to that. You can ask things like:",
  });
}
