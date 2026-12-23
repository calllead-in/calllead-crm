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
      <div style={{ display: "flex", justifyContent: "flex-end", margin: "0 0 12px" }}>
        <button type="button" onClick={() => snooze(false)} aria-label={`Show offer: ${offer.label}`} style={{ padding: "6px 12px", border: "1px dashed #b45309", borderRadius: 999, background: "#fffbeb", color: "#451a03", fontWeight: 600, cursor: "pointer" }}>
          {offer.label}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Discount offer"
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "0 0 12px", padding: "12px 16px", border: "1px dashed #b45309", borderRadius: 10, background: "#fffbeb", color: "#451a03" }}
    >
      <span>
        <strong>{offer.label}</strong> with code <strong style={{ userSelect: "all" }}>{offer.code}</strong>
        {offer.max_uses ? `, for the first ${offer.max_uses} customers` : ""}
        {till ? `. Valid till ${till}` : ""}.
      </span>
      <span style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" onClick={onPay} style={{ padding: "8px 16px", border: 0, borderRadius: 8, background: "#92400e", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
          Go to payment
        </button>
        <button type="button" onClick={() => snooze(true)} style={{ padding: "8px 16px", border: "1px solid #92400e", borderRadius: 8, background: "transparent", color: "#92400e", fontWeight: 600, cursor: "pointer" }}>
          Remind me later
        </button>
      </span>
    </aside>
  );
}
