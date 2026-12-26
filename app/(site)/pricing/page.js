import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import PricingCalculator from "./PricingCalculator";
import OfferStrip from "../OfferStrip";
import { getPublicOffers } from "@/lib/publicOffers.server";
import { PRICING_SLABS, DURATION_OPTIONS, PLAN_INCLUDES, formatINR } from "@/lib/pricing";

export const metadata = pageMetadata({
  title: "Telecalling CRM pricing per user",
  description:
    "Telecalling CRM pricing from ₹299 to ₹599 per user per month, based on team size and plan length. Estimate your cost and start with a 15-day free trial.",
  path: "/pricing",
});

const FAQ = [
  ["How is the price worked out?", "You pay per user (seat) per month. The more users you add and the longer the plan, the lower the monthly rate per user."],
  ["Do admins need a seat?", "No. Tenant Admin access is free. Seats are for the people who make calls and manage leads: agents, team leaders and supervisors."],
  ["How do I pay?", "Sign in, open the Transactions tab, choose users and plan length, and pay by UPI or QR (or bank transfer). The exact amount is filled in for you. Then enter your transaction (UTR) number and upload the screenshot."],
  ["When do my seats start?", "Seats are added after we verify your payment. We do not add them automatically when you submit."],
  ["Can I add users later?", "Yes. Add seats any time from the same Transactions tab."],
];

export const revalidate = 300;

export default async function Pricing() {
  const offers = await getPublicOffers();
  return (
    <>
      <OfferStrip offers={offers} />
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Pricing</span>
          <h1>Telecalling CRM pricing, simple and per user</h1>
          <p className="lead">Pay per user per month. Longer plans and bigger teams get a lower rate. Sign up free to try it, pay when you are ready.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="tscroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Team size</th>
                  {DURATION_OPTIONS.map((d) => <th key={d.months}>{d.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {PRICING_SLABS.map((s) => (
                  <tr key={s.label}>
                    <td><b>{s.label}</b></td>
                    {DURATION_OPTIONS.map((d) => <td key={d.months}>{formatINR(s.rates[d.months])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small center mt18">Rupees per user per month. Tenant Admin access is free.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <PricingCalculator offers={offers} />
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2 className="center">Every telecalling CRM plan includes</h2>
          <ul className="list ix-11">
            {PLAN_INCLUDES.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2 className="center">How to start</h2>
          <div className="grid g3 flush mt18">
            <article className="card"><h3>1. Sign up free</h3><p>Create your company account and add your team.</p></article>
            <article className="card"><h3>2. Choose seats</h3><p>After you sign in, pick the number of users and plan length. The price is shown before you pay.</p></article>
            <article className="card"><h3>3. Pay by UPI / QR</h3><p>Scan the QR or use bank transfer, enter your UTR and upload the screenshot. Seats start once we verify it.</p></article>
          </div>
          <div className="row mt24 ix-6">
            <Link className="btn p" href="/signup">Sign up free</Link>
            <Link className="btn" href="/portal">Sign in to pay</Link>
            <Link className="btn" href="/contact">Talk to us</Link>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap ix-12">
          <h2 className="center">Questions</h2>
          {FAQ.map(([q, a]) => (
            <div key={q} className="mt18">
              <h3>{q}</h3>
              <p>{a}</p>
            </div>
          ))}
          <p className="center mt24">Need more than 100 users or a custom setup? <Link href="/contact" className="lk">Contact us</Link>.</p>
        </div>
      </section>
    </>
  );
}
