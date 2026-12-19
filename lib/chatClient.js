"use client";
import { supabase } from "@/lib/supabaseClient";

// Browser helper for the chat screens: calls our own API with the logged-in person's token.
export async function chatApi(path, method = "GET", body) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return null;
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}

/** True when this person may take chats, so the portal can show the Chat tab. */
export async function fetchChatEligible() {
  const r = await chatApi("/api/chat/agent/availability").catch(() => null);
  return Boolean(r?.ok && r.data?.chat_enabled && r.data?.eligible);
}
