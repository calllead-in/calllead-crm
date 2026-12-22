import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { FEATURE_TABS } from "@/lib/siteContent";
import OpenChatButton from "../OpenChatButton";

export const metadata = pageMetadata({
  title: "Features - leads, calling, website chat, reports",
  description:
    "Explore CallLead: campaigns, lead import, one-tap calling, dispositions, SMS/WhatsApp/email templates, follow-ups, website live chat, Android call log sync, team roles and reports.",
  path: "/features",
});

export default function Features() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Features</span>
          <h1>Everything your calling team needs</h1>
          <p className="lead">Simple on a phone, powerful for managers. Here is what you get, from the first lead to the closing call.</p>
          <nav className="toc" aria-label="On this page">
            {FEATURE_TABS.map((t) => <a key={t.id} href={`#${t.id}`}>{t.icon} {t.title}</a>)}
            <a href="#android">📱 Android app</a>
          </nav>
        </div>
      </section>

      {FEATURE_TABS.map((t, i) => (
        <section key={t.id} id={t.id} className={`sec fsec${i % 2 ? " soft" : ""}`}>
          <div className="wrap split">
            <div>
              <div className="ico">{t.icon}</div>
              <h2>{t.title}</h2>
              <p className="lead">{t.blurb}</p>
              {t.id === "chat" && (
                <div className="row mt18">
                  <OpenChatButton className="btn p">Try the chat</OpenChatButton>
                  <Link href="/signup" className="btn">Start free trial</Link>
                </div>
              )}
            </div>
            <div className="card">
              <ul className="list">
                {t.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          </div>
        </section>
      ))}

      <section className="sec fsec" id="android">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Android app</span>
            <h2>Call log sync and laptop-to-mobile handoff</h2>
            <p>With your permission the Android app reads the phone&apos;s call history and adds it to the matching lead in your CRM, marked Android App with direction (Inbound or Outbound) and outcome (Connected, Not Connected or Missed). Numbers that are not CRM leads are ignored. The app never records audio.</p>
            <ul className="list">
              <li>Permissions requested one by one, with a clear reason</li>
              <li>Live incoming-call pop-up on your laptop for CRM customers</li>
              <li>Call, SMS, WhatsApp and Email from the laptop, finished on your phone</li>
              <li>Android notification when a website chat is assigned to you</li>
              <li>Syncs on Wi-Fi or mobile data, retries if offline</li>
            </ul>
            <div className="row mt18"><Link className="btn p" href="/download">Download the app</Link></div>
          </div>
          <div className="note">
            <p><strong>Good to know:</strong> only calls with numbers that exist in your CRM, and that you are allowed to see, are synced or shown. Your laptop and phone can both stay signed in at the same time. On iPhone, the CRM works in the browser but Apple does not permit call log access.</p>
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap">
          <div className="cta">
            <h2>See it with your own team</h2>
            <p>Start the 15-day free trial, or ask us anything in chat.</p>
            <div className="row">
              <Link href="/signup" className="btn p inv">Start free trial</Link>
              <OpenChatButton className="btn ghost-inv">Chat with us</OpenChatButton>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
