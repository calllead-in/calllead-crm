"use client";

// Opens the website chat if it is loaded; otherwise it simply goes to the Contact page.
export default function OpenChatButton({ className = "btn", children = "Chat with us" }) {
  return (
    <a
      href="/contact"
      className={className}
      onClick={(e) => {
        if (typeof window !== "undefined" && window.CallLeadChat && typeof window.CallLeadChat.open === "function") {
          e.preventDefault();
          window.CallLeadChat.open();
        }
      }}
    >
      {children}
    </a>
  );
}
