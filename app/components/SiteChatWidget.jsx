import Script from "next/script";

// Our own marketing site is just another chat tenant: it loads the same script any customer pastes.
// Vercel env NEXT_PUBLIC_SITE_CHAT_KEY = that tenant's public key (new keys start with cl_; older ones start with s2c_ and still work). Redeploy after changing it.
// (NEXT_PUBLIC_CHAT_KEY and SITE_CHAT_KEY are also accepted.) Empty = nothing is loaded.
export default function SiteChatWidget() {
  const key = String(process.env.NEXT_PUBLIC_SITE_CHAT_KEY || process.env.NEXT_PUBLIC_CHAT_KEY || process.env.SITE_CHAT_KEY || "").trim();
  if (!key) return null;
  return <Script id="calllead-site-chat" src="/calllead-chat.js" data-key={key} strategy="afterInteractive" />;
}
