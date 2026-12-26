import { pageMetadata } from "@/lib/seo";
import Breadcrumbs from "@/app/(site)/Breadcrumbs";

export const metadata = pageMetadata({
  title: "Telecalling CRM free trial for 15 days",
  description: "Start your telecalling CRM free trial: 15 days and 5 seats to manage leads, calls and follow-ups. No payment needed to start. Create your account now.",
  path: "/signup",
});

export default function Layout({ children }) {
  return (
    <>
      <Breadcrumbs />
      {children}
    </>
  );
}
