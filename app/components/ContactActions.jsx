"use client";
// The one place for Call + WhatsApp + SMS + Email: look, call timer and message panel.
// Dialer, Pending Calls and Prospects all use it, so change it here only.
import { formatCallClock } from "@/lib/useCallTimer";
import { UnifiedChannelComposerBox } from "@/app/components/dialer-modules/DialerTemplateComposers";

const ICONS = {
  call: "M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2",
  whatsapp: "M3 21l1.6-4.6A9 9 0 1 1 8 19.6zM9 8.500c0 4 3 6.500 6.500 6.500l1-1.500-2.500-1-1 1c-1.500-.7-2.500-1.700-3-3l1-1-1-2.500z",
  sms: "M4 4h16v12H9l-5 4zM8 10h.01M12 10h.01M16 10h.01",
  email: "M3 5h18v14H3zM3 6l9 7 9-7",
};
const Icon = ({ name }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
const CHANNELS = [
  { channel: "whatsapp", label: "WhatsApp", cls: "pc-ch--wa", needsPhone: true },
  { channel: "sms", label: "SMS", cls: "pc-ch--sms", needsPhone: true },
  { channel: "email", label: "Email", cls: "pc-ch--email" },
];

// The number button on every list and on the calling page.
export function PhoneButton({ shownPhone, onClick, children }) {
  return (
    <button type="button" className="cp-btn dl-call cl-phonebtn" onClick={onClick} aria-label={`Call ${shownPhone || ""}`}>
      <Icon name="call" /> {shownPhone || "Call"}
      {children}
    </button>
  );
}

export default function ContactActions({ phone, shownPhone, onCall, calling = false, seconds = 0, active, onToggle, composer }) {
  return (
    <div className="cl-contact">
      <div className="cl-contact-row">
        {phone && (
          <PhoneButton shownPhone={shownPhone} onClick={onCall}>
            {calling && <span className="cl-timer">{formatCallClock(seconds)}</span>}
          </PhoneButton>
        )}
        {CHANNELS.filter((c) => phone || !c.needsPhone).map((c) => (
          <button key={c.channel} type="button" className={`pc-ch ${c.cls}`} title={c.label} aria-label={c.label} aria-pressed={active === c.channel} onClick={() => onToggle(c.channel)}>
            <Icon name={c.channel} /> <span className="cl-ch-label">{c.label}</span>
          </button>
        ))}
      </div>
      {composer && <UnifiedChannelComposerBox key={composer.channel} {...composer} />}
    </div>
  );
}
