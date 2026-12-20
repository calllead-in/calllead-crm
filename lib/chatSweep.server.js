// Reply timeout and re-assignment (Step 8). Server only. No cron needed: it runs whenever an agent's bell
// checks in (every ~5 s) or a visitor's widget checks the chat status (every ~3 s).
import { assignConversation } from "@/lib/chatRouting.server";
import { insertChatMessage, fetchChatMessages } from "@/lib/chatMessages.server";
import { pushToAgent } from "@/lib/chatNotify.server";
import { rateLimit } from "@/lib/chatPublic.server";

export const MAX_TRANSFERS = 3;
const WAITING_MAX_AGE_MS = 30 * 60 * 1000; // an unassigned chat older than this is no longer auto-assigned

export async function chatTimeoutSeconds(supabase, tenantId) {
  const { data } = await supabase.from("chat_settings").select("enabled, project_id, reply_timeout_seconds").eq("tenant_id", tenantId).maybeSingle();
  return {
    enabled: Boolean(data?.enabled && data?.project_id),
    projectId: data?.project_id || null,
    seconds: Math.max(15, Number(data?.reply_timeout_seconds) || 60),
  };
}

const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);

async function note(supabase, tenantId, conversationId, body) {
  await insertChatMessage(supabase, { tenant_id: tenantId, conversation_id: conversationId, sender_type: "system", body });
}

/**
 * 1) Chats assigned but not answered within the timeout move to the next free agent (never back to an agent who already missed it).
 *    If nobody else is free, the chat stays with the agent and is flagged "overdue".
 * 2) Chats still waiting with no agent get picked up as soon as an agent becomes available.
 */
export async function sweepOverdue(supabase, tenantId, { conversationId = null, limit = 5 } = {}) {
  const cfg = await chatTimeoutSeconds(supabase, tenantId);
  if (!cfg.enabled) return { moved: 0 };
  // Many screens call this every 3-5 seconds (bell, visitor widgets). Run it at most once every 10 seconds per company,
  // otherwise the calls pile up behind the assignment lock and the whole chat screen slows down and freezes.
  if (!(await rateLimit(supabase, `sweep-run:${tenantId}`, 1, 10))) return { moved: 0 };
  const now = Date.now();
  let moved = 0;

  // ---- 1) overdue assigned chats
  let q = supabase
    .from("chat_conversations").select("*")
    .eq("tenant_id", tenantId).eq("status", "assigned").is("ended_at", null).is("last_agent_message_at", null)
    .not("assigned_to", "is", null)
    .lt("assigned_at", new Date(now - cfg.seconds * 1000).toISOString())
    .limit(limit);
  if (conversationId) q = q.eq("id", conversationId);
  const { data: overdue } = await q;

  for (const c of overdue || []) {
    const old = c.assigned_to;
    const tc = Number(c.transfer_count) || 0;
    const exclude = [old, c.transferred_from].filter(Boolean);
    if (tc >= MAX_TRANSFERS) continue; // stays with this agent, shown as overdue
    // Try to move each chat at most once every 30 seconds. Without this, a chat nobody else can take was taken
    // away from its agent and given back every few seconds, so it kept vanishing from the agent's list and count.
    if (!(await rateLimit(supabase, `sweep-move:${c.id}`, 1, 60))) continue;

    // Claim it: only one caller can win this update, so a chat is never moved twice.
    const claim = await supabase
      .from("chat_conversations")
      .update({ assigned_to: null, status: "waiting", assigned_at: null, transferred_from: old, transfer_count: tc + 1 })
      .eq("id", c.id).eq("assigned_to", old).eq("status", "assigned")
      .select("id");
    if (claim.error || !claim.data?.length) continue;

    let picked = null;
    try {
      picked = (await assignConversation(supabase, { tenantId, projectId: cfg.projectId, conversationId: c.id, exclude })).agent;
    } catch { /* handled below */ }

    if (picked) {
      moved += 1;
      await note(supabase, tenantId, c.id, `No reply within ${cfg.seconds} seconds. Moved to ${picked.name}.`);
      await pushToAgent(supabase, picked.id, { title: `New chat: ${c.visitor_name || "Visitor"}`, body: "A chat was moved to you. Tap to open.", tag: `chat-${c.id}` });
    } else {
      // Nobody else is free: give it back to the same agent and mark it overdue (once).
      await supabase.from("chat_conversations")
        .update({ assigned_to: old, status: "assigned", assigned_at: c.assigned_at, transferred_from: c.transferred_from || null, transfer_count: tc })
        .eq("id", c.id).is("assigned_to", null).eq("status", "waiting");
      const { data: msgs } = await fetchChatMessages(supabase, c.id, { limit: 60 });
      if (!(msgs || []).some((m) => m.sender_type === "system" && /^Reply overdue/i.test(m.body))) {
        await note(supabase, tenantId, c.id, `Reply overdue. No other agent is free, so the chat stays with the same agent.`);
      }
    }
  }

  // ---- 2) waiting chats with nobody assigned yet
  if (!conversationId) {
    const { data: waiting } = await supabase
      .from("chat_conversations").select("id, visitor_name, created_at, started_at, transferred_from")
      .eq("tenant_id", tenantId).eq("status", "waiting").is("ended_at", null).is("assigned_to", null)
      .gt("created_at", new Date(now - WAITING_MAX_AGE_MS).toISOString())
      .order("created_at", { ascending: true }).limit(3);
    for (const w of waiting || []) {
      let picked = null;
      try {
        picked = (await assignConversation(supabase, { tenantId, projectId: cfg.projectId, conversationId: w.id, exclude: [w.transferred_from].filter(Boolean) })).agent;
      } catch { /* none free */ }
      if (!picked) break; // nobody free: stop trying for the rest too
      moved += 1;
      await note(supabase, tenantId, w.id, `Assigned to ${picked.name}.`);
      await pushToAgent(supabase, picked.id, { title: `New chat: ${w.visitor_name || "Visitor"}`, body: "A website visitor wants to talk. Tap to open.", tag: `chat-${w.id}` });
    }
  }
  return { moved };
}

/** True when this chat is waiting for its first reply longer than the timeout. */
export function isOverdue(c, seconds, now = Date.now()) {
  return c?.status === "assigned" && !c.ended_at && !c.last_agent_message_at && c.assigned_at && now - ts(c.assigned_at) > seconds * 1000;
}
