import { pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";

export const metadata = pageMetadata({
  title: "Privacy policy and data protection",
  description: "Read how CallLead and its Android app collect, use, store and protect call logs and lead data, and the rights you have under India's DPDP Act, 2023.",
  path: "/privacy",
});

// NOTE: starter policy for review by your lawyer before going live / Play Store submission.
export default async function Privacy() {
  const co = await getPublicCompany();
  const email = co.email;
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
            <li><b>Call log (Android app, with permission):</b> phone number, call time, duration and call type for calls with numbers that exist in your CRM.</li>
          </ul>

          <h2>How we use it</h2>
          <ul>
            <li>To show call history against the right lead in your CRM.</li>
            <li>To produce reports and agent activity for your company.</li>
            <li>We do not sell this data and do not use it for advertising.</li>
          </ul>

          <h2>Permissions and control</h2>
          <p>The app asks for call, call log and notification permissions only to provide the features above. You can withdraw any permission in your phone&apos;s Settings at any time; the related feature will stop. Only calls with numbers that exist in your CRM are synced. Personal calls and numbers that are not CRM leads are ignored and not stored.</p>

          <h2>Storage and security</h2>
          <p>Data is transmitted over HTTPS and stored with access limited by company and role. Each company&apos;s data is kept separate.</p>

          <h2>Retention and deletion</h2>
          <p>Data is kept while your account is active. To request deletion of your data, contact us {email ? <>at <a href={`mailto:${email}`}>{email}</a></> : "through the Contact page"}.</p>

          <h2>Consent and your rights (Digital Personal Data Protection Act, 2023)</h2>
          <ul>
            <li>We process your account data with your consent, to provide the service, secure your account and bill you.</li>
            <li>Data we also collect: mobile number, billing and KYC details (PAN, GSTIN, address, documents), and sign-in records.</li>
            <li>You may ask to see, correct or erase your data, nominate another person, or withdraw consent. Withdrawal may stop the service.</li>
            <li>When you accept this policy on our website we record the time, policy version, page, IP address, browser type, a random browser ID and, if you are signed in, your account.</li>
            <li>Billing records are kept as long as the law requires.</li>
            <li>We use service providers for hosting, database, email and bot protection.</li>
          </ul>
          <h2>Calls and emails from us</h2>
          <p>If you send the Contact us form, you agree that we may call and email you about your enquiry and our service. We send offers by call and email only if you also tick the optional box. We record your email, phone number, the time, policy version, page, IP address and browser type as proof. To withdraw either consent, {email ? <>write to <a href={`mailto:${email}`}>{email}</a></> : "use the Contact page"}.</p>

          <h2>Grievances</h2>
          <p>Write to our Grievance Officer at <a href="mailto:support@calllead.in">support@calllead.in</a>. If it is not resolved, you may complain to the Data Protection Board of India.</p>

          <h2>Contact</h2>
          {email ? <p><a href={`mailto:${email}`}>{email}</a></p> : <p>Use the Contact page on this website.</p>}
        </div>
      </section>
    </>
  );
}
