import Link from "next/link";
import { SITE } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";
import { PRICING_SLABS, formatINR } from "@/lib/pricing";
import { FEATURE_TABS, USE_CASES, SITE_FAQ } from "@/lib/siteContent";
import FeatureExplorer from "./FeatureExplorer";
import OpenChatButton from "./OpenChatButton";
import ProductVideo from "./ProductVideo";
import PricingCalculator from "./pricing/PricingCalculator";
import OfferStrip from "./OfferStrip";
import { getPublicOffers } from "@/lib/publicOffers.server";

export const metadata = {
  title: { absolute: `Telecalling CRM & Lead Management Software | ${SITE.name}` },
  description: SITE.description,
  alternates: { canonical: "/" },
};

export const revalidate = 300;

export default async function Home() {
  const company = await getPublicCompany();
  const offers = await getPublicOffers();
  const lowest = PRICING_SLABS[PRICING_SLABS.length - 1].rates[12];
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", name: SITE.name, applicationCategory: "BusinessApplication", operatingSystem: "Web, Android", description: SITE.description, url: SITE.url,
        offers: { "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: Math.min(...PRICING_SLABS.flatMap((s) => Object.values(s.rates))), highPrice: Math.max(...PRICING_SLABS.flatMap((s) => Object.values(s.rates))) } },
      { "@type": "FAQPage", mainEntity: SITE_FAQ.slice(0, 8).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <OfferStrip offers={offers} />

      <section className="hero">
        <div className="wrap">
          <div>
            <span className="eyebrow">Lead management and calling for sales teams</span>
            <h1>
              Telecalling CRM and lead management. <span className="grad">Call from your phone, log every action.</span>
            </h1>
            <p className="lead">
              CallLead gives telecallers one screen to call, record the outcome and follow up by SMS, WhatsApp or email.
              Add live chat to your website, and every visitor who wants to talk becomes a lead with a free agent
              already assigned. The Android app syncs call logs and lets you start a call from your laptop and finish it on your phone.
            </p>
            <div className="row">
              <Link href="/signup" className="btn p">Start 15-day free trial</Link>
              <OpenChatButton className="btn">💬 Chat with us</OpenChatButton>
            </div>
            <ul className="trust">
              <li>No paid WhatsApp or SMS gateway needed</li>
              <li>Roles for admin, supervisor, team leader, agent</li>
              <li>Each company&apos;s data kept separate</li>
            </ul>
          </div>

          <div aria-hidden="true">
            <div className="phone">
              <div className="bar">Today&apos;s calls<small>12 pending · 5 follow-ups · 2 chats</small></div>
              <div className="body">
                <div className="card"><b>Rahul Sharma</b><span>+91 98•••• 4521 · Home loan</span><div className="pill-row"><span className="pill">Interested</span></div></div>
                <div className="card"><b>Priya Nair</b><span>+91 99•••• 1180 · Callback 4:30 PM</span><div className="pill-row"><span className="pill b">Follow-up</span></div></div>
                <div className="card"><b>🗨️ Website chat · Amit</b><span>Asked about pricing · waiting for reply</span></div>
                <div className="acts"><em>📞 Call</em><em>💬 WhatsApp</em><em>✉️ Email</em></div>
              </div>
            </div>
          </div>
        </div>
        <div className="wrap ix-5">
          <div className="stats">
            <div className="stat"><b>15 days</b><span>free trial with 5 seats</span></div>
            <div className="stat"><b>from {formatINR(lowest)}</b><span>per user per month on large 12-month plans</span></div>
            <div className="stat"><b>Android app</b><span>call log sync, laptop-to-mobile actions</span></div>
            <div className="stat"><b>Live chat</b><span>FAQ bot plus live agents on your website</span></div>
          </div>
        </div>
      </section>

      <ProductVideo />

      <section className="sec">
        <div className="wrap center">
          <span className="eyebrow">Everything in one place</span>
          <h2>Explore what your team gets</h2>
          <p className="lead">Pick a topic to see what it does.</p>
          <FeatureExplorer tabs={FEATURE_TABS} />
          <p className="mt24"><Link href="/features" className="btn">See all features</Link></p>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Website live chat</span>
            <h2>Turn website visitors into leads, even at night</h2>
            <p>Paste one line of code on your website. The chat bot answers common questions from your own FAQ list. When a visitor wants a person, they leave their name and phone and a free agent takes the chat live.</p>
            <ul className="list">
              <li>Upload hundreds of questions from a CSV file</li>
              <li>Chats are shared fairly between agents who are online</li>
              <li>If an agent is slow, the chat moves to the next free agent</li>
              <li>Agents get a bell, sound and Android notification</li>
              <li>Every chat is saved on the lead with the full transcript</li>
            </ul>
            <div className="row mt20">
              <OpenChatButton className="btn p">Try the chat now</OpenChatButton>
              <Link href="/features#chat" className="btn">How chat works</Link>
            </div>
          </div>
          <div className="chat-mock" aria-hidden="true">
            <div className="hd">Website chat<small>Replies in a few seconds</small></div>
            <div className="bd">
              <div className="bub b"><small>Bot</small>Hi! Ask me about features, price or the free trial.</div>
              <div className="bub v">price for 20 users</div>
              <div className="bub b"><small>Bot</small>For 10 to 49 users the rate is lower per user. A 12-month plan is the cheapest.</div>
              <div className="chipline"><span>Is there a free trial?</span><span>How do I pay?</span></div>
              <div className="bub v">Talk to an agent</div>
              <div className="bub a"><small>Agent · Neha</small>Hi Amit, I am Neha. Happy to help. Which team size?</div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap center">
          <span className="eyebrow">How it works</span>
          <h2>Up and calling in four steps</h2>
          <div className="grid g4 steps tl">
            <div className="card"><h3>Sign up &amp; add your team</h3><p>Create your company, add agents and managers and set the dispositions you need.</p></div>
            <div className="card"><h3>Import leads &amp; assign</h3><p>Upload a CSV or connect your lead sources, then allocate leads to agents in a campaign.</p></div>
            <div className="card"><h3>Call, chat &amp; follow up</h3><p>Agents call with the app, answer website chats and set callbacks after every call.</p></div>
            <div className="card"><h3>Track everything</h3><p>Managers see calls, talk time, outcomes, chats and agent activity in reports.</p></div>
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap center">
          <span className="eyebrow">Built for your business</span>
          <h2>Teams that use a telecalling CRM</h2>
          <div className="badge-row ix-6">
            {USE_CASES.map((u) => <Link key={u.title} href="/use-cases">{u.icon} {u.title}</Link>)}
          </div>
          <p className="mt24"><Link href="/use-cases" className="btn">See use cases</Link></p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Mobile app</span>
            <h2>Call log sync and laptop-to-mobile handoff</h2>
            <p>The browser alone cannot see a phone&apos;s call history. The CallLead Android app can, with your permission, so every call lands on the right lead. Click Call, SMS, WhatsApp or Email on your laptop and get an alert on your phone to finish it.</p>
            <ul className="list">
              <li>Same CRM, same login, opens inside the app</li>
              <li>Call history captured after each call. The app never records audio</li>
              <li>Live pop-up on your laptop when a CRM customer calls your phone</li>
              <li>You choose which permissions to grant</li>
            </ul>
            <div className="row mt20"><Link href="/download" className="btn p">Get the app</Link></div>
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
        <div className="wrap center">
          <span className="eyebrow">Pricing</span>
          <h2>Pay per user. Try your own numbers.</h2>
          <p className="lead">Bigger teams and longer plans get a lower rate. Tenant Admin access is free.</p>
          <div className="mt24"><PricingCalculator offers={offers} /></div>
          <p className="mt18"><Link href="/pricing" className="btn">See full pricing</Link></p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap w820">
          <div className="center"><h2>Frequently asked questions</h2></div>
          <div className="mt24">
            {SITE_FAQ.slice(0, 8).map(([q, a]) => (<details key={q}><summary>{q}</summary><p>{a}</p></details>))}
          </div>
          <p className="center mt18"><Link href="/faq" className="btn">More questions</Link></p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="cta">
            <h2>Ready to organise your calling?</h2>
            <p>Create your account in minutes. No installation needed to start.</p>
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
