"use client";
import { supabase } from "@/lib/supabaseClient";

// Browser helper for the chat screens: calls our own API with the logged-in person's token.
export async function chatApi(path, method = "GET", body) {
  // Never wait forever: a stuck request used to freeze the whole chat screen (no refresh, no error).
  const token = await Promise.race([
    supabase.auth.getSession().then(({ data }) => data?.session?.access_token || null),
    new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
  ]).catch(() => null);
  if (!token) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(path, {
      method,
      cache: "no-store",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** { enabled, eligible }: is chat on for the company, and may this person take chats? */
export async function fetchChatAccess() {
  const r = await chatApi("/api/chat/agent/availability").catch(() => null);
  return { enabled: Boolean(r?.ok && r.data?.chat_enabled), eligible: Boolean(r?.ok && r.data?.chat_enabled && r.data?.eligible) };
}

/** True when this person may take chats, so the portal can show the Chat tab. */
export async function fetchChatEligible() {
  const r = await chatApi("/api/chat/agent/availability").catch(() => null);
  return Boolean(r?.ok && r.data?.chat_enabled && r.data?.eligible);
}
