"use client";

import Skeleton from "@/app/components/Skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi } from "@/lib/chatClient";
import { confirmDialog } from "@/lib/confirmDialog";

const LIST_MS = 4000;
const MSG_MS = 2500;

const STATUS_LABEL = { waiting: "Waiting", assigned: "New", active: "Active", transferred: "Transferred", ended: "Ended" };

function fmtTime(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Agent chat inbox: my chats on the left, the open chat on the right (one at a time on a phone).
export default function ChatInbox({ profile, supervisor = false, agent = true, tenantId = "" }) {
  const [convos, setConvos] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [mobileChat, setMobileChat] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [scope, setScope] = useState(agent ? "mine" : "all");
  const [bucket, setBucket] = useState("active"); // active | no_response | closed
  const [agentFilter, setAgentFilter] = useState(""); // supervisors: one agent's folder
  const [listErr, setListErr] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [debug, setDebug] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const afterRef = useRef(null);
  const selectedRef = useRef("");
  const endRef = useRef(null);
  const loadMessagesRef = useRef(null);
  const listBusy = useRef(false);
  const msgBusy = useRef(false);

  const selected = convos.find((c) => c.id === selectedId) || null;

  const inFolder = convos.filter((c) => !agentFilter || c.agent_id === agentFilter);
  const bucketCount = { active: 0, no_response: 0, closed: 0 };
  inFolder.forEach((c) => { bucketCount[c.bucket || (c.ended ? "closed" : "active")] += 1; });
  const visibleConvos = inFolder.filter((c) => (c.bucket || (c.ended ? "closed" : "active")) === bucket);
  const folders = (() => {
    const m = new Map();
    convos.forEach((c) => {
      const k = c.agent_id || "none";
      const f = m.get(k) || { id: c.agent_id || "", name: c.agent_name || "Not assigned", active: 0, no_response: 0, closed: 0 };
      f[c.bucket || (c.ended ? "closed" : "active")] += 1;
      m.set(k, f);
    });
    return [...m.values()].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name));
  })();

  const loadList = useCallback(async () => {
    if (listBusy.current) return; // one request at a time, so slow replies never pile up
    listBusy.current = true;
    let r = null;
    try { r = await chatApi(`/api/chat/agent/conversations?scope=${scope}${tenantId ? `&tenant_id=${tenantId}` : ""}`); } catch { r = null; }
    listBusy.current = false;
    if (r?.ok) {
      setConvos(r.data.conversations || []);
      setFaqs(r.data.faqs || []);
      setLoaded(true);
      setListErr("");
      setUpdatedAt(new Date());
      setDebug(r.data.debug || null);
    } else {
      // Do not fail silently: the list would look frozen.
      setListErr(r ? `Could not refresh the chat list${r.data?.error ? `: ${r.data.error}` : ""} (status ${r.status}).` : "Could not refresh the chat list (not signed in or no network).");
    }
  }, [scope, tenantId]);

  // Show a chat as ended straight away (the server has ended it), without waiting for the next refresh.
  function markEnded(id, to = "closed") {
    setConvos((prev) => prev.map((c) => (c.id === id ? { ...c, ended: true, status: "ended", bucket: to, needs_reply: false, overdue: false } : c)));
  }

  async function refreshNow() {
    listBusy.current = false;
    msgBusy.current = false;
    setRefreshing(true);
    await loadList();
    await loadMessages();
    setRefreshing(false);
  }

  useEffect(() => {
    setConvos([]);
    setSelectedId("");
    setMobileChat(false);
    setLoaded(false);
  }, [scope]);

  useEffect(() => {
    loadList();
    const t = setInterval(() => { if (document.visibilityState === "visible") loadList(); }, LIST_MS);
    return () => clearInterval(t);
  }, [loadList]);

  // Browsers slow down timers in background tabs: refresh straight away when the person comes back.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") { loadList(); loadMessagesRef.current?.(); } };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [loadList]);

  // advance=false: a message we just sent must not move the "newer than" marker, or a visitor message that arrived
  // a moment earlier (and was not fetched yet) would be skipped for good.
  const mergeMessages = useCallback((incoming, advance = true) => {
    if (!incoming?.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const fresh = incoming.filter((m) => !seen.has(m.id));
      if (!fresh.length) return prev;
      // Compare as times, not text: Postgres drops trailing zeros so text order can be wrong.
      return [...prev, ...fresh].sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0));
    });
    const last = incoming[incoming.length - 1];
    if (advance && last?.created_at) afterRef.current = last.created_at;
  }, []);

  const loadMessages = useCallback(async () => {
    const id = selectedRef.current;
    if (!id) return;
    const qs = `id=${encodeURIComponent(id)}${tenantId ? `&tenant_id=${tenantId}` : ""}${afterRef.current ? `&after=${encodeURIComponent(afterRef.current)}` : ""}`;
    if (msgBusy.current) return;
    msgBusy.current = true;
    let r = null;
    try { r = await chatApi(`/api/chat/agent/messages?${qs}`); } catch { r = null; }
    msgBusy.current = false;
    if (!r || id !== selectedRef.current) return;
    if (r.ok) { mergeMessages(r.data.messages || []); setErr((e) => (e.startsWith("Could not load") ? "" : e)); }
    else setErr(`${r.data?.error || "Could not load messages."}${r.data?.detail ? ` (${r.data.detail})` : ""}`);
  }, [mergeMessages, tenantId]);

  loadMessagesRef.current = loadMessages;

  useEffect(() => {
    selectedRef.current = selectedId;
    afterRef.current = null;
    setMessages([]);
    setErr("");
    setShowQuick(false);
    if (!selectedId) return undefined;
    loadMessages();
    const t = setInterval(() => { if (document.visibilityState === "visible") loadMessages(); }, MSG_MS);
    return () => clearInterval(t);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, selectedId]);

  function openChat(id) {
    setSelectedId(id);
    setMobileChat(true);
  }

  async function send() {
    const text = draft.trim();
    if (!text || !selected || selected.ended || busy) return;
    setBusy(true);
    setErr("");
    const r = await chatApi("/api/chat/agent/send", "POST", { id: selected.id, message: text }).catch(() => null);
    setBusy(false);
    if (r?.ok && r.data?.message) {
      setDraft("");
      mergeMessages([r.data.message], false);
      loadList();
    } else {
      setErr((r?.data?.error || "Could not send. Please try again.") + (r?.data?.detail ? ` (${r.data.detail})` : ""));
      if (r?.status === 409) { markEnded(selected.id); loadList(); }
    }
  }

  async function endChat(reason) {
    if (!selected || selected.ended || busy) return;
    const noResp = reason === "no_response";
    const text = noResp
      ? "Mark this chat as NO RESPONSE? If the customer writes again, it continues as a new chat."
      : "End this chat? The customer will see that the chat has ended.";
    if (!(await confirmDialog(text))) return;
    setBusy(true);
    setErr("");
    const r = await chatApi("/api/chat/agent/end", "POST", { id: selected.id, ...(noResp ? { reason } : {}) }).catch(() => null);
    setBusy(false);
    if (r?.ok) {
      markEnded(selected.id, noResp ? "no_response" : "closed");
      await loadList();
      loadMessages();
    } else {
      setErr(r?.data?.error || "Could not end the chat.");
    }
  }

  const [showFolders, setShowFolders] = useState(false);
  const gridRef = useRef(null);
  const taRef = useRef(null);

  // Fit the chat into the visible screen (the phone keyboard and address bar change its height).
  useEffect(() => {
    const fit = () => {
      const el = gridRef.current;
      if (!el) return;
      el.style.setProperty("--ci-y", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
      el.style.setProperty("--ci-vh", `${Math.round(window.visualViewport?.height || window.innerHeight)}px`);
    };
    fit();
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); window.visualViewport?.removeEventListener("resize", fit); };
  });

  // The message box starts as one line and grows with the text.
  useEffect(() => {
    const t = taRef.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight + 2, 120)}px`;
  }, [draft, selectedId]);

  const openCount = convos.filter((c) => !c.ended).length;

  return (
    <section className="ci-wrap">
      <style>{CSS}</style>
      <div className="ci-top">
        <h2 className="ci-title">Chat</h2>
        <span className="ci-muted">{openCount} open{scope === "all" ? " (read only)" : ""}</span>
        <button type="button" className="ci-refresh" onClick={refreshNow} disabled={refreshing}>
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
        {updatedAt && <span className="ci-muted">{updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
        {supervisor && agent && (
          <span className="ci-scope">
            <button type="button" className={scope === "mine" ? "on" : ""} onClick={() => setScope("mine")}>My chats</button>
            <button type="button" className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>All chats</button>
          </span>
        )}
      </div>

      {debug && (
        <div className="ci-muted ix-24">
          Server found {debug.rows_found} chats ({debug.open_found} open), showing {debug.shown}. User {String(debug.user).slice(0, 8)}.
        </div>
      )}
      {listErr && <div className="ci-err ix-25">{listErr}</div>}
      <div className="ci-tabs">
        {[["active", "Active"], ["no_response", "No response"], ["closed", "Closed"]].map(([k, label]) => (
          <button key={k} type="button" className={bucket === k ? "on" : ""} onClick={() => setBucket(k)}>
            {label} <span className="ci-count">{bucketCount[k]}</span>
          </button>
        ))}
      </div>
      {scope === "all" && folders.length > 0 && (
        <button type="button" className="ci-filter" aria-expanded={showFolders} onClick={() => setShowFolders((v) => !v)}>
          {agentFilter ? "Filter (1 agent)" : "Filter"}
        </button>
      )}
      {scope === "all" && folders.length > 0 && (
        <div className={`ci-folders ${showFolders ? "open" : ""}`}>
          <button type="button" className={!agentFilter ? "on" : ""} onClick={() => setAgentFilter("")}>All agents <span className="ci-count">{convos.length}</span></button>
          {folders.map((f) => (
            <button key={f.id || "none"} type="button" className={agentFilter && agentFilter === f.id ? "on" : ""} disabled={!f.id} onClick={() => setAgentFilter(f.id)} title={`Active ${f.active} · No response ${f.no_response} · Closed ${f.closed}`}>
              {f.name} <span className="ci-count">{f.active}/{f.no_response}/{f.closed}</span>
            </button>
          ))}
          <span className="ci-muted">Numbers: active / no response / closed</span>
        </div>
      )}
      <div ref={gridRef} className={`ci-grid ${mobileChat ? "ci-show-chat" : ""}`}>
        <aside className="ci-list">
          {!loaded && <Skeleton label="Loading chats..." />}
          {loaded && !visibleConvos.length && <p className="ci-empty">{convos.length ? "No chats in this view." : "No chats yet. New website chats assigned to you appear here."}</p>}
          {visibleConvos.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`ci-item ${c.id === selectedId ? "on" : ""} ${c.ended ? "ended" : ""}`}
              onClick={() => openChat(c.id)}
            >
              <span className="ci-row">
                <strong>{c.visitor_name}</strong>
                {c.needs_reply && <span className="ci-dot" title="Needs your reply" />}
              </span>
              <span className="ci-row ci-muted">
                <span>
                  <span className={`ci-pill ${c.status}`}>{STATUS_LABEL[c.status] || c.status}</span>
                  {c.overdue && <span className="ci-pill waiting"> Reply overdue</span>}
                </span>
                <span>{fmtTime(c.last_visitor_message_at || c.assigned_at || c.started_at)}</span>
              </span>
              {scope === "all" && (
                <span className="ci-muted">{c.agent_name ? `Agent: ${c.agent_name}` : "Not assigned yet"}{c.transfers ? ` · moved ${c.transfers}x` : ""}</span>
              )}
            </button>
          ))}
        </aside>

        <div className="ci-chat">
          {!selected && <p className="ci-empty ci-center">Choose a chat from the list.</p>}
          {selected && (
            <>
              <div className="ci-head">
                <button type="button" className="ci-back" onClick={() => setMobileChat(false)}>
                  &larr; Chats
                </button>
                <div className="ci-who">
                  <strong>{selected.visitor_name}</strong>
                  <span className="ci-muted">
                    {selected.visitor_phone && (
                      <a href={`tel:${selected.visitor_phone}`}>{selected.visitor_phone}</a>
                    )}
                    {selected.visitor_email && <> &middot; {selected.visitor_email}</>}
                  </span>
                  <span className="ci-muted">
                    Started {fmtTime(selected.started_at)}
                    {selected.page_url && (
                      <>
                        {" "}&middot;{" "}
                        <a href={selected.page_url} target="_blank" rel="noopener noreferrer">
                          Page they were on
                        </a>
                      </>
                    )}
                  </span>
                </div>
                {!selected.ended && selected.is_mine && (
                  <button type="button" className="ci-noresp" onClick={() => endChat("no_response")} disabled={busy}>
                    No response
                  </button>
                )}
                {!selected.ended && selected.is_mine && (
                  <button type="button" className="ci-end" onClick={() => endChat()} disabled={busy}>
                    End chat
                  </button>
                )}
              </div>

              <div className="ci-msgs">
                {messages.map((m) => (
                  <div key={m.id} className={`ci-msg ${m.sender_type}`}>
                    <div className="ci-bubble">{m.body}</div>
                    <span className="ci-time">
                      {m.sender_type === "visitor" ? selected.visitor_name : m.sender_type === "agent" ? "You" : ""} {fmtTime(m.created_at)}
                    </span>
                  </div>
                ))}
                {!messages.length && !err && <p className="ci-empty">No messages yet.</p>}
                {err && selected.ended && <div className="ci-err">{err}</div>}
                <div ref={endRef} />
              </div>

              {selected.ended ? (
                <p className="ci-ended">This chat has ended.</p>
              ) : !selected.is_mine ? (
                <p className="ci-ended">
                  {selected.agent_name ? `Handled by ${selected.agent_name}.` : "Waiting for an agent."} You can read this chat but not reply to it.
                </p>
              ) : (
                <div className="ci-compose">
                  {showQuick && faqs.length > 0 && (
                    <div className="ci-quick">
                      {faqs.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setDraft(f.answer || "");
                            setShowQuick(false);
                          }}
                        >
                          {f.question}
                        </button>
                      ))}
                    </div>
                  )}
                  {err && <div className="ci-err">{err}</div>}
                  <div className="ci-box">
                    <textarea aria-label="Type your reply"
                      value={draft}
                      ref={taRef}
                      rows={1}
                      maxLength={1000}
                      placeholder="Type your reply"
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          send();
                        }
                      }}
                    />
                    <div className="ci-btns">
                      {faqs.length > 0 && (
                        <button type="button" className="ci-ghost" onClick={() => setShowQuick((v) => !v)}>
                          Quick replies
                        </button>
                      )}
                      <button type="button" className="ci-send" onClick={send} disabled={busy || !draft.trim()}>
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

const CSS = `
.ci-wrap{width:100%;padding:0}
.ci-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;margin-bottom:10px}
.ci-title{margin:0;font-size:20px;color:#0f172a}
.ci-sub{font-size:13px;color:#64748b}
.ci-grid{display:grid;grid-template-columns:300px 1fr;gap:12px;height:calc(100vh - 230px);min-height:420px}
.ci-list,.ci-chat{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;min-height:0}
.ci-list{overflow-y:auto;padding:8px;gap:6px}
.ci-item{display:flex;flex-direction:column;gap:4px;text-align:left;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px 10px;cursor:pointer;font-size:14px;color:#0f172a}
.ci-item.on{border-color:#2563eb;background:#eff6ff}
.ci-item.ended{opacity:.65}
.ci-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.ci-muted{font-size:12px;color:#64748b}
.ci-dot{width:10px;height:10px;border-radius:50%;background:#dc2626;flex:none}
.ci-pill{border-radius:10px;padding:1px 8px;font-size:11px;background:#e2e8f0;color:#334155}
.ci-pill.assigned{background:#fef3c7;color:#92400e}.ci-pill.active{background:#dcfce7;color:#166534}.ci-pill.waiting{background:#fee2e2;color:#991b1b}
.ci-empty{color:#64748b;font-size:14px;padding:12px}.ci-center{margin:auto}
.ci-head{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc}
.ci-who{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0;font-size:14px;color:#0f172a}
.ci-who a{color:#2563eb}
.ci-back{display:none;background:none;border:0;color:#2563eb;cursor:pointer;font-size:14px;padding:2px 0}
.ci-end{background:#fff;border:1px solid #dc2626;color:#dc2626;border-radius:8px;padding:7px 12px;cursor:pointer;font-size:13px;flex:none}
.ci-scope{display:inline-flex;gap:0;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden}
.ci-scope button{border:0;background:#fff;padding:5px 12px;cursor:pointer;font-size:13px;color:#334155}
.ci-scope button.on{background:#2563eb;color:#fff}
.ci-end:disabled,.ci-send:disabled{opacity:.5;cursor:default}
.ci-msgs{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#f8fafc}
.ci-msg{display:flex;flex-direction:column;max-width:80%;gap:2px}
.ci-msg.visitor{align-self:flex-start}.ci-msg.agent{align-self:flex-end;align-items:flex-end}
.ci-msg.system,.ci-msg.bot{align-self:center;align-items:center;max-width:90%}
.ci-bubble{padding:8px 11px;border-radius:12px;font-size:14px;line-height:1.4;white-space:pre-wrap;word-wrap:break-word;background:#fff;border:1px solid #e2e8f0;color:#0f172a}
.ci-msg.agent .ci-bubble{background:#2563eb;border-color:#2563eb;color:#fff}
.ci-msg.system .ci-bubble,.ci-msg.bot .ci-bubble{background:transparent;border:0;color:#64748b;font-size:12px;padding:2px}
.ci-time{font-size:11px;color:var(--cl-muted)}
.ci-compose{border-top:1px solid #e2e8f0;padding:8px;background:#fff;display:flex;flex-direction:column;gap:6px}
.ci-box{display:flex;gap:8px;align-items:flex-end}
.ci-box textarea{flex:1;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font-size:14px;resize:none;font-family:inherit}
.ci-btns{display:flex;flex-direction:column;gap:6px}
.ci-send{background:#2563eb;color:#fff;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;font-size:14px}
.ci-ghost{background:#fff;color:#2563eb;border:1px solid #2563eb;border-radius:8px;padding:7px 10px;cursor:pointer;font-size:12px}
.ci-quick{display:flex;flex-direction:column;gap:4px;max-height:160px;overflow-y:auto}
.ci-quick button{text-align:left;border:1px solid #e2e8f0;background:#f8fafc;border-radius:8px;padding:7px 9px;font-size:13px;cursor:pointer;color:#0f172a}
.ci-refresh{background:#fff;border:1px solid #2563eb;color:#2563eb;border-radius:8px;padding:5px 12px;cursor:pointer;font-size:13px}.ci-refresh:disabled{opacity:.6}
.ci-tabs{display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap}
.ci-tabs button,.ci-folders button{border:1px solid #cbd5e1;background:#fff;border-radius:18px;padding:5px 13px;cursor:pointer;font-size:13px;color:#334155}
.ci-tabs button.on,.ci-folders button.on{background:#2563eb;border-color:#2563eb;color:#fff}
.ci-count{display:inline-block;margin-left:4px;font-size:11px;background:#e2e8f0;color:#0f172a;border-radius:9px;padding:0 6px}
.ci-tabs .on .ci-count,.ci-folders .on .ci-count{background:#fff;color:#1d4ed8}
.ci-folders{display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;align-items:center}
.ci-folders button:disabled{opacity:.6;cursor:default}
.ci-noresp{background:#fff;border:1px solid #d97706;color:#b45309;border-radius:8px;padding:7px 12px;cursor:pointer;font-size:13px;flex:none}
.ci-noresp:disabled{opacity:.5}
.ci-err{color:#b91c1c;font-size:13px}
.ci-ended{margin:0;padding:12px;text-align:center;color:#64748b;font-size:14px;border-top:1px solid #e2e8f0}
.ci-wrap{padding:0}.ci-top{align-items:center;gap:6px 10px;margin-bottom:6px}.ci-title{font-size:17px}
.ci-grid{height:calc(100dvh - var(--ci-y,160px) - 28px)}
.ci-refresh,.ci-scope button{padding:4px 10px}
.ci-tabs{flex-wrap:nowrap;overflow-x:auto;margin-bottom:6px}.ci-tabs button{white-space:nowrap;padding:3px 11px;flex:none}
.ci-head{align-items:center;gap:8px;padding:5px 10px}.ci-who{gap:0}.ci-who>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ci-end,.ci-noresp{padding:4px 8px;font-size:12px}
.ci-compose{padding:6px}.ci-box{gap:6px}.ci-box textarea{font-size:16px;padding:6px 9px;min-width:0;max-height:120px}
.ci-btns{flex-direction:row;gap:4px}.ci-send{padding:7px 12px}.ci-ghost{padding:6px 8px}
.ci-quick{max-height:120px}.ci-quick button{padding:5px 8px}
.ci-filter{display:none}
@media (max-width:760px){
 .ci-filter{display:inline-block;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 12px;font-size:13px;color:#334155;margin-bottom:6px}
 .ci-folders{display:none}.ci-folders.open{display:flex}
 .ci-grid.ci-show-chat{position:fixed;top:0;left:0;right:0;height:var(--ci-vh,100dvh);min-height:0;z-index:2000;background:#fff;gap:0;padding-top:env(safe-area-inset-top,0px)}
 .ci-grid.ci-show-chat .ci-chat{border:0;border-radius:0}
 .ci-grid{grid-template-columns:1fr}
 .ci-grid .ci-chat{display:none}
 .ci-grid.ci-show-chat .ci-chat{display:flex}
 .ci-grid.ci-show-chat .ci-list{display:none}
 .ci-back{display:block}
}
`;
