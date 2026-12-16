import Link from "next/link";

export const metadata = {
  title: "Pricing",
  description: "Simple per-seat pricing for S2C Telecalling CRM. Sign up free and talk to us about a plan for your team.",
  alternates: { canonical: "/pricing" },
};

// TODO: replace these with your real plans and prices.
const PLANS = [
  ["Starter", "For small teams getting started", ["Core CRM and calling", "Dispositions and follow-ups", "Email support"]],
  ["Team", "For growing calling teams", ["Everything in Starter", "Android app with call log sync and laptop-to-mobile actions", "Roles, reports and agent tracking"], true],
  ["Business", "For larger or custom setups", ["Everything in Team", "Custom fields and integrations", "Priority support"]],
];

export default function Pricing() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Pricing</span>
          <h1>Plans that grow with your team</h1>
          <p className="lead">Licences are per seat. Sign up to try it, then pick a plan that fits.</p>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          <div className="grid g3 flush">
            {PLANS.map(([n, d, items, hot]) => (
              <article className={hot ? "card hot" : "card"} key={n}>
                {hot && <span className="pill b">Most popular</span>}
                <h3>{n}</h3>
                <p>{d}</p>
                <div className="price">Contact us</div>
                <ul className="list">{items.map((x) => <li key={x}>{x}</li>)}</ul>
                <div className="row mt18"><Link className={hot ? "btn p" : "btn"} href="/contact">Get a quote</Link></div>
              </article>
            ))}
          </div>
          <p className="center mt24">Already have an account? <Link href="/portal" className="lk">Sign in</Link> or <Link href="/signup" className="lk">sign up</Link>.</p>
        </div>
      </section>
    </>
  );
}
