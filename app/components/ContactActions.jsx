// Single place for the Call / WhatsApp / SMS / Email row used by Dialer, Pending Calls and Prospects.
// Change the order, labels or layout here and all three screens follow.
const CHANNELS = [
  { channel: "whatsapp", label: "WhatsApp", cls: "pc-ch--wa", needsPhone: true },
  { channel: "sms", label: "SMS", cls: "pc-ch--sms", needsPhone: true },
  { channel: "email", label: "Email", cls: "pc-ch--email" },
];

export function ChannelButtons({ phone, active, onToggle }) {
  return CHANNELS.filter((c) => phone || !c.needsPhone).map((c) => (
    <button key={c.channel} type="button" className={`pc-ch ${c.cls}`} aria-pressed={active === c.channel} onClick={() => onToggle(c.channel)}>
      {c.label}
    </button>
  ));
}

// children = the message panel; it always opens straight under the buttons, full width.
export default function ContactActions({ phone, callLabel, onCall, active, onToggle, children }) {
  return (
    <div className="cl-contact">
      <div className="dl-acts dl-acts--start">
        <button type="button" className="cp-btn dl-call" onClick={onCall}>{callLabel}</button>
        <ChannelButtons phone={phone} active={active} onToggle={onToggle} />
      </div>
      {children}
    </div>
  );
}
