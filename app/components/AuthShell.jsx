"use client";
import { useState } from "react";
import { BRAND } from "@/lib/brand";

export default function AuthShell({ title, intro, children }) {
  return (
    <main className="au-page">
      <div className="au-card au-card--narrow">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logos.full} alt={BRAND.product} width={160} height={39} className="au-logo" />
        <h1 className="au-title">{title}</h1>
        {intro && <p className="au-muted">{intro}</p>}
        {children}
      </div>
    </main>
  );
}

export function PasswordInput({ label, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <label className="au-field">
      <span>{label}</span>
      <span className="au-pw">
        <input {...props} type={show ? "text" : "password"} className="au-input" />
        <button type="button" aria-pressed={show} aria-label="Show password" onClick={() => setShow((v) => !v)}>
          {show ? "Hide" : "Show"}
        </button>
      </span>
    </label>
  );
}
