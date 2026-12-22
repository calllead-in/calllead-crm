import { pageMetadata } from "@/lib/seo";
import { SITE_FAQ } from "@/lib/siteContent";
import OpenChatButton from "../OpenChatButton";

export const metadata = pageMetadata({
  title: "FAQ - trial, pricing, Android app, website chat",
  description: "Answers about the CallLead free trial, per-user pricing, payments, Android app, call logs, website chat and security.",
  path: "/faq",
});

export default function Faq() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: SITE_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">FAQ</span>
          <h1>Frequently asked questions</h1>
          <p className="lead">Can&apos;t find your answer? Use the chat button and talk to our team.</p>
          <div className="row mt18"><OpenChatButton className="btn p">💬 Ask in chat</OpenChatButton></div>
        </div>
      </section>
      <section className="sec">
        <div className="wrap w820">
          {SITE_FAQ.map(([q, a]) => (<details key={q}><summary>{q}</summary><p>{a}</p></details>))}
        </div>
      </section>
    </>
  );
}
