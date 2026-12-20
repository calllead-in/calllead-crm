"use client";

import { useEffect, useState } from "react";
import { chatApi } from "@/lib/chatClient";

function fmtDuration(sec) {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m} min ${s} s` : `${s} s`;
}

// "Chat communication" for a lead: each website chat with duration, agent, outcome, message count and a transcript.
// Shows nothing at all when the lead has no chats, so it never clutters leads that came from elsewhere.
export default function LeadChatHistory({ leadId }) {
  const [chats, setChats] = useState([]);
  const [open, setOpen] = useState({});
  const [transcripts, setTranscripts] = useState({});

  useEffect(() => {
    let alive = true;
    setChats([]);
    setOpen({});
    setTranscripts({});
    if (!leadId) return undefined;
    chatApi(`/api/chat/lead-history?lead_id=${encodeURIComponent(leadId)}`)
      .then((r) => { if (alive && r?.ok) setChats(r.data.chats || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [leadId]);

  async function toggle(id) {
    const next = !open[id];
    setOpen((p) => ({ ...p, [id]: next }));
    if (next && !transcripts[id]) {
      setTranscripts((p) => ({ ...p, [id]: { loading: true } }));
      const r = await chatApi(`/api/chat/lead-history?conversation_id=${encodeURIComponent(id)}`).catch(() => null);
      setTranscripts((p) => ({ ...p, [id]: r?.ok ? { messages: r.data.messages || [] } : { error: "Could not load the transcript." } }));
    }
  }

  if (!chats.length) return null;

  return (
    <div className="cw-stack-6" style={{ margin: "12px 0" }}>
      <div className="cw-bar-plain">
        <strong className="cw-title">Chat communication</strong>
        <span className="cw-muted-sm">{chats.length} website chat(s)</span>
      </div>
      {chats.map((c) => {
        const t = transcripts[c.id];
        return (
          <div key={c.id} className="cw-history">
            <button type="button" className="cw-history-toggle" onClick={() => toggle(c.id)}>
              <span>
                {c.started_at ? new Date(c.started_at).toLocaleString() : "Chat"} · <strong>Website chat</strong> · {c.outcome}
              </span>
              <span>{open[c.id] ? "Hide transcript ▲" : "View transcript ▼"}</span>
            </button>
            {open[c.id] && (
              <div className="cw-history-body">
                <div><strong>Agent:</strong> {c.agent_name || "—"}</div>
                <div><strong>Duration:</strong> {fmtDuration(c.duration_seconds)}</div>
                <div><strong>Messages:</strong> {c.message_count} ({c.visitor_messages} from customer, {c.agent_messages} from agent)</div>
                {c.page_url && <div><strong>Page:</strong> {c.page_url}</div>}
                <div style={{ marginTop: 6 }}>
                  {t?.loading && <span className="cw-muted-sm">Loading transcript...</span>}
                  {t?.error && <span style={{ color: "#b91c1c" }}>{t.error}</span>}
                  {t?.messages && !t.messages.length && <span className="cw-muted-sm">No messages.</span>}
                  {t?.messages && t.messages.map((m) => (
                    <div key={m.id} style={{ margin: "3px 0", color: m.sender_type === "system" || m.sender_type === "bot" ? "#64748b" : "#0f172a", fontSize: m.sender_type === "system" ? 12 : 14 }}>
                      <strong>{m.sender_type === "visitor" ? "Customer" : m.sender_type === "agent" ? "Agent" : "Note"}</strong>{" "}
                      <span style={{ color: "#94a3b8", fontSize: 11 }}>{m.created_at ? new Date(m.created_at).toLocaleTimeString() : ""}</span>
                      <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
