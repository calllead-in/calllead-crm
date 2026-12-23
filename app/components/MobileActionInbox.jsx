"use client";

import HeaderIcon from "@/app/components/HeaderIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toWhatsAppDigits } from "@/lib/phoneIndia";

// Runs ONLY inside the Android app (its WebView user agent contains "CallLeadApp/" (older builds: "S2CApp/")).
// Polls /api/mobile/device-actions for Call / SMS / WhatsApp / Email alerts the agent sent from the
// laptop and shows one big tap-to-run card per alert. Android needs a tap to start an outside app,
// and the app's own WebView handler already knows how to open tel:, sms:, https://wa.me and mailto:.
// The app records a call it places this way, so its outcome syncs back to the laptop automatically.

const isAppWebView = () =>
  typeof navigator !== "undefined" &&
  (/(CallLeadApp|S2CApp)\//i.test(navigator.userAgent || "") || (typeof window !== "undefined" && Boolean(window.CallLeadApp || window.S2CApp)));

const maskPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length <= 4 ? "****" : `${"*".repeat(d.length - 4)}${d.slice(-4)}`;
};

function buildUrl(a) {
  const phone = String(a.phone || "").replace(/[^+\d]/g, "");
  const digits = toWhatsAppDigits(phone);
  const p = a.payload || {};
  if (a.action_type === "call") return `tel:${phone}`;
  if (a.action_type === "sms") return `sms:${phone}?body=${encodeURIComponent(p.message || "")}`;
  if (a.action_type === "whatsapp") return `https://wa.me/${digits}?text=${encodeURIComponent(p.message || "")}`;
  if (a.action_type === "email") {
    const q = [];
    if (p.subject) q.push(`subject=${encodeURIComponent(p.subject)}`);
    if (p.body) q.push(`body=${encodeURIComponent(p.body)}`);
    return `mailto:${encodeURIComponent(p.to || "")}${q.length ? `?${q.join("&")}` : ""}`;
  }
  return "";
}

const LABEL = { call: "Call now", sms: "Open SMS", whatsapp: "Open WhatsApp", email: "Open Email" };
const ICON = { call: "call", sms: "chat", whatsapp: "chat", email: "mail" };

export default function MobileActionInbox({ userId }) {
  const [enabled, setEnabled] = useState(false);
  const [cards, setCards] = useState([]);
  const seenRef = useRef(new Set());

  useEffect(() => setEnabled(isAppWebView()), []);

  const authHeaders = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const t = data?.session?.access_token;
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let stopped = false;
    const poll = async () => {
      if (stopped || document.hidden) return;
      try {
        const res = await fetch("/api/mobile/device-actions", { headers: await authHeaders(), cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        const fresh = (data?.actions || []).filter((a) => !seenRef.current.has(a.id));
        if (!stopped && fresh.length) {
          fresh.forEach((a) => seenRef.current.add(a.id));
          setCards((prev) => [...prev, ...fresh]);
          try { navigator.vibrate?.([200, 100, 200]); } catch {}
        }
      } catch {}
    };
    poll();
    const timer = setInterval(poll, 4000);
    const onVis = () => !document.hidden && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, userId, authHeaders]);

  // Drop cards that expired while nobody tapped them.
  useEffect(() => {
    if (!cards.length) return undefined;
    const t = setInterval(
      () => setCards((prev) => prev.filter((a) => !a.expires_at || new Date(a.expires_at).getTime() > Date.now())),
      10000
    );
    return () => clearInterval(t);
  }, [cards.length]);

  async function report(id, status, error) {
    try {
      await fetch("/api/mobile/device-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ id, status, error }),
      });
    } catch {}
  }

  function run(a) {
    const url = buildUrl(a);
    setCards((prev) => prev.filter((c) => c.id !== a.id));
    if (!url) return report(a.id, "failed", "Unsupported action");
    report(a.id, "completed");
    // Calls from the laptop open the phone's dialer with the number filled in, like SMS / WhatsApp open their apps.
    const bridge = window.CallLeadApp || window.S2CApp; // S2CApp = older installed builds
    if (a.action_type === "call" && typeof bridge?.dial === "function") {
      try { bridge.dial(String(a.phone || "")); return; } catch {}
    }
    window.location.href = url;
  }

  function dismiss(a) {
    setCards((prev) => prev.filter((c) => c.id !== a.id));
    report(a.id, "failed", "Dismissed on phone");
  }

  if (!enabled || !cards.length) return null;

  return (
    <div className="cl-act-stack" role="region" aria-label="Actions from your laptop" aria-live="assertive">
      {cards.map((a) => {
        const hidden = Boolean(a.payload?.phone_hidden);
        const target = a.action_type === "email" ? a.payload?.to : hidden ? maskPhone(a.phone) : a.phone;
        return (
          <div key={a.id} className="cl-act">
            <div className="cl-act-top">
              <span aria-hidden="true"><HeaderIcon name={ICON[a.action_type] || "phone"} /></span>
              <span className="cl-act-from">Sent from your laptop</span>
              <button type="button" className="cl-act-x" onClick={() => dismiss(a)} aria-label="Dismiss">✕</button>
            </div>
            <div className="cl-act-name">{a.customer_name || "Customer"}</div>
            <div className="cl-act-meta">
              {a.campaign_name ? `${a.campaign_name} · ` : ""}
              {target}
            </div>
            <button type="button" className="cl-act-go" onClick={() => run(a)}>
              {LABEL[a.action_type] || "Open"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
