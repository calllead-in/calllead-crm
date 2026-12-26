import { SOCIAL_LINKS } from "@/lib/socialLinks";
import Link from "next/link";
import "./site.css";
import "./site-extra.css";
import { SITE, NAV } from "@/lib/siteConfig";
import { getPublicCompany } from "@/lib/companyPublic.server";
import { BRAND } from "@/lib/brand";
import SiteChatWidget from "@/app/components/SiteChatWidget";
import OpenChatButton from "./OpenChatButton";
import Breadcrumbs from "./Breadcrumbs";

// Pages are rebuilt at least every 5 minutes so company details saved by the Super Admin show up.
export const revalidate = 300;

export default async function SiteLayout({ children }) {
  const company = await getPublicCompany();
  const coName = company.name || BRAND.company;
  const showLogo = company.logoPlaces?.website !== false; // Super Admin: Account Setup > Company Details
  // Adds the saved company contact details to the Organization declared in app/layout.js.
  const contact = (company.email || company.phone) && {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE.url}/#organization`,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      ...(company.email ? { email: company.email } : {}),
      ...(company.phone ? { telephone: company.phone } : {}),
      areaServed: "IN",
    },
  };
  return (
    <div className="site">
      <Breadcrumbs />
      {contact && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(contact).replace(/</g, "\\u003c") }} />}
      <header className="hdr">
        <div className="wrap rel">
          <Link href="/" className="logo" aria-label={`${SITE.name} home`}>
            {showLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={BRAND.logos.web} alt={BRAND.product} width={160} height={39} className="ix-2" />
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
          {SOCIAL_LINKS.length > 0 && (
            <nav aria-label="Social media" style={{ display: "flex", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
              <span>Follow us:</span>
              {SOCIAL_LINKS.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a>
              ))}
            </nav>
          )}
          <div className="cols">
            <div>
              <div className="logo lt">
                {showLogo ? (
                  // White chip, because the footer is dark and the colour logo needs a light background.
                  <span className="ix-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={BRAND.logos.web} loading="lazy" decoding="async" alt={BRAND.product} width={150} height={37} className="ix-4" />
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
              <Link href="/guides">Guides</Link>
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
