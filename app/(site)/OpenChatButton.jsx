"use client";

// Opens the website chat if it is loaded; otherwise it simply goes to the Contact page.
export default function OpenChatButton({ className = "btn", children = "Chat with us" }) {
  return (
    <a
      href="/contact"
      className={className}
      onClick={(e) => {
        if (typeof window !== "undefined" && window.S2CChat && typeof window.S2CChat.open === "function") {
          e.preventDefault();
          window.S2CChat.open();
        }
      }}
    >
      {children}
    </a>
  );
}
