import { SITE } from "@/lib/siteConfig";

export const metadata = {
  title: "Contact us",
  description: "Talk to the S2C Telecalling CRM team about demos, pricing, onboarding and the Android app.",
  alternates: { canonical: "/contact" },
};

export default function Contact() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Contact</span>
          <h1>Talk to us</h1>
          <p className="lead">Ask for a demo, pricing, or early access to the Android app.</p>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          <div className="grid g3" style={{ marginTop: 0 }}>
            <article className="card"><div className="ico">✉️</div><h3>Email</h3><p><a href={`mailto:${SITE.email}`} style={{ color: "#4f46e5", fontWeight: 700 }}>{SITE.email}</a></p></article>
            {SITE.phone && <article className="card"><div className="ico">📞</div><h3>Phone</h3><p><a href={`tel:${SITE.phone}`} style={{ color: "#4f46e5", fontWeight: 700 }}>{SITE.phone}</a></p></article>}
            {SITE.whatsapp && <article className="card"><div className="ico">💬</div><h3>WhatsApp</h3><p><a href={`https://wa.me/${SITE.whatsapp}`} rel="noopener" style={{ color: "#4f46e5", fontWeight: 700 }}>Chat with us</a></p></article>}
          </div>
        </div>
      </section>
    </>
  );
}
