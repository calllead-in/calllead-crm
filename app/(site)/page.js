import Link from "next/link";
import { SITE, APP } from "@/lib/siteConfig";

export const metadata = {
  title: { absolute: `${SITE.name} | Lead management, calling and call log sync app` },
  description: SITE.description,
  alternates: { canonical: "/" },
};

const FEATURES = [
  ["📋", "Campaigns & prospects", "Create campaigns, import leads from CSV, API or inbound email, and keep every prospect in one place."],
  ["📞", "One-tap calling", "Open a lead, tap call and the phone dials. Your team never copies numbers or switches apps."],
  ["📝", "Dispositions & call details", "Capture outcome, notes and custom fields right after each call with forms you control."],
  ["💬", "SMS, WhatsApp & email", "Send ready templates with the lead's name and details filled in, straight from the call screen."],
  ["⏰", "Follow-ups & alerts", "Never lose a callback. Follow-up reminders surface at the right time for the right agent."],
  ["📊", "Reports & agent tracking", "See calls, talk time, outcomes and agent activity with graphical reports and exports."],
];

const FAQ = [
  ["What does the Android app do?", "After you grant permission, the app syncs the calls you make and receive from your CRM leads into the lead's call history, with direction and outcome (connected, not connected, missed). It also lets you start a call, SMS, WhatsApp or email from your laptop and finish it on your phone."],
  ["What happens when a customer calls my phone?", "If the number belongs to one of your CRM leads, a pop-up appears on your laptop with the customer and campaign, and one click opens the lead. Numbers that are not in your CRM are ignored and never stored."],
  ["What about iPhone?", "iOS does not allow any app to read the call log. iPhone users can still use the full CRM in the browser or install it to the home screen."],
  ["Do I need to install anything to try it?", "No. Sign up, and the web CRM works on any phone or computer. The Android app adds call log sync and laptop-to-mobile actions."],
  ["Who can see my team's calls?", "Access follows your roles: agents see their own work, managers see their team, and each company's data is kept separate."],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: SITE.name,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android",
      description: SITE.description,
      url: SITE.url,
    },
    {
      "@type": "Organization",
      name: SITE.company,
      url: SITE.url,
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="hero">
        <div className="wrap">
          <div>
            <span className="eyebrow">Telecalling CRM for sales teams</span>
            <h1>
              Call leads from your phone. <span className="grad">Every call logged. Every action one click away.</span>
            </h1>
            <p className="lead">
              S2C CRM gives telecallers one screen to call, update the outcome and follow up by SMS,
              WhatsApp or email. The Android app syncs call logs to the CRM automatically and
              lets you start a call or message from your laptop and finish it on your phone.
            </p>
            <div className="row">
              <Link href="/signup" className="btn p">Start free - Sign up</Link>
              <Link href="/download" className="btn">Download Android app</Link>
            </div>
            <ul className="trust">
              <li>Works on any phone</li>
              <li>Multi-user with roles</li>
              <li>Data separated per company</li>
            </ul>
          </div>

          <div aria-hidden="true">
            <div className="phone">
              <div className="bar">Today&apos;s calls<small>12 pending · 5 follow-ups</small></div>
              <div className="body">
                <div className="card"><b>Rahul Sharma</b><span>+91 98•••• 4521 · Home loan</span><div className="pill-row"><span className="pill">Interested</span></div></div>
                <div className="card"><b>Priya Nair</b><span>+91 99•••• 1180 · Callback 4:30 PM</span><div className="pill-row"><span className="pill b">Follow-up</span></div></div>
                <div className="acts"><em>📞 Call</em><em>💬 WhatsApp</em><em>✉️ Email</em></div>
                <div className="card"><b>Last call · 02:41</b><span>📱 Synced from Android app · Outgoing Connected</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap center">
          <span className="eyebrow">Everything in one place</span>
          <h2>Built for how telecalling teams actually work</h2>
          <p className="lead">From the first lead to the closing call, your team stays in one simple screen.</p>
          <div className="grid g3 tl">
            {FEATURES.map(([i, t, d]) => (
              <article className="card" key={t}>
                <div className="ico">{i}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
          <p className="mt24"><Link href="/features" className="btn">See all features</Link></p>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap center">
          <span className="eyebrow">How it works</span>
          <h2>Up and calling in three steps</h2>
          <div className="grid g3 steps tl">
            <div className="card"><h3>Sign up &amp; add your team</h3><p>Create your company account, add agents and managers, and set the dispositions you need.</p></div>
            <div className="card"><h3>Import leads &amp; assign</h3><p>Upload a CSV or connect your lead sources, then allocate leads to agents in a campaign.</p></div>
            <div className="card"><h3>Call with the app</h3><p>Agents sign in on the Android app and call. Call logs sync to each lead, and calls from your laptop open on your phone.</p></div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Mobile app</span>
            <h2>Call log sync and laptop-to-mobile handoff</h2>
            <p>The browser alone cannot see a phone&apos;s call history. The S2C Android app can, with your permission, so every call lands on the right lead. Click Call, SMS, WhatsApp or Email on your laptop and get an alert on your phone to finish it.</p>
            <ul className="list">
              <li>Same CRM, same login - opens inside the app</li>
              <li>Call history captured after each call</li>
              <li>Live pop-up on your laptop when a CRM customer calls your phone</li>
              <li>You choose which permissions to grant</li>
            </ul>
            <div className="row mt20">
              <Link href="/download" className="btn p">Get the app</Link>
            </div>
          </div>
          <div className="card">
            <h3>Platform support</h3>
            <div className="tscroll"><table className="table">
              <thead><tr><th>Platform</th><th>CRM</th><th>Call log sync + laptop-to-mobile</th></tr></thead>
              <tbody>
                <tr><td>Android app</td><td>Yes</td><td>Yes</td></tr>
                <tr><td>iPhone / iPad</td><td>Yes (web / home screen)</td><td>Not allowed by iOS</td></tr>
                <tr><td>Desktop browser</td><td>Yes</td><td>View synced call history</td></tr>
              </tbody>
            </table></div>
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap w820">
          <div className="center"><h2>Frequently asked questions</h2></div>
          <div className="mt24">
            {FAQ.map(([q, a]) => (<details key={q}><summary>{q}</summary><p>{a}</p></details>))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="cta">
            <h2>Ready to organise your calling?</h2>
            <p>Create your account in minutes. No installation needed to start.</p>
            <div className="row">
              <Link href="/signup" className="btn p inv">Sign up</Link>
              <Link href="/portal" className="btn ghost-inv">Sign in</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
