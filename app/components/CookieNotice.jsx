"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const ACCEPTED_KEY = "cl_policy_accepted";

export default function CookieNotice() {
  const [show, setShow] = useState(false);
  const path = usePathname();
  useEffect(() => {
    try { setShow(!localStorage.getItem(ACCEPTED_KEY)); } catch { setShow(false); }
  }, []);
  if (!show || path?.startsWith("/embed")) return null;

  // Remembered only once the database has it, so a failed save asks again on the next visit.
  async function accept() {
    setShow(false);
    try {
      let visitorId = localStorage.getItem("cl_visitor_id");
      if (!visitorId) {
        visitorId = crypto.randomUUID();
        localStorage.setItem("cl_visitor_id", visitorId);
      }
      // Loaded on demand, to keep the public pages light.
      const { supabase } = await import("@/lib/supabaseClient");
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      const res = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ visitor_id: visitorId, page: path }),
      });
      if (res.ok) localStorage.setItem(ACCEPTED_KEY, "1");
    } catch {
      // storage or network not available: ask again next time
    }
  }
  return (
    <div role="region" aria-label="Cookie notice" className="ix-26">
      <span>We use only essential cookies and browser storage for sign in, security and chat. By selecting Accept you agree to our <a href="/privacy" className="ix-27">Privacy policy</a> and <a href="/cookies" className="ix-27">Cookie policy</a>.</span>
      <button type="button" onClick={accept}>Accept</button>
    </div>
  );
}
