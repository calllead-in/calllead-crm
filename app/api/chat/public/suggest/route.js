import { publicContext, preflight, reply, quickLimit, clientIp, getActiveFaqs } from "@/lib/chatPublic.server";
import { suggestFaqs } from "@/lib/chatFaq";

export const dynamic = "force-dynamic";

export async function OPTIONS(req) {
  return preflight(req);
}
 
// Public: while the visitor types, up to 3 matching FAQ questions (questions only, never answers).
export async function GET(req) {
  const u = new URL(req.url);
  const ctx = await publicContext(req, u.searchParams.get("key"));
  if (ctx.error) return ctx.error;
  if (!quickLimit(`${ctx.tenantId}:${clientIp(req)}`, 90, 60)) return reply(req, { ok: true, suggestions: [] });

  const q = String(u.searchParams.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return reply(req, { ok: true, suggestions: [] });
  const faqs = await getActiveFaqs(ctx.supabase, ctx.tenantId);
  return reply(req, { ok: true, suggestions: faqs ? suggestFaqs(q, faqs, { limit: 3 }) : [] });
}
