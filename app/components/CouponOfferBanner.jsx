"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

const SNOOZE_MS = 24 * 60 * 60 * 1000;

// Discount offer shown to company admins. The server decides whether there is one.
// "Remind me later" shrinks it to a small button for a day (remembered in this browser, per user).
export default function CouponOfferBanner({ session, onPay }) {
  const token = session?.access_token || "";
  const [offers, setOffers] = useState([]);
  const [minimized, setMinimized] = useState(false);
  // A newly added coupon changes the key, so a snoozed banner opens again for it.
  const key = offers.length ? `offer-snooze:${session?.user?.id}:${offers.map((o) => o.code).sort().join(",")}` : "";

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
    const load = () =>
      safeJsonFetch("/api/coupons/validate", { cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
        .then((res) => { if (!off && res.ok) setOffers(res.data?.offers || []); })
        .catch(() => {});
    load();
    window.addEventListener("coupons:changed", load);
    window.addEventListener("focus", load);
    return () => {
      off = true;
      window.removeEventListener("coupons:changed", load);
      window.removeEventListener("focus", load);
    };
  }, [token]);

  if (!offers.length) return null;
  const day = (v) => new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
  const summary = offers.length === 1 ? offers[0].label : `${offers.length} offers`;

  if (minimized) {
    return (
      <div className="ix-28">
        <button type="button" onClick={() => snooze(false)} aria-label={`Show offer: ${summary}`} className="ix-29">
          {summary}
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
        {offers.map((o) => (
          <span key={o.code} style={{ display: "block" }}>
            <strong>{o.label}</strong> with code <strong className="ix-31">{o.code}</strong>
            {o.max_uses ? `, for the first ${o.max_uses} customers` : ""}
            {o.valid_till ? `. Valid till ${day(o.valid_till)}` : ""}.
          </span>
        ))}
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
