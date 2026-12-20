import Script from "next/script";

// Our own marketing site is just another chat tenant: it loads the same script tag any customer pastes.
// Set NEXT_PUBLIC_CHAT_KEY (the tenant's public key, starts with s2c_) in Vercel to switch it on.
// Leave it empty and nothing is loaded. The widget script itself shows nothing if chat is off for that tenant.
export default function SiteChatWidget() {
  const key = String(process.env.NEXT_PUBLIC_CHAT_KEY || "").trim();
  if (!key) return null;
  return <Script id="s2c-site-chat" src="/s2c-chat.js" data-key={key} strategy="afterInteractive" />;
}
