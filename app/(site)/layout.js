import Link from "next/link";
import "./site.css";
import "./site-extra.css";
import { SITE, NAV } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";
import { BRAND } from "@/lib/brand";
import SiteChatWidget from "@/app/components/SiteChatWidget";
import OpenChatButton from "./OpenChatButton";

// Pages are rebuilt at least every 5 minutes so company details saved by the Super Admin show up.
export const revalidate = 300;

export default async function SiteLayout({ children }) {
  const company = await getPublicCompany();
  const coName = company.name || BRAND.company;
  const showLogo = company.logoPlaces?.website !== false; // Super Admin: Account Setup > Company Details
  return (
    <div className="site">
      <header className="hdr">
        <div className="wrap rel">
          <Link href="/" className="logo" aria-label={`${SITE.name} home`}>
            {showLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={BRAND.logos.full} alt={BRAND.product} width={160} height={39} style={{ height: 38, width: "auto" }} />
            ) : (
              <>
                <i>CL</i> {SITE.short}
              </>
            )}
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
                {showLogo ? (
                  // White chip, because the footer is dark and the colour logo needs a light background.
                  <span style={{ background: "#fff", borderRadius: 10, padding: "6px 10px", display: "inline-flex" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={BRAND.logos.full} alt={BRAND.product} width={150} height={37} style={{ height: 34, width: "auto" }} />
                  </span>
                ) : (
                  <>
                    <i>CL</i> {SITE.name}
                  </>
                )}
              </div>
              <p>
                Lead management, mobile calling, call log sync, live website chat and laptop-to-mobile actions for
                telecalling and sales teams.
              </p>
              {company.name && <p className="co"><b>{company.name}</b></p>}
              {company.address && <p className="co">{company.address}</p>}
              {company.email && <p className="co"><a href={`mailto:${company.email}`}>{company.email}</a></p>}
              {company.phone && <p className="co"><a href={`tel:${company.phone}`}>{company.phone}</a></p>}
            </div>
            <div>
              <h4>Product</h4>
              <Link href="/features">Features</Link>
              <Link href="/features#chat">Website chat</Link>
              <Link href="/use-cases">Use cases</Link>
              <Link href="/compare">Compare tele-CRMs</Link>
              <Link href="/download">Download app</Link>
              <Link href="/pricing">Pricing</Link>
            </div>
            <div>
              <h4>Account</h4>
              <Link href="/portal">Sign in</Link>
              <Link href="/signup">Sign up</Link>
              <Link href="/faq">FAQ</Link>
              <Link href="/contact">Contact</Link>
              <OpenChatButton className="">Chat with us</OpenChatButton>
            </div>
            <div>
              <h4>Legal</h4>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms of use</Link>
              <Link href="/cookies">Cookie policy</Link>
              <Link href="/refunds">Refund policy</Link>
            </div>
          </div>
          <div className="copy">
            © {new Date().getFullYear()} {coName}. All rights reserved.
          </div>
        </div>
      </footer>
      <SiteChatWidget />
    </div>
  );
}
