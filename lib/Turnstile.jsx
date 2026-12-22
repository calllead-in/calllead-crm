"use client";
import { useEffect, useRef } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** Change `key` after each attempt: a token works only once. */
export default function Turnstile({ onToken }) {
  const box = useRef(null);
  useEffect(() => {
    if (!SITE_KEY) return;
    let id, timer;
    onToken("");
    if (!document.getElementById("cf-turnstile")) {
      const s = document.createElement("script");
      s.id = "cf-turnstile";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      document.head.appendChild(s);
    }
    const draw = () => {
      if (!window.turnstile || !box.current) { timer = setTimeout(draw, 200); return; }
      id = window.turnstile.render(box.current, { sitekey: SITE_KEY, callback: onToken, "expired-callback": () => onToken("") });
    };
    draw();
    return () => { clearTimeout(timer); if (id !== undefined) window.turnstile.remove(id); };
  }, [onToken]);
  return SITE_KEY ? <div ref={box} style={{ margin: "8px 0" }} /> : null;
}
