"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function CookieNotice() {
  const [show, setShow] = useState(false);
  const path = usePathname();
  useEffect(() => {
    try { setShow(!localStorage.getItem("cl_cookie_notice")); } catch { setShow(false); }
  }, []);
  if (!show || path?.startsWith("/embed")) return null;
  return (
    <div role="region" aria-label="Cookie notice" style={{ position: "fixed", left: 12, bottom: 12, right: 90, maxWidth: 520, zIndex: 99999, background: "#12284c", color: "#fff", borderRadius: 10, padding: 14, fontSize: 13, display: "flex", gap: 12, alignItems: "center" }}>
      <span>We use only essential cookies and browser storage for sign in, security and chat. <a href="/cookies" style={{ color: "#fff", textDecoration: "underline" }}>Cookie policy</a></span>
      <button type="button" onClick={() => { try { localStorage.setItem("cl_cookie_notice", "1"); } catch {} setShow(false); }}>OK</button>
    </div>
  );
}
