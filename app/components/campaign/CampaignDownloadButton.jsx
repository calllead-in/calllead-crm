"use client";

import { useEffect, useRef, useState } from "react";
import { exportCallCsv } from "@/lib/callCsv";
import { guardDownload } from "@/lib/downloadGuard";
import { triggerDownload } from "@/app/components/reports/reportHelpers";

// "Download Call CSV": one row per call (a customer called 4 times = 4 rows), only for customers that were called.
// A website chat campaign downloads "Chat CSV" instead (one row per chat); calls stay available in the panel.
export default function CampaignDownloadButton({ session, campaign, callFields = [], selectedTenantScope = "", isSuperAdmin = false, onNotify }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [state, setState] = useState(null); // { done, total }
  const cancelRef = useRef(false);
  const [isChat, setIsChat] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const token = session?.access_token;
  const dates = () => ({
    from: from ? new Date(`${from}T00:00:00`).toISOString() : "",
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : "",
  });
  const chatFetch = (params) =>
    fetch(`/api/chat/export?${new URLSearchParams({ project_id: campaign.id, ...params })}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });

  useEffect(() => {
    setIsChat(false);
    if (!token || !campaign?.id) return undefined;
    let live = true;
    chatFetch({ check: "1" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => live && setIsChat(Boolean(data?.is_chat)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [campaign?.id, Boolean(token)]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runChats() {
    if (!token || !campaign?.id || !guardDownload()) return;
    setChatBusy(true);
    try {
      const res = await chatFetch(dates());
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "please try again");
      const count = Number(res.headers.get("X-Row-Count") || 0);
      if (!count) {
        onNotify?.("No chats found for these dates.");
        return;
      }
      triggerDownload(await res.blob(), `${(campaign.name || "website").replace(/[^a-z0-9]+/gi, "-")}-chats.csv`);
      setOpen(false);
      onNotify?.(`Downloaded ${count} chat(s) from "${campaign.name}".`);
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "network error"}`);
    } finally {
      setChatBusy(false);
    }
  }

  async function run() {
    if (!session?.access_token || !campaign?.id) return;
    cancelRef.current = false;
    setState({ done: 0, total: 0 });
    try {
      const r = await exportCallCsv({
        token: session.access_token,
        projectId: campaign.id,
        tenantId: isSuperAdmin ? selectedTenantScope || "" : "",
        ...dates(),
        callFields,
        campaignName: campaign.name || "campaign",
        cancelRef,
        onProgress: (done, total) => setState({ done, total }),
      });
      if (r.ok) {
        setOpen(false);
        onNotify?.(`Downloaded ${r.count} call(s) of ${r.customers} customer(s) from "${campaign.name}".`);
      } else {
        onNotify?.(r.cancelled ? `Download cancelled.` : `Download failed: ${r.error}`);
      }
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "network error"}`);
    } finally {
      setState(null);
    }
  }

  if (state) {
    return (
      <span className="ix-117">
        Preparing call CSV… {state.done}{state.total ? ` / ${state.total}` : ""}
        <button type="button" className="cp-btn" onClick={() => { cancelRef.current = true; }}>Cancel</button>
      </span>
    );
  }
  return (
    <span className="ix-118">
      <button type="button" className="cp-btn" onClick={() => setOpen((v) => !v)} title={isChat ? "Every website chat, one row per chat" : "Every call made in this campaign, one row per call"}>
        {isChat ? "Download Chat CSV" : "Download Call CSV"}
      </button>
      {open && (
        <div className="ix-119">
          <strong>{isChat ? "All chats in this campaign" : "All calls in this campaign"}</strong>
          <span className="ix-56">
            {isChat ? "One row per chat, with visitor details, agent, status and messages." : "One row per call, with agent, disposition and prospect details."} Leave dates empty for everything.
          </span>
          <label>From date <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="ix-120" /></label>
          <label>To date <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="ix-120" /></label>
          <div className="ix-121">
            <button type="button" className="cp-btn" onClick={isChat ? runChats : run} disabled={chatBusy}>
              {chatBusy ? "Preparing..." : "Download"}
            </button>
            {isChat && <button type="button" className="cp-btn" onClick={run}>Calls CSV</button>}
            <button type="button" className="cp-btn" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </span>
  );
}
