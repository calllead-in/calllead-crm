import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { SITE, APP } from "@/lib/siteConfig";

export const metadata = pageMetadata({
  title: "Download the Android app - call log sync & laptop-to-mobile actions",
  description:
    "Download the CallLead Android app to sync call logs to your CRM and finish calls, SMS, WhatsApp and email you start on your laptop. iPhone users can install the web app to the home screen.",
  path: "/download",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "MobileApplication",
  name: `${SITE.name} for Android`,
  operatingSystem: "ANDROID",
  applicationCategory: "BusinessApplication",
  softwareVersion: APP.android.version,
  url: `${SITE.url}/download`,
};

const PERMS = [
  ["Phone (call)", "Place the call when the agent taps Call."],
  ["Call log", "Read call number, time, duration and type after each call."],
  ["Notifications", "Show the alert when you send a call, SMS, WhatsApp or email from your laptop."],
];

export default function Download() {
  const a = APP.android;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Download</span>
          <h1>Get the CallLead app</h1>
          <p className="lead">Sign in with your CRM account and keep calling as usual. The app adds call log sync and laptop-to-mobile actions.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="grid g2 flush">
            <article className="card">
              <div className="ico">🤖</div>
              <h2 className="h2-md">Android</h2>
              <p>Version {a.version} · {a.minOs}. Includes call log sync and laptop-to-mobile actions.</p>
              <div className="row">
                {a.playStoreUrl && <a className="btn dk" href={a.playStoreUrl} rel="noopener">Get it on Google Play</a>}
                {a.ready ? (
                  <a className="btn p" href={a.apk} download>Download APK</a>
                ) : (
                  <span className="btn off" role="link" aria-disabled="true">APK coming soon</span>
                )}
                <Link className="btn" href="/portal">Continue in browser</Link>
              </div>
              <p className="mt12 small">Prefer not to install? You can keep using the CRM in your browser - calling, dispositions and SMS/WhatsApp/email all work. Only call log sync and laptop-to-mobile actions need the app.</p>
              {!a.ready && <p className="mt12 small">Want early access? <Link href="/contact" className="lk">Contact us</Link>.</p>}
            </article>

            <article className="card">
              <div className="ico">🍎</div>
              <h2 className="h2-md">iPhone &amp; iPad - browser version</h2>
              <p>There is no iPhone app to download. Open the CRM in Safari and add it to your home screen for an app-like experience. Calling, dispositions and messaging work; Apple does not allow call log access, so call log sync is Android-only.</p>
              <div className="row">
                {APP.ios.appStoreUrl && <a className="btn dk" href={APP.ios.appStoreUrl} rel="noopener">App Store</a>}
                <Link className="btn" href="/portal">Open web CRM</Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap split">
          <div>
            <h2>Install on Android</h2>
            <ol className="list steps-l">
              <li>Tap <b>Download APK</b> on your phone.</li>
              <li>Open the file. If asked, allow <b>Install unknown apps</b> for your browser.</li>
              <li>Open CallLead and sign in with your CRM email and password.</li>
              <li>Grant the permissions when asked. You can change them later in Settings.</li>
              <li>Sign in on your laptop with the same account. Both can stay signed in together.</li>
            </ol>
          </div>
          <div>
            <h2>Install on iPhone</h2>
            <ol className="list">
              <li>Open this site in <b>Safari</b> and sign in.</li>
              <li>Tap the <b>Share</b> button.</li>
              <li>Choose <b>Add to Home Screen</b>.</li>
            </ol>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap w860">
          <h2>Permissions the Android app asks for</h2>
          <p>We ask only for what the features need. You stay in control and can withdraw any permission at any time.</p>
          <div className="tscroll"><table className="table">
            <thead><tr><th>Permission</th><th>Why we need it</th></tr></thead>
            <tbody>{PERMS.map(([p, w]) => <tr key={p}><td><b>{p}</b></td><td>{w}</td></tr>)}</tbody>
          </table></div>
          <div className="note mt18">
            <p><b>Privacy note:</b> only calls with numbers that exist in your CRM, and that you are allowed to see, are synced. Other numbers are ignored and never stored.</p>
          </div>
          <p className="mt18">See our <Link href="/privacy" className="lk">privacy policy</Link> for how call data is handled.</p>
        </div>
      </section>
    </>
  );
}
