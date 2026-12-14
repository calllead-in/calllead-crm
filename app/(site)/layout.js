import Link from "next/link";
import "./site.css";
import { SITE, NAV } from "@/lib/siteConfig";

export default function SiteLayout({ children }) {
  return (
    <div className="site">
      <header className="hdr">
        <div className="wrap" style={{ position: "relative" }}>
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
              <div className="logo" style={{ color: "#fff", marginBottom: 10 }}>
                <i>S2C</i> {SITE.name}
              </div>
              <p>
                Lead management, mobile calling and call-recording sync for telecalling and sales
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
            © {new Date().getFullYear()} {SITE.company}. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
