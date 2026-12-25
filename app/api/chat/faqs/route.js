import { NextResponse } from "next/server";
import { requireChatAdmin } from "@/lib/chatAuth.server";
import { uncache } from "@/lib/redis";
import { faqCacheKey } from "@/lib/chatPublic.server";
import { FAQ_LIMITS, normalizeText, STARTER_FAQS } from "@/lib/chatFaq";

export const dynamic = "force-dynamic";

function friendly(error) {
  const m = String(error?.message || "");
  if (/does not exist|schema cache/i.test(m)) return "Run supabase/migrations/20261220_01_chat_foundation.sql in Supabase first.";
  return m || "Request failed.";
}

function clean(item) {
  return {
    question: String(item?.question || "").trim().slice(0, FAQ_LIMITS.question),
    answer: String(item?.answer || "").trim().slice(0, FAQ_LIMITS.answer),
    keywords: String(item?.keywords || "").trim().slice(0, FAQ_LIMITS.keywords) || null,
  };
}

async function listFaqs(supabase, tenantId) {
  return supabase
    .from("chat_faqs").select("*").eq("tenant_id", tenantId)
    .order("sort_order", { ascending: true }).order("created_at", { ascending: true });
}

export async function GET(req) {
  const a = await requireChatAdmin(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.error) return a.error;
  const { data, error } = await listFaqs(a.supabase, a.tenantId);
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  return NextResponse.json({ ok: true, faqs: data || [], limit: FAQ_LIMITS.perTenant });
}

// One FAQ: { question, answer, keywords }.  Many (file upload): { items: [...], mode: "add" | "replace" }.
export async function POST(req) {
  let body = await req.json().catch(() => ({}));
  const a = await requireChatAdmin(req, body.tenant_id);
  if (a.error) return a.error;
  const { supabase, tenantId } = a;
  // "Add starter FAQs": ready-made greetings and common questions, duplicates skipped.
  if (body.starter === true) body = { tenant_id: body.tenant_id, items: STARTER_FAQS, mode: "add" };

  const incoming = Array.isArray(body.items) ? body.items.slice(0, FAQ_LIMITS.perImport) : [body];
  const items = incoming.map(clean).filter((i) => i.question && i.answer);
  if (!items.length) return NextResponse.json({ error: "Enter both a question and an answer." }, { status: 400 });

  const replace = Array.isArray(body.items) && body.mode === "replace";
  const { data: existing, error: exErr } = await supabase.from("chat_faqs").select("id, question, sort_order").eq("tenant_id", tenantId);
  if (exErr) return NextResponse.json({ error: friendly(exErr) }, { status: 400 });

  const kept = replace ? [] : existing || [];
  const seen = new Set(kept.map((f) => normalizeText(f.question)));
  const fresh = [];
  let skipped = 0;
  for (const it of items) {
    const key = normalizeText(it.question);
    if (seen.has(key)) { skipped += 1; continue; }
    seen.add(key);
    fresh.push(it);
  }
  if (kept.length + fresh.length > FAQ_LIMITS.perTenant) {
    return NextResponse.json({ error: `You can keep up to ${FAQ_LIMITS.perTenant} FAQs. Remove some or use "replace all".` }, { status: 400 });
  }
  if (!fresh.length) return NextResponse.json({ error: skipped > 1 ? "All these questions already exist." : "This question already exists." }, { status: 409 });

  if (replace) {
    const { error } = await supabase.from("chat_faqs").delete().eq("tenant_id", tenantId);
    if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  }
  const base = kept.reduce((m, f) => Math.max(m, Number(f.sort_order || 0)), 0);
  const rows = fresh.map((it, i) => ({ ...it, tenant_id: tenantId, sort_order: base + i + 1, is_active: true }));
  const { error } = await supabase.from("chat_faqs").insert(rows);
  await uncache(faqCacheKey(tenantId));
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });

  const { data } = await listFaqs(supabase, tenantId);
  return NextResponse.json({ ok: true, added: rows.length, skipped, faqs: data || [] }, { status: 201 });
}

export async function PATCH(req) {
  const body = await req.json().catch(() => ({}));
  const a = await requireChatAdmin(req, body.tenant_id);
  if (a.error) return a.error;
  if (!body.id) return NextResponse.json({ error: "FAQ id is required." }, { status: 400 });

  const upd = {};
  if (body.question !== undefined || body.answer !== undefined || body.keywords !== undefined) {
    const c = clean(body);
    if (body.question !== undefined) { if (!c.question) return NextResponse.json({ error: "Question cannot be empty." }, { status: 400 }); upd.question = c.question; }
    if (body.answer !== undefined) { if (!c.answer) return NextResponse.json({ error: "Answer cannot be empty." }, { status: 400 }); upd.answer = c.answer; }
    if (body.keywords !== undefined) upd.keywords = c.keywords;
  }
  if (body.is_active !== undefined) upd.is_active = Boolean(body.is_active);
  if (!Object.keys(upd).length) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const { error } = await a.supabase.from("chat_faqs").update(upd).eq("id", body.id).eq("tenant_id", a.tenantId);
  await uncache(faqCacheKey(a.tenantId));
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  const { data } = await listFaqs(a.supabase, a.tenantId);
  return NextResponse.json({ ok: true, faqs: data || [] });
}

export async function DELETE(req) {
  const sp = new URL(req.url).searchParams;
  const a = await requireChatAdmin(req, sp.get("tenant_id"));
  if (a.error) return a.error;
  const id = sp.get("id");
  if (!id) return NextResponse.json({ error: "FAQ id is required." }, { status: 400 });
  const { error } = await a.supabase.from("chat_faqs").delete().eq("id", id).eq("tenant_id", a.tenantId);
  await uncache(faqCacheKey(a.tenantId));
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  const { data } = await listFaqs(a.supabase, a.tenantId);
  return NextResponse.json({ ok: true, faqs: data || [] });
}
