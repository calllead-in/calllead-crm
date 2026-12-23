"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

const SNOOZE_MS = 24 * 60 * 60 * 1000;

// Discount offer shown to company admins. The server decides whether there is one.
// "Remind me later" shrinks it to a small button for a day (remembered in this browser, per user).
export default function CouponOfferBanner({ session, onPay }) {
  const token = session?.access_token || "";
  const [offer, setOffer] = useState(null);
  const [minimized, setMinimized] = useState(false);
  const key = offer ? `offer-snooze:${session?.user?.id}:${offer.code}` : "";

  useEffect(() => {
    if (!key) return;
    let until = 0;
    try { until = Number(window.localStorage.getItem(key)) || 0; } catch {}
    const left = until - Date.now();
    setMinimized(left > 0);
    if (left <= 0) return;
    const timer = setTimeout(() => setMinimized(false), left);
    return () => clearTimeout(timer);
  }, [key, minimized]);

  function snooze(on) {
    try {
      if (on) window.localStorage.setItem(key, String(Date.now() + SNOOZE_MS));
      else window.localStorage.removeItem(key);
    } catch {}
    setMinimized(on);
  }

  useEffect(() => {
    if (!token) return;
    let off = false;
    safeJsonFetch("/api/coupons/validate", { cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
      .then((res) => { if (!off) setOffer(res.ok ? res.data?.offer || null : null); })
      .catch(() => {});
    return () => { off = true; };
  }, [token]);

  if (!offer) return null;
  const till = offer.valid_till
    ? new Date(offer.valid_till).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })
    : "";

  if (minimized) {
    return (
      <div className="ix-28">
        <button type="button" onClick={() => snooze(false)} aria-label={`Show offer: ${offer.label}`} className="ix-29">
          {offer.label}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Discount offer"
      className="ix-30"
    >
      <span>
        <strong>{offer.label}</strong> with code <strong className="ix-31">{offer.code}</strong>
        {offer.max_uses ? `, for the first ${offer.max_uses} customers` : ""}
        {till ? `. Valid till ${till}` : ""}.
      </span>
      <span className="ix-32">
        <button type="button" onClick={onPay} className="ix-33">
          Go to payment
        </button>
        <button type="button" onClick={() => snooze(true)} className="ix-34">
          Remind me later
        </button>
      </span>
    </aside>
  );
}
