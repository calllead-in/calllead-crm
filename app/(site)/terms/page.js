import { SITE } from "@/lib/siteConfig";

export const metadata = {
  title: "Terms of use",
  description: "Terms of use for S2C Telecalling CRM and its mobile app.",
  alternates: { canonical: "/terms" },
};

// NOTE: starter terms; have a lawyer review before going live.
export default function Terms() {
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
            <li>Follow telemarketing, do-not-disturb and call-recording laws that apply to you, including obtaining any required consent.</li>
            <li>Do not upload data you have no right to use.</li>
          </ul>
          <h2>Service</h2>
          <p>We work to keep the service available but do not guarantee it will be uninterrupted. Call recording depends on your phone&apos;s dialer and may not be available on every device.</p>
          <h2>Contact</h2>
          <p><a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
        </div>
      </section>
    </>
  );
}
