import { SOCIAL_LINKS } from "@/lib/socialLinks";
import { pageMetadata } from "@/lib/seo";
import { getPublicCompany } from "@/lib/companyPublic.server";
import OpenChatButton from "../OpenChatButton";
import ContactForm from "../ContactForm";

export const metadata = pageMetadata({
  title: "Book a telecalling CRM demo and talk to us",
  description: "Book a telecalling CRM demo with the CallLead team. Ask about pricing, onboarding, website chat or the Android app. Send a message and we will reply.",
  path: "/contact",
});

export const revalidate = 300;

// Contact details come from the company details saved by the Super Admin. Nothing is hard-coded here.
export default async function Contact() {
  const co = await getPublicCompany();
  const hasAny = co.email || co.phone || co.address;
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Contact</span>
          <h1>Book a telecalling CRM demo</h1>
          <p className="lead">Ask for a demo, pricing, or help with the Android app. Send us a message below, or use the chat button for a faster reply.</p>
          <div className="row mt18">
            <OpenChatButton className="btn p">Chat with an agent</OpenChatButton>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Send us a message</h2>
          <ContactForm />
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          {hasAny ? (
            <div className="grid g3 flush">
              {co.email && <article className="card"><div className="ico">✉️</div><h3>Email</h3><p><a href={`mailto:${co.email}`} className="lk">{co.email}</a></p></article>}
              {co.phone && <article className="card"><div className="ico">📞</div><h3>Phone</h3><p><a href={`tel:${co.phone}`} className="lk">{co.phone}</a></p></article>}
              {co.address && <article className="card"><div className="ico">📍</div><h3>{co.name || "Address"}</h3><p>{co.address}</p></article>}
            </div>
          ) : (
            <p className="cards-empty">Contact details will appear here soon. Please use the chat button to reach us.</p>
          )}
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Follow us</h2>
          <div className="row mt18">
            {SOCIAL_LINKS.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="btn">{l.name}</a>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
