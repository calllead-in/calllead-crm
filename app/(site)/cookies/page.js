import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Cookie policy and browser storage", description: "Read which cookies and browser storage CallLead uses on its website and CRM, why each one is needed, and how you can control them in your browser.", path: "/cookies" });

export default function Cookies() {
  return (
    <>
      <section className="page-h"><div className="wrap"><h1>Cookie policy</h1><p>Last updated: December 2026</p></div></section>
      <section className="sec"><div className="wrap prose">
        <p>We use only what the service needs to work. We do not use advertising or analytics cookies.</p>
        <h2>What is stored</h2>
        <ul>
          <li><b>Sign in:</b> your session, so you stay signed in and idle sessions are closed.</li>
          <li><b>Security:</b> Cloudflare Turnstile checks that you are not a bot.</li>
          <li><b>Website chat:</b> your current chat, kept in your browser for up to 24 hours.</li>
          <li><b>Preferences:</b> choices such as alert sound and dismissing the cookie notice.</li>
        </ul>
        <p>You can clear these in your browser settings. You will then need to sign in again.</p>
      </div></section>
    </>
  );
}
