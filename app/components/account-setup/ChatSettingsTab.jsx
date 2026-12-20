"use client";

import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import ChatFaqSection from "@/app/components/account-setup/ChatFaqSection";

import { configuredAppUrl } from "@/lib/appUrl";
function CopyBox({ label, text, onNotify }) {
  return (
    <div style={{ margin: "10px 0" }}>
      <div className="s8-text" style={{ margin: "0 0 4px", fontWeight: 600 }}>{label}</div>
      <textarea className="s8-control-22" readOnly rows={3} value={text} onFocus={(e) => e.target.select()} style={{ fontFamily: "monospace", fontSize: 12 }} />
      <button
        type="button"
        className="s8-btn-35"
        style={{ marginTop: 6 }}
        onClick={() => navigator.clipboard?.writeText(text).then(() => onNotify?.("Copied."), () => onNotify?.("Select the text and copy it."))}
      >
        Copy
      </button>
    </div>
  );
}

const ROLE_CHOICES = [
  { label: "Agents", roles: ["agent"] },
  { label: "Team leaders", roles: ["team_leader", "team_lead"] },
  { label: "Supervisors", roles: ["supervisor"] },
  { label: "Managers", roles: ["manager"] },
];

// Who is in the chat campaign and who can receive a chat right now. Refreshes every 15 seconds.
// The admin adds people here (only users with an allowed role are listed).
function AgentsLive({ token, tenantId, onNotify }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const qs = tenantId ? `?tenant_id=${tenantId}` : "";
  const load = useCallback(async () => {
    if (!token) return;
    const res = await safeJsonFetch(`/api/chat/agents${qs}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setData(res.data);
  }, [token, qs]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const call = async (method, body, okMsg) => {
    setBusy(true);
    const res = await safeJsonFetch(`/api/chat/agents`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...body, tenant_id: tenantId || undefined }),
    });
    setBusy(false);
    if (!res.ok) onNotify?.(res.data?.error || "Could not save.");
    else onNotify?.(okMsg(res.data));
    load();
  };

  const agents = data?.agents || [];
  const candidates = data?.candidates || [];
  const notIn = candidates.filter((c) => !c.member);
  const free = agents.filter((a) => a.available_now).length;
  const cell = { padding: "6px 8px" };
  return (
    <div className="s8-card-17">
      <h3 className="s8-heading-8">Agents for chat</h3>
      <p className="s8-text">
        {agents.length
          ? `${free} of ${agents.length} available now. A new chat goes to the available agent with the fewest open chats. People you add here see an “Available for chat” switch at the top of their portal (they may need to refresh or sign in again).`
          : "Nobody can take chats yet. Add your people below. They then see an “Available for chat” switch at the top of their portal."}
      </p>
      {notIn.length > 0 && (
        <div style={{ margin: "8px 0 12px" }}>
          <div className="s8-text" style={{ fontWeight: 600, marginBottom: 6 }}>
            Users with an allowed role who are not added yet ({notIn.length})
          </div>
          <button type="button" className="s8-btn-35" disabled={busy} onClick={() => call("POST", { all: true }, (d) => `${d.added || 0} added.`)}>
            Add all ({notIn.length})
          </button>
          <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
            {notIn.map((c) => (
              <div key={c.id} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13 }}>
                <span style={{ minWidth: 160 }}>{c.name}</span>
                <span style={{ color: "#64748b", minWidth: 100 }}>{String(c.role || "").replace(/_/g, " ")}</span>
                <button type="button" className="s8-btn-35" disabled={busy} onClick={() => call("POST", { user_ids: [c.id] }, () => `${c.name} added.`)}>Add</button>
              </div>
            ))}
          </div>
        </div>
      )}
      {data && !candidates.length && (
        <p className="s8-text" style={{ color: "#b45309" }}>
          No users have an allowed role yet. Create users in Team &amp; Licenses (agent, team leader or supervisor), or tick more roles under “Roles that can take chats” above and save.
        </p>
      )}
      {agents.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "#475569" }}>
                <th style={cell}>Agent</th>
                <th style={cell}>Role</th>
                <th style={cell}>Signed in</th>
                <th style={cell}>Chat</th>
                <th style={cell}>Open chats</th>
                <th style={cell}></th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={cell}>{a.name}</td>
                  <td style={cell}>{String(a.role || "").replace(/_/g, " ")}</td>
                  <td style={cell}>{a.logged_in ? "Yes" : "No"}</td>
                  <td style={{ ...cell, color: a.available_now ? "#166534" : "#64748b", fontWeight: 600 }}>{a.available_now ? "Available" : "Off"}</td>
                  <td style={cell}>{a.open_chats}{data?.max_open_chats ? ` / ${data.max_open_chats}` : ""}</td>
                  <td style={cell}>
                    <button type="button" className="s8-btn-35" disabled={busy} onClick={() => call("DELETE", { user_id: a.id }, () => `${a.name} removed.`)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Company admin: switch website chat on/off and set how the bot looks, then manage the FAQs. Also shows the code to add the chat to a website.
export default function ChatSettingsTab({ session, tenantId = "", onNotify }) {
  const token = session?.access_token || "";
  const [state, setState] = useState(null); // { settings, campaign, faq_count }
  const [form, setForm] = useState({
    bot_name: "Assistant",
    greeting: "Hi! How can I help you today?",
    theme_color: "#2563eb",
    allowed_domains: "",
    ask_email: true,
    no_agent_message: "",
    reply_timeout_seconds: 60,
    max_open_chats: 3,
    eligible_roles: ["agent", "team_leader", "team_lead", "supervisor"],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const call = useCallback(
    (method, body) =>
      safeJsonFetch(`/api/chat/settings${method === "GET" && tenantId ? `?tenant_id=${tenantId}` : ""}`, {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        ...(method === "GET" ? {} : { body: JSON.stringify({ ...(tenantId ? { tenant_id: tenantId } : {}), ...body }) }),
      }),
    [token, tenantId]
  );

  const apply = useCallback((data) => {
    setState(data);
    const s = data?.settings;
    if (s) {
      setForm({
        bot_name: s.bot_name || "Assistant",
        greeting: s.greeting || "",
        theme_color: s.theme_color || "#2563eb",
        allowed_domains: (s.allowed_domains || []).join("\n"),
        ask_email: s.ask_email !== false,
        no_agent_message: s.no_agent_message || "",
        reply_timeout_seconds: s.reply_timeout_seconds ?? 60,
        max_open_chats: s.max_open_chats ?? 3,
        eligible_roles: s.eligible_roles?.length ? s.eligible_roles : ["agent", "team_leader", "team_lead", "supervisor"],
      });
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let off = false;
    (async () => {
      setLoading(true);
      const res = await call("GET");
      if (off) return;
      if (res.ok) {
        apply(res.data);
        setError("");
      } else {
        setError(res.data?.error || "Could not load chat settings.");
      }
      setLoading(false);
    })();
    return () => {
      off = true;
    };
  }, [token, call, apply]);

  async function save(extra = {}, okMsg = "Chat settings saved.") {
    setBusy(true);
    setError("");
    const res = await call("PATCH", { ...form, ...extra });
    setBusy(false);
    if (!res.ok) {
      const msg = res.data?.error || "Could not save.";
      setError(msg);
      onNotify?.(msg);
      return;
    }
    apply(res.data);
    onNotify?.(okMsg);
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const enabled = Boolean(state?.settings?.enabled);
  const origin =
    configuredAppUrl() || (typeof window !== "undefined" ? window.location.origin : "");

  if (loading) return <div className="s8-card-17">Loading chat settings…</div>;

  return (
    <>
    <div className="s8-card-17">
      <h3 className="s8-heading-8">Website Chat</h3>
      <p className="s8-text">
        Add a chat bot to your website. It answers your FAQs and, when a visitor asks for an agent, collects their name, phone and email,
        creates a lead and connects them to an available agent. Every chat is saved against that lead.
      </p>

      {error && <div className="s8-text-36">{error}</div>}

      <div
        style={{
          display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap",
          padding: "12px 14px", margin: "12px 0", borderRadius: 10,
          border: `1px solid ${enabled ? "#86efac" : "#e2e8f0"}`, background: enabled ? "#f0fdf4" : "#f8fafc",
        }}
      >
        <div>
          <strong>{enabled ? "Chat is ON" : "Chat is OFF"}</strong>
          <div className="s8-text" style={{ margin: 0 }}>
            {enabled
              ? `Leads go to the “${state?.campaign?.name || "Website Chat"}” campaign.`
              : "Turning chat on creates a “Website Chat” campaign automatically (with the standard statuses and dispositions)."}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          className="s8-btn-35"
          onClick={() => save({ enabled: !enabled }, enabled ? "Chat turned off." : "Chat turned on. “Website Chat” campaign is ready.")}
        >
          {busy ? "Please wait…" : enabled ? "Turn off" : "Turn on chat"}
        </button>
      </div>

      {state?.campaign && (
        <p className="s8-text">
          Campaign: <strong>{state.campaign.name}</strong> · FAQs added: <strong>{state.faq_count}</strong>. Add your agents to this campaign
          (Campaigns → Website Chat → Members) so they can receive chats.
        </p>
      )}

      <form
        className="cp-form"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="cp-field">
          Bot name
          <input className="s8-control-22" value={form.bot_name} maxLength={40} disabled={busy} onChange={(e) => set("bot_name", e.target.value)} />
        </label>
        <label className="cp-field">
          Chat colour
          <input className="s8-control-22" type="color" value={form.theme_color} disabled={busy} onChange={(e) => set("theme_color", e.target.value)} />
        </label>
        <label className="cp-field cp-wide">
          Greeting message
          <input className="s8-control-22" value={form.greeting} maxLength={300} disabled={busy} onChange={(e) => set("greeting", e.target.value)} />
        </label>
        <label className="cp-field cp-wide">
          Message when no agent is available
          <input className="s8-control-22" value={form.no_agent_message} maxLength={300} disabled={busy} onChange={(e) => set("no_agent_message", e.target.value)} />
        </label>
        <label className="cp-field cp-wide">
          Websites allowed to show the chat (one per line, leave empty for any website)
          <textarea
            className="s8-control-22"
            rows={3}
            placeholder={"example.com\nshop.example.com"}
            value={form.allowed_domains}
            disabled={busy}
            onChange={(e) => set("allowed_domains", e.target.value)}
          />
        </label>
        <label className="cp-check cp-wide">
          <input type="checkbox" checked={form.ask_email} disabled={busy} onChange={(e) => set("ask_email", e.target.checked)} />
          Ask the visitor for an email address (name and phone are always asked)
        </label>
        <div className="cp-wide" style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10 }}>
          <strong>Who receives chats</strong>
          <div className="s8-text" style={{ margin: "2px 0 0" }}>
            A new chat goes to an agent who is signed in, switched “Available for chat”, a member of the Website Chat campaign and below the chat limit.
          </div>
        </div>
        <label className="cp-field">
          Most chats at the same time, per agent
          <input className="s8-control-22" type="number" min={1} max={20} value={form.max_open_chats} disabled={busy}
            onChange={(e) => set("max_open_chats", e.target.value)} />
        </label>
        <label className="cp-field">
          Agent must reply within (seconds)
          <input className="s8-control-22" type="number" min={15} max={600} value={form.reply_timeout_seconds} disabled={busy}
            onChange={(e) => set("reply_timeout_seconds", e.target.value)} />
        </label>
        <div className="cp-field cp-wide">
          Roles that can take chats
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 4 }}>
            {ROLE_CHOICES.map((c) => {
              const checked = c.roles.every((r) => form.eligible_roles.includes(r));
              return (
                <label key={c.label} className="cp-check" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy}
                    onChange={(e) =>
                      set(
                        "eligible_roles",
                        e.target.checked
                          ? [...new Set([...form.eligible_roles, ...c.roles])]
                          : form.eligible_roles.filter((r) => !c.roles.includes(r))
                      )
                    }
                  />
                  {c.label}
                </label>
              );
            })}
          </div>
        </div>
        <div className="cp-wide">
          <button type="submit" disabled={busy} className="s8-btn-35">
            {busy ? "Saving…" : "Save chat settings"}
          </button>
        </div>
      </form>
    </div>
    {enabled && <AgentsLive token={token} tenantId={tenantId} onNotify={onNotify} />}
    {state?.settings?.public_key && (
      <div className="s8-card-17">
        <h3 className="s8-heading-8">Add the chat to your website</h3>
        <p className="s8-text">
          Paste the code below just before the closing &lt;/body&gt; tag of your website. It only works while chat is ON
          {form.allowed_domains.trim() ? " and only on the websites listed above." : "."}
        </p>
        <CopyBox
          label="Chat button (recommended)"
          text={`<script src="${origin}/calllead-chat.js" data-key="${state.settings.public_key}" async></script>`}
          onNotify={onNotify}
        />
        <CopyBox
          label="Or a chat page you can place inside a frame"
          text={`<iframe src="${origin}/embed/chat?key=${state.settings.public_key}" style="border:0;width:380px;height:560px" title="Chat"></iframe>`}
          onNotify={onNotify}
        />
        <p className="s8-text">
          Direct link: <a href={`${origin}/embed/chat?key=${state.settings.public_key}`} target="_blank" rel="noreferrer">{`${origin}/embed/chat?key=${state.settings.public_key}`}</a>
        </p>
      </div>
    )}
    <ChatFaqSection session={session} tenantId={tenantId} onNotify={onNotify} />
    </>
  );
}
