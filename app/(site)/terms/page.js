import { pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";

export const metadata = pageMetadata({
  title: "Terms of use for CRM and mobile app",
  description: "Read the terms of use for the CallLead CRM and Android app, covering your account, acceptable use, the service we provide and how to contact our team.",
  path: "/terms",
});

// NOTE: starter terms; have a lawyer review before going live.
export default async function Terms() {
  const co = await getPublicCompany();
  const email = co.email;
  return (
    <>
      <section className="page-h"><div className="wrap"><h1>Terms of use</h1><p>Last updated: December 2026</p></div></section>
      <section className="sec">
        <div className="wrap prose">
          <p>By using {SITE.name} you agree to these terms.</p>
          <h2>Your account</h2>
          <p>Keep your login secure. You are responsible for activity under your account and for the users you add.</p>
          <h2>Acceptable use</h2>
          <ul>
            <li>Use the service only for lawful calling and messaging.</li>
            <li>Follow telemarketing, do-not-disturb and call laws that apply to you, including obtaining any required consent.</li>
            <li>Do not upload data you have no right to use.</li>
          </ul>
          <h2>Service</h2>
          <p>We work to keep the service available but do not guarantee it will be uninterrupted.</p>
          <h2>Contact</h2>
          {email ? <p><a href={`mailto:${email}`}>{email}</a></p> : <p>Use the Contact page on this website.</p>}
        </div>
      </section>
    </>
  );
}
