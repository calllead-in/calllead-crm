import Link from "next/link";
import Script from "next/script";
import "./site.css";
import { SITE, NAV } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";

export default async function SiteLayout({ children }) {
  const company = await getPublicCompany();
  return (
    <div className="site">
      <header className="hdr">
        <div className="wrap rel">
          <Link href="/" className="logo" aria-label={`${SITE.name} home`}>
            <i>S2C</i> {SITE.short}
          </Link>
          <input type="checkbox" id="mnav" aria-hidden="true" />
          <label htmlFor="mnav" className="burger" aria-label="Open menu">
            ☰
          </label>
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="l">
                {n.label}
              </Link>
            ))}
            <Link href="/portal" className="btn sm">
              Sign in
            </Link>
            <Link href="/signup" className="btn sm p">
              Sign up free
            </Link>
          </nav>
        </div>
      </header>

      <main>{children}</main>

      <footer className="ftr">
        <div className="wrap">
          <div className="cols">
            <div>
              <div className="logo lt">
                <i>S2C</i> {SITE.name}
              </div>
              <p>
                Lead management, mobile calling, call log sync and laptop-to-mobile actions for telecalling and sales
                teams.
              </p>
            </div>
            <div>
              <h4>Product</h4>
              <Link href="/features">Features</Link>
              <Link href="/download">Download app</Link>
              <Link href="/pricing">Pricing</Link>
            </div>
            <div>
              <h4>Account</h4>
              <Link href="/portal">Sign in</Link>
              <Link href="/signup">Sign up</Link>
              <Link href="/contact">Contact</Link>
            </div>
            <div>
              <h4>Legal</h4>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms of use</Link>
            </div>
          </div>
          <div className="copy">
            © {new Date().getFullYear()} {company.name || SITE.company}. All rights reserved.
          </div>
        </div>
      </footer>
      {SITE.chatKey ? <Script src="/s2c-chat.js" data-key={SITE.chatKey} strategy="lazyOnload" /> : null}
    </div>
  );
}
