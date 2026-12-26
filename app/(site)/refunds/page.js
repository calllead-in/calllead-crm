import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Refund and cancellation policy", description: "Read the CallLead refund and cancellation policy for user licences, including how to cancel, when a refund may apply and how to contact our team.", path: "/refunds" });

export default function Refunds() {
  return (
    <>
      <section className="page-h"><div className="wrap"><h1>Refund and cancellation policy</h1><p>Last updated: December 2026</p></div></section>
      <section className="sec"><div className="wrap prose">
        <p>You can try CallLead with a free trial before paying.</p>
        <h2>Cancellation</h2>
        <p>Licences do not renew automatically unless you pay again. To stop using the service, write to <a href="mailto:support@calllead.in">support@calllead.in</a>.</p>
        <h2>Refunds</h2>
        <p>Write to <a href="mailto:billing@calllead.in">billing@calllead.in</a> with your receipt number. Each request is reviewed, for example for duplicate or wrong payments. This policy does not limit any right you have under law.</p>
      </div></section>
    </>
  );
}
