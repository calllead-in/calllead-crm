import Link from "next/link";

const day = (v) => new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export default function OfferStrip({ offers }) {
  if (!offers?.length) return null;
  return (
    <aside aria-label="Current offers" style={{ background: "#fef3c7", color: "#78350f", padding: "12px 16px", textAlign: "center" }}>
      {offers.map((o) => (
        <div key={o.code}>
          🎉 <strong>{o.label}</strong> with code <strong>{o.code}</strong>
          {o.max_uses ? `, for the first ${o.max_uses} customers` : ""}
          {o.valid_till ? `, valid till ${day(o.valid_till)}` : ""}.{" "}
          <Link href="/pricing#estimate" style={{ textDecoration: "underline", fontWeight: 700 }}>See your discounted price</Link>
        </div>
      ))}
    </aside>
  );
}
