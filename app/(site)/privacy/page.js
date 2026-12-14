import { SITE } from "@/lib/siteConfig";

export const metadata = {
  title: "Privacy policy",
  description: "How S2C Telecalling CRM and its Android app collect, use and protect call logs, call recordings and lead data.",
  alternates: { canonical: "/privacy" },
};

// NOTE: starter policy for review by your lawyer before going live / Play Store submission.
export default function Privacy() {
  return (
    <>
      <section className="page-h"><div className="wrap"><h1>Privacy policy</h1><p>Last updated: December 2026</p></div></section>
      <section className="sec">
        <div className="wrap prose">
          <p>This policy explains what {SITE.name} (&ldquo;we&rdquo;) and its Android app collect and why. Your company (the account owner) controls the data of its team and leads; we process it on its behalf.</p>

          <h2>Data we collect</h2>
          <ul>
            <li><b>Account data:</b> name, email, company, role and login details.</li>
            <li><b>Lead and CRM data:</b> leads, notes, dispositions, follow-ups and messages sent that your team enters or imports.</li>
            <li><b>Call log (Android app, with permission):</b> phone number, call time, duration and call type for calls made through the app.</li>
            <li><b>Call recordings (Android app, with permission):</b> audio files saved by the phone&apos;s dialer for those calls.</li>
          </ul>

          <h2>How we use it</h2>
          <ul>
            <li>To show call history and recordings against the right lead in your CRM.</li>
            <li>To produce reports and agent activity for your company.</li>
            <li>We do not sell this data and do not use it for advertising.</li>
          </ul>

          <h2>Permissions and control</h2>
          <p>The app asks for call, call log and audio/file permissions only to provide the features above. You can withdraw any permission in your phone&apos;s Settings at any time; the related feature will stop. Only the calls made through the app are synced. Personal calls are not uploaded.</p>

          <h2>Call recording consent</h2>
          <p>Laws on recording calls differ by country and state. The account owner is responsible for informing callers and obtaining any consent required by law.</p>

          <h2>Storage and security</h2>
          <p>Data is transmitted over HTTPS and stored with access limited by company and role. Each company&apos;s data is kept separate.</p>

          <h2>Retention and deletion</h2>
          <p>Data is kept while your account is active. To request deletion of your data or recordings, contact us at <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>

          <h2>Contact</h2>
          <p><a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
        </div>
      </section>
    </>
  );
}
