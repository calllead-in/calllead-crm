"use client";

import { useState } from "react";
import { DURATION_OPTIONS, computeLicenseQuote, formatINR } from "@/lib/pricing";

const field = { display: "block", width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 10, fontSize: "1rem", marginTop: 6, background: "#fff" };

export default function PricingCalculator() {
  const [users, setUsers] = useState("5");
  const [months, setMonths] = useState(3);
  const q = computeLicenseQuote(users, months);
  const monthly = q.ratePerMonth * q.users;

  return (
    <article className="card ix-7">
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
      <div className="price ix-10">{formatINR(q.totalAmount)}</div>
      <p className="small">
        {q.users} user(s) × {formatINR(q.ratePerMonth)} per user per month × {q.months} month(s) ({q.slabLabel}).
        About {formatINR(monthly)} per month for the team.
      </p>
    </article>
  );
}
