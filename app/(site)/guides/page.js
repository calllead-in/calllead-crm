import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { GUIDES } from "@/lib/guides";

export const metadata = pageMetadata({
  title: "Telecalling CRM guides and how-tos",
  description: "Short telecalling CRM guides on call log sync, follow-ups, lead distribution, WhatsApp and SMS, and choosing software in India. Read the answers.",
  path: "/guides",
});

export default function Guides() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Guides</span>
          <h1>Telecalling CRM guides</h1>
          <p className="lead">Direct answers for sales and calling teams.</p>
        </div>
      </section>
      <section className="sec">
        <div className="wrap w820">
          {GUIDES.map((g) => (
            <article key={g.slug}>
              <h2 className="h2-md"><Link href={`/guides/${g.slug}`} className="lk">{g.title}</Link></h2>
              <p>{g.answer}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
