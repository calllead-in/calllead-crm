// Chat message storage that tolerates older table layouts (Step 6 fix). Server only.
import { rejectedColumn } from "@/lib/chatAgent.server";

const BODY_ALTERNATES = ["message", "content", "text"];

/** One shape for a message row, whatever the column names are. */
export function normalizeMessage(m) {
  if (!m) return null;
  return {
    id: m.id,
    sender_type: String(m.sender_type ?? m.sender ?? m.role ?? m.author_type ?? "system").toLowerCase(),
    sender_id: m.sender_id ?? m.user_id ?? null,
    body: String(m.body ?? m.message ?? m.content ?? m.text ?? ""),
    created_at: m.created_at ?? m.sent_at ?? null,
  };
}

/** Saves a message. Drops columns this database does not have and tries other names for the text column. */
export async function insertChatMessage(supabase, { tenant_id, conversation_id, sender_type, sender_id, body }) {
  const row = { tenant_id, conversation_id, sender_type, body };
  if (sender_id) row.sender_id = sender_id;
  let bodyKey = "body";
  let alt = 0;
  let res = null;
  for (let i = 0; i < 10; i += 1) {
    res = await supabase.from("chat_messages").insert(row).select("*").single();
    if (!res.error) return { data: normalizeMessage(res.data) };
    const col = rejectedColumn(res.error);
    if (!col || !(col in row) || col === "conversation_id") break;
    if (col === bodyKey && alt < BODY_ALTERNATES.length) {
      const v = row[bodyKey];
      delete row[bodyKey];
      bodyKey = BODY_ALTERNATES[alt++];
      row[bodyKey] = v;
      continue;
    }
    delete row[col];
  }
  return { error: res?.error || { message: "insert failed" } };
}

/** Messages of one chat, oldest first. `after` (timestamp) keeps only messages at or after it. */
export async function fetchChatMessages(supabase, conversationId, { after = null, limit = 300 } = {}) {
  const hasAfter = after && !Number.isNaN(Date.parse(after));
  const attempts = [
    { order: true, after: hasAfter },
    { order: true, after: false },
    { order: false, after: false },
  ];
  let last = null;
  for (const a of attempts) {
    let q = supabase.from("chat_messages").select("*").eq("conversation_id", conversationId).limit(limit);
    if (a.after) q = q.gte("created_at", after);
    if (a.order) q = q.order("created_at", { ascending: true });
    const res = await q;
    if (!res.error) {
      let rows = (res.data || []).map(normalizeMessage);
      if (hasAfter && !a.after) rows = rows.filter((m) => !m.created_at || m.created_at >= after);
      return { data: rows };
    }
    last = res.error;
  }
  return { error: last };
}
