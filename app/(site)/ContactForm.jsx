"use client";
import { useState } from "react";
import "./contact-form.css";

export default function ContactForm() {
  const [state, setState] = useState({ busy: false, ok: false, error: "" });

  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget;
    const body = Object.fromEntries(new FormData(f).entries());
    setState({ busy: true, ok: false, error: "" });
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { f.reset(); setState({ busy: false, ok: true, error: "" }); }
      else setState({ busy: false, ok: false, error: j.error || "Something went wrong. Please try again." });
    } catch {
      setState({ busy: false, ok: false, error: "No internet connection. Please try again." });
    }
  }

  return (
    <form className="cform" onSubmit={submit} noValidate>
      <div className="two">
        <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>
        <label>Company (optional)<input name="company" autoComplete="organization" maxLength={120} /></label>
      </div>
      <div className="two">
        <label>Phone<input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} /></label>
        <label>Email<input name="email" type="email" autoComplete="email" maxLength={120} /></label>
      </div>
      <label>How can we help?<textarea name="message" required minLength={10} maxLength={2000} placeholder="For example: I want a demo for a team of 10 telecallers." /></label>
      <div className="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="check"><input type="checkbox" name="consent_service" required /><span>I agree that CallLead may call and email me about my enquiry and its service. <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a></span></label>
      <label className="check"><input type="checkbox" name="consent_offers" /><span>I also agree to receive offers by call and email. (Optional)</span></label>
      <button className="btn p" type="submit" disabled={state.busy}>{state.busy ? "Sending..." : "Send message"}</button>
      <p className="note">Please give a phone number or an email so we can reply.</p>
      {state.ok && <p className="note ok" role="status">Thank you. We have received your message and will get back to you.</p>}
      {state.error && <p className="note err" role="alert">{state.error}</p>}
    </form>
  );
}
