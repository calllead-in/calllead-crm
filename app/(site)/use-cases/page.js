import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { USE_CASES } from "@/lib/siteContent";
import OpenChatButton from "../OpenChatButton";

export const metadata = pageMetadata({
  title: "CRM for telecalling teams by industry",
  description: "See how loan, insurance, real estate, education, collections and sales teams use CallLead as a CRM for telecalling. Find your use case and start free.",
  path: "/use-cases",
});

export default function UseCases() {
  return (
    <>
      <section className="page-h">
        <div className="wrap">
          <span className="eyebrow">Use cases</span>
          <h1>One CRM for telecalling teams in many industries</h1>
          <p className="lead">Every campaign has its own fields, dispositions and templates, so the same CRM fits very different sales processes.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="grid g2 flush">
            {USE_CASES.map((u) => (
              <article className="card" key={u.title}>
                <div className="ico">{u.icon}</div>
                <h3>{u.title}</h3>
                <p>{u.text}</p>
                <p className="mini"><b>Example custom fields:</b> {u.fields}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="sec soft">
        <div className="wrap">
          <div className="cta">
            <h2>Not sure this CRM for telecalling teams fits?</h2>
            <p>Tell us how your team works and we will show you how to set it up.</p>
            <div className="row">
              <OpenChatButton className="btn p inv">Chat with us</OpenChatButton>
              <Link href="/signup" className="btn ghost-inv">Start free trial</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
