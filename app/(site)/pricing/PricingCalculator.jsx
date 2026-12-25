"use client";

import { useState } from "react";
import { DURATION_OPTIONS, computeLicenseQuote, formatINR } from "@/lib/pricing";
import { applyCouponToQuote, normalizeCouponCode } from "@/lib/coupons";

const field = { display: "block", width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 10, fontSize: "1rem", marginTop: 6, background: "#fff" };

export default function PricingCalculator({ offers = [] }) {
  const [code, setCode] = useState("");
  const [users, setUsers] = useState("5");
  const [months, setMonths] = useState(3);
  const q = computeLicenseQuote(users, months);
  const monthly = q.ratePerMonth * q.users;
  const offer = offers.find((o) => o.code.toUpperCase() === normalizeCouponCode(code));
  const effect = offer ? applyCouponToQuote(offer, { subtotal_paise: q.totalAmount * 100 }) : null;

  return (
    <article id="estimate" className="card ix-7">
      <h3>Estimate your price</h3>
      <div className="ix-8">
        <label>
          Users (seats)
          <input type="number" min={1} max={5000} value={users} onChange={(e) => setUsers(e.target.value)} className="ix-9" />
        </label>
        <label>
          Plan length
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="ix-9">
            {DURATION_OPTIONS.map((d) => <option key={d.months} value={d.months}>{d.label}</option>)}
          </select>
        </label>
      </div>
      {offers.length > 0 && (
        <div className="ix-8">
          <label>
            Coupon code
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" className="ix-9" />
          </label>
          <div>
            {offers.map((o) => (
              <button key={o.code} type="button" className="btn sm" onClick={() => setCode(o.code)}>Apply {o.code}</button>
            ))}
          </div>
        </div>
      )}
      <div className="price ix-10" aria-live="polite">
        {effect && <s style={{ fontSize: "1.1rem", opacity: 0.6, marginRight: 10 }}>{formatINR(q.totalAmount)}</s>}
        {formatINR(effect ? effect.total_payable_paise / 100 : q.totalAmount)}
      </div>
      {effect && (
        <p className="small">
          You save {formatINR(effect.discount_paise / 100)}. Enter {offer.code} again on the payment screen after you sign in.
        </p>
      )}
      {!effect && code.trim() && <p className="small">This code is not a current website offer. You can try it on the payment screen.</p>}
      <p className="small">
        {q.users} user(s) × {formatINR(q.ratePerMonth)} per user per month × {q.months} month(s) ({q.slabLabel}).
        About {formatINR(monthly)} per month for the team.
      </p>
    </article>
  );
}
