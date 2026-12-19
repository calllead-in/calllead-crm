"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const PING_MS = 25000;

async function callApi(path, method = "GET", body) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return null;
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

/** Called when the person logs out, so they stop receiving chats at once. */
export async function chatGoOffline() {
  try {
    await callApi("/api/chat/agent/availability", "POST", { available: false });
  } catch {
    // the server also stops sending chats within two minutes without a check-in
  }
}

// "Available for chat" switch in the portal header. Shows nothing unless the person may take chats
// (chat is on for the company, their role is allowed, and they are a member of the Website Chat campaign).
export default function ChatAvailability({ profile }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const timer = useRef(null);
  const relevant = Boolean(profile?.id && profile?.tenant_id && profile.role !== "super_admin");

  const load = useCallback(async () => {
    const r = await callApi("/api/chat/agent/availability").catch(() => null);
    if (r?.ok) setSt(r.data);
  }, []);

  useEffect(() => {
    if (!relevant) return undefined;
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [relevant, load]);

  // While switched on, check in every 25 seconds. A background tab is slowed by the browser but still checks in.
  const on = Boolean(st?.switched_on && st?.eligible);
  useEffect(() => {
    clearInterval(timer.current);
    if (!on) return undefined;
    const ping = async () => {
      const r = await callApi("/api/chat/agent/ping", "POST").catch(() => null);
      if (r?.ok) setSt(r.data);
    };
    ping();
    timer.current = setInterval(ping, PING_MS);
    return () => clearInterval(timer.current);
  }, [on]);

  if (!relevant || !st?.eligible) return null;

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setNote("");
    const r = await callApi("/api/chat/agent/availability", "POST", { available: !on }).catch(() => null);
    setBusy(false);
    if (r?.ok) setSt(r.data);
    else setNote(r?.data?.error || "Could not change chat status.");
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        title={on ? "You are receiving website chats. Click to stop." : "Click to start receiving website chats."}
        style={{
          display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 10px", borderRadius: 999, cursor: "pointer",
          fontSize: 12, fontWeight: 600, border: `1px solid ${on ? "#86efac" : "#cbd5e1"}`,
          background: on ? "#f0fdf4" : "#f8fafc", color: on ? "#166534" : "#475569",
        }}
      >
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: on ? "#16a34a" : "#94a3b8" }} />
        {busy ? "Please wait…" : on ? `Chat: Available${st.open_chats ? ` (${st.open_chats}/${st.max_open_chats})` : ""}` : "Chat: Off"}
      </button>
      {note && <span style={{ fontSize: 11, color: "#b91c1c" }}>{note}</span>}
    </span>
  );
}
