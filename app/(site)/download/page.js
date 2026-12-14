import Link from "next/link";
import { SITE, APP } from "@/lib/siteConfig";

export const metadata = {
  title: "Download the Android app - call log & recording sync",
  description:
    "Download the S2C Telecalling CRM Android app to sync call logs and call recordings to your CRM. iPhone users can install the web app to the home screen.",
  alternates: { canonical: "/download" },
};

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
  ["Audio / files access", "Find the recording your dialer saved so it can be uploaded."],
];

export default function Download() {
  const a = APP.android;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Download</span>
          <h1>Get the S2C CRM app</h1>
          <p className="lead">Sign in with your CRM account and keep calling as usual. The app adds call log and recording sync.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="grid g2" style={{ marginTop: 0 }}>
            <article className="card">
              <div className="ico">🤖</div>
              <h2 style={{ fontSize: "1.4rem" }}>Android</h2>
              <p>Version {a.version} · {a.minOs}. Includes call log and recording sync.</p>
              <div className="row">
                {a.playStoreUrl && <a className="btn dk" href={a.playStoreUrl} rel="noopener">Get it on Google Play</a>}
                {a.ready ? (
                  <a className="btn p" href={a.apk} download>Download APK</a>
                ) : (
                  <span className="btn off">APK coming soon</span>
                )}
                <Link className="btn" href="/portal">Continue in browser</Link>
              </div>
              <p style={{ marginTop: 12, fontSize: ".88rem" }}>Prefer not to install? You can keep using the CRM in your browser - calling, dispositions and SMS/WhatsApp/email all work. Only call log and recording sync need the app.</p>
              {!a.ready && <p style={{ marginTop: 12, fontSize: ".88rem" }}>Want early access? <Link href="/contact" style={{ color: "#4f46e5", fontWeight: 700 }}>Contact us</Link>.</p>}
            </article>

            <article className="card">
              <div className="ico">🍎</div>
              <h2 style={{ fontSize: "1.4rem" }}>iPhone &amp; iPad - browser version</h2>
              <p>There is no iPhone app to download. Open the CRM in Safari and add it to your home screen for an app-like experience. Calling, dispositions and messaging work; Apple does not allow call log or call recording access, so those two features are Android-only.</p>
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
            <ol className="list" style={{ counterReset: "n" }}>
              <li>Tap <b>Download APK</b> on your phone.</li>
              <li>Open the file. If asked, allow <b>Install unknown apps</b> for your browser.</li>
              <li>Open S2C CRM and sign in with your CRM email and password.</li>
              <li>Grant the permissions when asked. You can change them later in Settings.</li>
              <li>Make sure call recording is on in your phone dialer settings.</li>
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
        <div className="wrap" style={{ maxWidth: 860 }}>
          <h2>Permissions the Android app asks for</h2>
          <p>We ask only for what the features need. You stay in control and can withdraw any permission at any time.</p>
          <div className="tscroll"><table className="table">
            <thead><tr><th>Permission</th><th>Why we need it</th></tr></thead>
            <tbody>{PERMS.map(([p, w]) => <tr key={p}><td><b>{p}</b></td><td>{w}</td></tr>)}</tbody>
          </table></div>
          <div className="note" style={{ marginTop: 18 }}>
            <p><b>Recording note:</b> the app uploads recordings your phone&apos;s dialer creates. Turn on call recording in <i>Phone → Settings → Call recording</i>. Phones without a built-in recorder cannot produce recordings, and some countries or carriers restrict recording. Make sure you follow local call-recording and consent rules.</p>
          </div>
          <p style={{ marginTop: 18 }}>See our <Link href="/privacy" style={{ color: "#4f46e5", fontWeight: 700 }}>privacy policy</Link> for how call data is handled.</p>
        </div>
      </section>
    </>
  );
}
