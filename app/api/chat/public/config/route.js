import { publicContext, preflight, reply, exampleQuestions } from "@/lib/chatPublic.server";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}

// Public: only what the widget needs to draw itself. No tenant ids or other settings.
export async function GET(req) {
  const ctx = await publicContext(req, new URL(req.url).searchParams.get("key"));
  if (ctx.error) return ctx.error;
  const s = ctx.settings;
  const { data: faqs } = await ctx.supabase
    .from("chat_faqs").select("question").eq("tenant_id", ctx.tenantId).eq("is_active", true).order("sort_order", { ascending: true }).limit(60);
  return reply(req, {
    ok: true,
    bot_name: s.bot_name || "Assistant",
    greeting: s.greeting || "Hi! How can I help you today?",
    theme_color: s.theme_color || "#2563eb",
    ask_email: s.ask_email !== false,
    no_agent_message: s.no_agent_message || "",
    starter_questions: exampleQuestions(faqs || [], 4),
  });
}
