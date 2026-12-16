"use client";

import { useEffect, useRef, useState } from "react";

// Mounted once in the portal. Shows (1) the "Continue on Laptop / Send Alert to Mobile App" choice for
// WhatsApp and Email, and (2) small toasts for laptop-to-mobile results. Driven by window events from
// lib/deviceHandoff.js so no composer or dialer component needs to render any extra UI.
export default function ChannelHandoffHost() {
  const [choice, setChoice] = useState(null);
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    window.__s2cHandoffHost = true;
    const onChoose = (e) => setChoice(e.detail);
    const onToast = (e) => {
      setToast(e.detail);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setToast(null), 4500);
    };
    window.addEventListener("s2c:handoff-choose", onChoose);
    window.addEventListener("s2c:handoff-toast", onToast);
    return () => {
      window.__s2cHandoffHost = false;
      window.removeEventListener("s2c:handoff-choose", onChoose);
      window.removeEventListener("s2c:handoff-toast", onToast);
      clearTimeout(timerRef.current);
    };
  }, []);

  function pick(target) {
    const c = choice;
    setChoice(null);
    c?.resolve?.(target);
  }

  const label = choice?.channel === "email" ? "Email" : "WhatsApp";

  return (
    <>
      {choice && (
        <div className="s2c-handoff-back" role="dialog" aria-modal="true" aria-label={`Send ${label}`} onClick={() => pick(null)}>
          <div className="s2c-handoff-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="s2c-handoff-title">Send {label}</h3>
            <p className="s2c-handoff-sub">Where do you want to open it?</p>
            <button type="button" className="s2c-handoff-btn" onClick={() => pick("laptop")} autoFocus>
              <b>Continue on Laptop</b>
              <span>{label === "Email" ? "Opens Gmail compose here" : "Opens WhatsApp Web here"}</span>
            </button>
            <button type="button" className="s2c-handoff-btn s2c-handoff-btn--mobile" onClick={() => pick("mobile")}>
              <b>Send Alert to Mobile App</b>
              <span>{label === "Email" ? "Opens the Email app on your phone, pre-filled" : "Opens WhatsApp on your phone, pre-filled"}</span>
            </button>
            <button type="button" className="s2c-handoff-cancel" onClick={() => pick(null)}>Cancel</button>
          </div>
        </div>
      )}
      {toast && (
        <div className={`s2c-handoff-toast${toast.kind === "error" ? " s2c-handoff-toast--err" : ""}`} role="status">
          {toast.message}
        </div>
      )}
    </>
  );
}
