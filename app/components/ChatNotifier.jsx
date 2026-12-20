"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi, fetchChatEligible } from "@/lib/chatClient";

const POLL_MS = 5000;
const MSG_QUIET_MS = 30000; // one alert per chat for visitor messages within 30 seconds
const SOUND_KEY = "s2c_chat_sound";

// Bell in the portal header for people who take website chats: red count of chats waiting for a reply,
// a short sound for a new chat or message, a desktop notification when the tab is in the background,
// and a count in the browser tab title. Shows nothing for people who cannot take chats.
export default function ChatNotifier({ profile, activeTab, onOpen }) {
  const [eligible, setEligible] = useState(false);
  const [count, setCount] = useState(0);
  const [overdue, setOverdue] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [perm, setPerm] = useState("unsupported");
  const seen = useRef(new Map()); // chat id -> last visitor message time we have already alerted for
  const primed = useRef(false);
  const lastNote = useRef(new Map()); // chat id -> time of last message alert
  const ctxRef = useRef(null);
  const activeRef = useRef(activeTab);
  const soundRef = useRef(true);
  const baseTitle = useRef("");
  const countRef = useRef(0);

  useEffect(() => { activeRef.current = activeTab; }, [activeTab]);
  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SOUND_KEY) === "off") setSoundOn(false);
    } catch { /* ignore */ }
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);

  // Browsers only allow sound after the person has clicked or typed once on the page.
  useEffect(() => {
    const unlock = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!ctxRef.current) ctxRef.current = new AC();
        if (ctxRef.current.state === "suspended") ctxRef.current.resume();
      } catch { /* ignore */ }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const relevant = Boolean(profile?.id && profile?.tenant_id && profile.role !== "super_admin");

  useEffect(() => {
    if (!relevant) return undefined;
    let alive = true;
    const check = () => fetchChatEligible().then((ok) => alive && setEligible(ok)).catch(() => {});
    check();
    const t = setInterval(check, 120000);
    return () => { alive = false; clearInterval(t); };
  }, [relevant]);

  const beep = useCallback(() => {
    try {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== "running") return;
      [880, 1175].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        const t = ctx.currentTime + i * 0.2;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.start(t);
        o.stop(t + 0.2);
      });
    } catch { /* sound is optional */ }
  }, []);

  const desktopNote = useCallback((title, body, tag) => {
    try {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const n = new Notification(title, { body, tag, renotify: true });
      n.onclick = () => {
        window.focus();
        onOpen?.();
        n.close();
      };
    } catch { /* ignore */ }
  }, [onOpen]);

  useEffect(() => {
    if (!eligible) return undefined;
    let stopped = false;
    const poll = async () => {
      const r = await chatApi("/api/chat/agent/alerts").catch(() => null);
      if (stopped || !r?.ok) return;
      const items = r.data.items || [];
      const needs = items.filter((i) => i.needs_reply).length;
      countRef.current = needs;
      setCount(needs);
      setOverdue(items.filter((i) => i.overdue).length);

      const events = [];
      items.forEach((it) => {
        const prev = seen.current.get(it.id);
        if (primed.current) {
          if (prev === undefined) events.push({ type: "chat", it });
          else if (it.last_visitor_ms > prev) events.push({ type: "msg", it });
        }
        seen.current.set(it.id, it.last_visitor_ms);
      });
      primed.current = true; // the first check only fills the bell; no sound for chats already waiting
      if (!events.length) return;

      const now = Date.now();
      const viewing = activeRef.current === "Chat" && !document.hidden;
      let ring = false;
      events.forEach(({ type, it }) => {
        if (type === "msg") {
          if (now - (lastNote.current.get(it.id) || 0) < MSG_QUIET_MS) return;
          if (viewing) return; // already looking at the chat screen
        }
        lastNote.current.set(it.id, now);
        ring = true;
        if (document.hidden || !document.hasFocus()) {
          desktopNote(
            type === "chat" ? `New chat: ${it.name}` : `New message from ${it.name}`,
            type === "chat" ? "A website visitor wants to talk. Click to open." : "Click to open the chat.",
            `s2c-chat-${it.id}`
          );
        }
      });
      if (ring && soundRef.current) beep();
    };
    poll();
    const t = setInterval(poll, POLL_MS);
    return () => { stopped = true; clearInterval(t); };
  }, [eligible, beep, desktopNote]);

  // Count in the browser tab title while the tab is in the background.
  useEffect(() => {
    if (!eligible) return undefined;
    if (!baseTitle.current) baseTitle.current = document.title.replace(/^\(\d+\)\s*/, "");
    const apply = () => {
      const base = baseTitle.current || "CallLead";
      document.title = countRef.current > 0 && document.hidden ? `(${countRef.current}) Chat waiting - ${base}` : base;
    };
    apply();
    document.addEventListener("visibilitychange", apply);
    const t = setInterval(apply, 2000);
    return () => {
      document.removeEventListener("visibilitychange", apply);
      clearInterval(t);
      document.title = baseTitle.current || document.title;
    };
  }, [eligible, count]);

  if (!relevant || !eligible) return null;

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    try { window.localStorage.setItem(SOUND_KEY, next ? "on" : "off"); } catch { /* ignore */ }
    if (next) beep();
  }

  async function askPermission() {
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
    } catch { /* ignore */ }
  }

  const btn = {
    display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, cursor: "pointer",
    fontSize: 12, fontWeight: 600, border: "1px solid #cbd5e1", background: "#f8fafc", color: "#475569",
  };

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <button
        type="button"
        onClick={() => onOpen?.()}
        title={overdue ? `${overdue} chat${overdue === 1 ? "" : "s"} overdue. Reply now or it moves to another agent.` : count ? `${count} chat${count === 1 ? "" : "s"} waiting for your reply` : "No chats waiting for a reply"}
        aria-label="Open chats"
        style={{ ...btn, ...(overdue ? { borderColor: "#dc2626", background: "#dc2626", color: "#fff" } : count ? { borderColor: "#fca5a5", background: "#fef2f2", color: "#b91c1c" } : {}) }}
      >
        <span aria-hidden="true">🔔</span>
        {count > 0 && <span>{count}</span>}
        {overdue > 0 && <span>Reply now</span>}
      </button>
      <button
        type="button"
        onClick={toggleSound}
        title={soundOn ? "Chat sound is on. Click to mute." : "Chat sound is muted. Click to turn on."}
        aria-label="Toggle chat sound"
        style={btn}
      >
        <span aria-hidden="true">{soundOn ? "🔊" : "🔇"}</span>
      </button>
      {perm === "default" && (
        <button type="button" onClick={askPermission} title="Get a desktop alert when this tab is in the background" style={btn}>
          Enable alerts
        </button>
      )}
    </span>
  );
}
