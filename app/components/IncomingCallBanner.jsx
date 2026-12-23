"use client";

import HeaderIcon from "@/app/components/HeaderIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { setIncomingCallContext } from "@/lib/incomingCallContext";

// Live "customer is calling your Android phone" cards, fed by Supabase Realtime on
// public.incoming_call_events (RLS: an agent only ever receives their own rows).
// The server already masks the number for campaigns with hide_phone_numbers, so this
// component shows phone_normalized exactly as stored and never looks the number up itself.

const ENDED_STATES = new Set(["ended", "missed", "dismissed"]);
const SOUND_KEY = "s2c_incoming_call_sound";

function isLive(row) {
  if (!row?.id || !row.event_state) return false;
  if (ENDED_STATES.has(row.event_state)) return false;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return false;
  return true;
}

function showPhone(raw) {
  const p = String(raw || "");
  if (!p) return "Unknown number";
  if (p.includes("*")) return p; // already masked by the server
  const d = p.replace(/\D/g, "");
  if (d.length < 10) return p;
  const cc = d.length > 10 ? `+${d.slice(0, d.length - 10)} ` : "";
  return `${cc}${d.slice(-10, -5)} ${d.slice(-5)}`;
}

export default function IncomingCallBanner({ userId, leads = [], onOpenLead, onNotify }) {
  const [cards, setCards] = useState([]);
  const knownRef = useRef(new Map());
  const beepedRef = useRef(new Set());

  const apply = useCallback((row) => {
    if (!row?.id) return;
    if (isLive(row)) knownRef.current.set(row.id, row);
    else knownRef.current.delete(row.id);
    setCards(
      [...knownRef.current.values()].sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
      )
    );
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    knownRef.current = new Map();
    setCards([]);

    // Pick up anything already ringing (page opened or reconnected mid-call).
    supabase
      .from("incoming_call_events")
      .select("*")
      .eq("user_id", userId)
      .eq("event_state", "ringing")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (!cancelled) (data || []).forEach(apply);
      });

    const channel = supabase
      .channel(`incoming-calls-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "incoming_call_events", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            apply({ ...(payload.old || {}), event_state: "dismissed" });
            return;
          }
          apply(payload.new);
        }
      )
      .subscribe();

    // Drop cards whose expiry passed even if no "ended" event ever arrived.
    const sweep = setInterval(() => {
      let changed = false;
      for (const [id, r] of knownRef.current) {
        if (!isLive(r)) {
          knownRef.current.delete(id);
          changed = true;
        }
      }
      if (changed) setCards([...knownRef.current.values()]);
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(sweep);
      supabase.removeChannel(channel);
    };
  }, [userId, apply]);

  // One short beep per new ringing call (browsers may block it until the page was clicked once).
  useEffect(() => {
    for (const c of cards) {
      if (c.event_state !== "ringing" || beepedRef.current.has(c.id)) continue;
      beepedRef.current.add(c.id);
      try {
        if (window.localStorage.getItem(SOUND_KEY) === "off") continue;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) continue;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 880;
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
        osc.onended = () => ctx.close().catch(() => {});
      } catch {}
    }
  }, [cards]);

  function markDismissed(card) {
    apply({ ...card, event_state: "dismissed" });
    return supabase
      .from("incoming_call_events")
      .update({ event_state: "dismissed", updated_at: new Date().toISOString() })
      .eq("id", card.id)
      .eq("user_id", userId)
      .in("event_state", ["ringing", "answered"]);
  }

  async function open(card) {
    let found = (leads || []).find((l) => String(l.id) === String(card.lead_id));
    if (!found) {
      // The lead is not in the loaded campaign list: fetch it so the workspace still opens.
      try {
        const { data } = await supabase.from("leads").select("*").eq("id", card.lead_id).maybeSingle();
        if (data) found = { ...data, __forceReload: true };
      } catch {}
    }
    if (!found) {
      onNotify?.("Could not open this lead. Search for it in its campaign.");
      return;
    }
    setIncomingCallContext(found.id, card.android_call_id); // saving the record links to this exact call
    onOpenLead?.(found);
    markDismissed(card).then(() => {});
  }

  if (!cards.length) return null;

  return (
    <div className="cl-incall-stack" role="region" aria-label="Incoming calls" aria-live="assertive">
      {cards.map((c) => (
        <div key={c.id} className={`cl-incall${c.event_state === "answered" ? " cl-incall--on" : ""}`}>
          <div className="cl-incall-icon" aria-hidden="true"><HeaderIcon name="call" /></div>
          <div className="cl-incall-body">
            <div className="cl-incall-title">
              {c.event_state === "answered" ? "On a call (Android phone)" : "Incoming call on your Android phone"}
            </div>
            <div className="cl-incall-name">{c.caller_name || "CRM customer"}</div>
            <div className="cl-incall-meta">
              {c.campaign_name ? <span>{c.campaign_name}</span> : null}
              <span>{showPhone(c.phone_normalized)}</span>
            </div>
          </div>
          <div className="cl-incall-actions">
            <button type="button" className="cl-incall-open" onClick={() => open(c)}>
              Open Lead Workspace
            </button>
            <button type="button" className="cl-incall-x" onClick={() => markDismissed(c).then(() => {})} aria-label="Dismiss">
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
