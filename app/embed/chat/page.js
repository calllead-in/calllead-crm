import Script from "next/script";

export const metadata = { title: "Chat", robots: { index: false, follow: false } };

// Full-page chat for an <iframe>: /embed/chat?key=YOUR_PUBLIC_KEY
export default function EmbedChat({ searchParams }) {
  const key = String(searchParams?.key || "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 80);
  if (!key) return <p style={{ padding: 16, fontFamily: "sans-serif" }}>Chat is not available.</p>;
  return <Script src="/calllead-chat.js" data-key={key} data-embedded="1" strategy="afterInteractive" />;
}
