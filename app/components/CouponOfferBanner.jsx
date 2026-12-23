"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Discount offer shown to company admins. The server decides whether there is one.
export default function CouponOfferBanner({ session, onPay }) {
  const token = session?.access_token || "";
  const [offer, setOffer] = useState(null);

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
      <button type="button" onClick={onPay} style={{ padding: "8px 16px", border: 0, borderRadius: 8, background: "#92400e", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
        Go to payment
      </button>
    </aside>
  );
}
