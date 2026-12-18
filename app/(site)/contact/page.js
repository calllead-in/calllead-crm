import { SITE } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";

export const metadata = {
  title: "Contact us",
  description: "Talk to the S2C Telecalling CRM team about demos, pricing, onboarding and the Android app.",
  alternates: { canonical: "/contact" },
};

export default async function Contact() {
  const co = await getPublicCompany();
  const email = co.email || SITE.email;
  const phone = co.phone || SITE.phone;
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
          <div className="grid g3 flush">
            <article className="card"><div className="ico">✉️</div><h3>Email</h3><p><a href={`mailto:${email}`} className="lk">{email}</a></p></article>
            {phone && <article className="card"><div className="ico">📞</div><h3>Phone</h3><p><a href={`tel:${phone}`} className="lk">{phone}</a></p></article>}
            {co.address && <article className="card"><div className="ico">📍</div><h3>{co.name || "Address"}</h3><p>{co.address}</p></article>}
            {SITE.whatsapp && <article className="card"><div className="ico">💬</div><h3>WhatsApp</h3><p><a href={`https://wa.me/${SITE.whatsapp}`} rel="noopener" className="lk">Chat with us</a></p></article>}
          </div>
        </div>
      </section>
    </>
  );
}
