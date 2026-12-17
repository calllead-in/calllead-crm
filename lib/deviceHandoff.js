"use client";
// Laptop -> the agent's own Android phone (POST /api/device-actions).
// The portal tells this module whether the phone is online ("Mobile Online" pill). When it is:
//   Call      -> an alert is sent to the phone (no laptop dialer opens)
//   SMS       -> an alert with the final message text is sent to the phone
//   WhatsApp / Email -> the agent chooses "Continue on Laptop" or "Send Alert to Mobile App"
// When the phone is offline every button behaves exactly as before.
import { supabase } from "@/lib/supabaseClient";
import { detectMobileDevice } from "@/lib/channelCore";

let mobileOnline = false;
export const setMobileOnlineFlag = (v) => {
  mobileOnline = Boolean(v);
};
export const isMobileOnline = () => mobileOnline;

const emit = (name, detail) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name, { detail }));
};
export const showHandoffToast = (message, kind = "ok") => emit("s2c:handoff-toast", { message, kind });

async function authHeaders() {
  try {
    const { data } = await supabase.auth.getSession();
    const t = data?.session?.access_token;
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch {
    return {};
  }
}

export async function sendToMobile({ actionType, leadId, projectId, phone, payload }) {
  try {
    const res = await fetch("/api/device-actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({
        action_type: actionType,
        lead_id: leadId || undefined,
        project_id: projectId || undefined,
        phone: phone || undefined,
        payload: payload || {},
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) return { ok: true, data };
    return { ok: false, status: res.status, error: data?.error || "Could not reach your Android phone." };
  } catch (e) {
    return { ok: false, status: 0, error: e?.message || "Network error." };
  }
}

// Asks the ChannelHandoffHost (mounted once in the portal) to show the 2-option choice.
export function chooseChannelTarget(channel) {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.__s2cHandoffHost) return resolve("laptop");
    emit("s2c:handoff-choose", { channel, resolve });
  });
}

function openLaptopTel(phone) {
  const cleaned = String(phone || "").replace(/[^+\d]/g, "");
  if (!cleaned || typeof document === "undefined") return;
  const a = document.createElement("a");
  a.href = `tel:${cleaned}`;
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// After a call alert, watch for the phone's call log to arrive and refresh the portal's history.
function watchForSyncedCall(leadId) {
  if (!leadId || typeof window === "undefined") return;
  const started = Date.now();
  let baseline = null;
  const tick = async () => {
    if (Date.now() - started > 5 * 60_000) return;
    try {
      const res = await fetch(`/api/calls?lead_id=${encodeURIComponent(leadId)}&limit=5`, {
        headers: await authHeaders(),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      const newest = (data?.calls || []).find((c) => c.source === "android_app");
      const key = newest ? `${newest.id}:${newest.updated_at || ""}:${newest.disposition || ""}` : "none";
      if (baseline === null) baseline = key;
      else if (key !== baseline) {
        emit("s2c:android-call-synced", { leadId });
        showHandoffToast("Call synced from your Android phone.");
        return;
      }
    } catch {}
    setTimeout(tick, 10_000);
  };
  tick();
}

/**
 * Place a call.
 *  - On a phone / Android app: dials straight away with tel: (no alert, no confirmation). Returns "native".
 *  - On a laptop with the phone online: sends a call alert to the phone. Returns "mobile".
 *  - On a laptop with the phone offline: opens the laptop's own dialer. Returns "laptop".
 */
export function placeCallSmart(rawPhone, { leadId, projectId } = {}) {
  if (detectMobileDevice()) {
    openLaptopTel(rawPhone); // a tel: link: the Android app / mobile browser starts the call immediately
    return "native";
  }
  // Always ask the server: the cached "Mobile Online" flag can be up to 30 s old.
  sendToMobile({ actionType: "call", leadId, projectId, phone: rawPhone }).then((r) => {
    if (r.ok) {
      showHandoffToast("Sent call alert to your Android phone");
      watchForSyncedCall(leadId);
    } else {
      showHandoffToast(`${r.error} Opening on laptop instead.`, "error");
      if (r.status === 409) setMobileOnlineFlag(false);
      openLaptopTel(rawPhone);
    }
  });
  return "mobile";
}

/** SMS / WhatsApp / Email. Runs the laptop fallback when the agent picks it or the phone is unreachable. */
export async function handoffChannel({ channel, leadId, projectId, phone, email, subject, body }, openOnLaptop) {
  let target = "mobile";
  if (channel === "whatsapp" || channel === "email") target = await chooseChannelTarget(channel);
  if (!target) return;
  if (target === "laptop") {
    const msg = openOnLaptop();
    if (msg) showHandoffToast(msg);
    return;
  }
  const payload =
    channel === "email"
      ? { subject, body, to: email }
      : { message: body };
  const r = await sendToMobile({ actionType: channel, leadId, projectId, phone, payload });
  if (r.ok) {
    showHandoffToast(
      channel === "sms" ? "Sent SMS alert to your Android phone"
        : channel === "whatsapp" ? "Sent WhatsApp alert to your Android phone"
        : "Sent email alert to your Android phone"
    );
  } else {
    showHandoffToast(`${r.error} Opening on laptop instead.`, "error");
    if (r.status === 409) setMobileOnlineFlag(false);
    const msg = openOnLaptop();
    if (msg) showHandoffToast(msg);
  }
}
