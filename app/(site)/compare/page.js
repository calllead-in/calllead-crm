import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "TeleCRM, NeoDove, Runo, Callyzer alternative",
  description:
    "Comparing TeleCRM, NeoDove, Runo or Callyzer? Use this checklist to see how CallLead handles calling, call log sync, WhatsApp, follow-ups and reports.",
  path: "/compare",
});

const CHECKS = [
  ["Do I need a paid WhatsApp or SMS gateway?", "No. Messages go from the agent's own phone. Your mobile operator's normal charges still apply."],
  ["Are call logs captured?", "Yes, by the Android app, with your permission. It does not record call audio."],
  ["Can I work from a laptop?", "Yes. Start a call or message on the laptop, finish it on the phone, and see an alert when a CRM customer calls."],
  ["Can I set my own fields and forms?", "Yes. Each campaign has its own statuses, custom fields, dispositions and templates."],
  ["Will callbacks be missed?", "Agents set a callback date and get an alert when it is due."],
  ["What can managers track?", "Calls, talk time, outcomes, agent activity, message counts and chats."],
  ["Is website chat included?", "Yes, with an FAQ bot and live agents."],
];

export default function Compare() {
  return (
    <section className="sec">
      <div className="wrap w820">
        <h1>Looking for a TeleCRM, NeoDove, Runo or Callyzer alternative?</h1>
        <p className="lead">
          Ask every telecalling CRM on your shortlist the same questions. Here are CallLead&apos;s answers.
        </p>
        {CHECKS.map(([q, a]) => (
          <div key={q}>
            <h2>{q}</h2>
            <p>{a}</p>
          </div>
        ))}
        <p>
          <Link href="/signup" className="btn p">Start 15-day free trial</Link>{" "}
          <Link href="/pricing" className="btn">See pricing</Link>
        </p>
        <p>
          <small>
            Product names belong to their owners. CallLead is not affiliated with or endorsed by them. Check each
            vendor&apos;s website for its current features and prices.
          </small>
        </p>
      </div>
    </section>
  );
}
