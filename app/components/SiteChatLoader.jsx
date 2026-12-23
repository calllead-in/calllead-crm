"use client";
// Loads the chat on website pages only and removes it when the visitor leaves them (sign in, sign up).
import { useEffect } from "react";

export default function SiteChatLoader({ chatKey }) {
  useEffect(() => {
    const s = document.createElement("script");
    s.src = "/calllead-chat.js";
    s.async = true;
    s.dataset.key = chatKey;
    s.dataset.skin = "site"; // CallLead's own colours; customers keep the colour they chose
    document.body.appendChild(s);
    return () => {
      s.remove();
      document.querySelectorAll("[data-calllead-chat]").forEach((el) => el.remove());
      delete window.__callleadChatLoaded;
      delete window.CallLeadChat;
    };
  }, [chatKey]);
  return null;
}
