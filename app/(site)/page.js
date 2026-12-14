import Link from "next/link";
import { SITE, APP } from "@/lib/siteConfig";

export const metadata = {
  title: { absolute: `${SITE.name} | Lead management, calling and call recording app` },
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
  ["Does the app record calls?", "On Android, the app collects the call recordings your phone's own dialer saves and attaches them to the call in your CRM, after you grant permission. Recording must be switched on in the phone's dialer settings. Android does not let any app record the call audio directly."],
  ["What about iPhone?", "iOS does not allow any app to read the call log or access call recordings. iPhone users can still use the full CRM in the browser or install it to the home screen; for recorded calls on iPhone we recommend cloud telephony."],
  ["Do I need to install anything to try it?", "No. Sign up, and the web CRM works on any phone or computer. The Android app adds call log and recording sync."],
  ["Who can see my team's calls and recordings?", "Access follows your roles: agents see their own work, managers see their team, and each company's data is kept separate."],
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
              Call leads from your phone. <span className="grad">Every call logged and recorded.</span>
            </h1>
            <p className="lead">
              S2C CRM gives telecallers one screen to call, update the outcome and follow up by SMS,
              WhatsApp or email. The Android app syncs call logs and recordings to the CRM
              automatically.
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
                <div className="card"><b>Rahul Sharma</b><span>+91 98•••• 4521 · Home loan</span><div style={{ marginTop: 6 }}><span className="pill">Interested</span></div></div>
                <div className="card"><b>Priya Nair</b><span>+91 99•••• 1180 · Callback 4:30 PM</span><div style={{ marginTop: 6 }}><span className="pill b">Follow-up</span></div></div>
                <div className="acts"><em>📞 Call</em><em>💬 WhatsApp</em><em>✉️ Email</em></div>
                <div className="card"><b>Last call · 02:41</b><span>🎙 Recording attached</span></div>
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
          <div className="grid g3" style={{ textAlign: "left" }}>
            {FEATURES.map(([i, t, d]) => (
              <article className="card" key={t}>
                <div className="ico">{i}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
          <p style={{ marginTop: 24 }}><Link href="/features" className="btn">See all features</Link></p>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap center">
          <span className="eyebrow">How it works</span>
          <h2>Up and calling in three steps</h2>
          <div className="grid g3 steps" style={{ textAlign: "left" }}>
            <div className="card"><h3>Sign up &amp; add your team</h3><p>Create your company account, add agents and managers, and set the dispositions you need.</p></div>
            <div className="card"><h3>Import leads &amp; assign</h3><p>Upload a CSV or connect your lead sources, then allocate leads to agents in a campaign.</p></div>
            <div className="card"><h3>Call with the app</h3><p>Agents sign in on the Android app and call. Call logs and recordings sync to each lead.</p></div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Mobile app</span>
            <h2>Call logs and recordings, without the manual work</h2>
            <p>The browser alone cannot see a phone&apos;s call history or recordings. The S2C Android app can, with your permission, so managers get proof of every conversation.</p>
            <ul className="list">
              <li>Same CRM, same login - opens inside the app</li>
              <li>Call history captured after each call</li>
              <li>Recordings attached to the right lead and call</li>
              <li>You choose which permissions to grant</li>
            </ul>
            <div className="row" style={{ marginTop: 20 }}>
              <Link href="/download" className="btn p">Get the app</Link>
            </div>
          </div>
          <div className="card">
            <h3>Platform support</h3>
            <div className="tscroll"><table className="table">
              <thead><tr><th>Platform</th><th>CRM</th><th>Call log + recording</th></tr></thead>
              <tbody>
                <tr><td>Android app</td><td>Yes</td><td>Yes (dialer recordings)</td></tr>
                <tr><td>iPhone / iPad</td><td>Yes (web / home screen)</td><td>Not allowed by iOS</td></tr>
                <tr><td>Desktop browser</td><td>Yes</td><td>View recordings</td></tr>
              </tbody>
            </table></div>
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <div className="center"><h2>Frequently asked questions</h2></div>
          <div style={{ marginTop: 24 }}>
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
              <Link href="/signup" className="btn p" style={{ background: "#fff", color: "#312e81" }}>Sign up</Link>
              <Link href="/portal" className="btn" style={{ background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,.5)" }}>Sign in</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
