import Link from "next/link";

export const metadata = {
  title: "Features - leads, calling, dispositions, reports",
  description:
    "Explore S2C Telecalling CRM: campaigns, lead import, one-tap calling, dispositions, SMS/WhatsApp/email templates, follow-ups, team roles and reports.",
  alternates: { canonical: "/features" },
};

const GROUPS = [
  ["Lead & campaign management", "📋", [
    "Campaigns with their own statuses, fields and dispositions",
    "Import leads from CSV, API or inbound email",
    "Browse, filter and edit prospects",
    "Allocate leads to agents and teams",
  ]],
  ["Calling & call details", "📞", [
    "Pending-calls queue with an active-call screen",
    "One-tap dial from the lead",
    "Disposition forms and notes after every call",
    "Call timer and call history per lead",
  ]],
  ["Messaging", "💬", [
    "SMS templates with lead variables",
    "WhatsApp templates and quick-contact actions",
    "Email templates sent from the call screen",
    "Every send is logged for reporting",
  ]],
  ["Follow-ups", "⏰", [
    "Schedule callbacks while updating a disposition",
    "Follow-up alerts banner for agents",
    "Dedicated follow-up list",
  ]],
  ["Teams, roles & security", "🔐", [
    "Role hierarchy: admin, manager, team lead, agent",
    "Granular access for staff roles",
    "Each company's data kept separate",
    "Session controls and inactivity timeout",
  ]],
  ["Reports & tracking", "📊", [
    "Graphical reports and exportable tables",
    "Agent activity tracking",
    "Channel-send reports for SMS, WhatsApp and email",
  ]],
];

export default function Features() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Features</span>
          <h1>Everything your calling team needs</h1>
          <p className="lead">Simple on a phone, powerful for managers. Here is what you get.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="grid g3 flush">
            {GROUPS.map(([t, i, items]) => (
              <article className="card" key={t}>
                <div className="ico">{i}</div>
                <h3>{t}</h3>
                <ul className="list mt12">
                  {items.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Android app</span>
            <h2>Call log sync and laptop-to-mobile handoff</h2>
            <p>With your permission the Android app reads the phone&apos;s call history and adds it to the matching lead in your CRM, marked Android App with direction (Inbound or Outbound) and outcome (Connected, Not Connected or Missed). Numbers that are not CRM leads are ignored.</p>
            <ul className="list">
              <li>Permissions requested one by one, with a clear reason</li>
              <li>Live incoming-call pop-up on your laptop for CRM customers</li>
              <li>Call, SMS, WhatsApp and Email from the laptop, finished on your phone</li>
              <li>Syncs on Wi-Fi or mobile data, retries if offline</li>
            </ul>
            <div className="row mt18"><Link className="btn p" href="/download">Download the app</Link></div>
          </div>
          <div className="note">
            <p><strong>Good to know:</strong> only calls with numbers that exist in your CRM, and that you are allowed to see, are synced or shown. Your laptop and phone can both stay signed in at the same time. On iPhone, the CRM works in the browser but Apple does not permit call log access.</p>
          </div>
        </div>
      </section>
    </>
  );
}
