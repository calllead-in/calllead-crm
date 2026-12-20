// Android push for website chat (Step 7). Server only. Never throws: a failed push must not break a chat.
import { isFcmConfigured, sendAndroidNotice } from "@/lib/fcmPush";

/** Sends a push to the agent's most recently used linked phone. Returns { sent, reason }. */
export async function pushToAgent(supabase, userId, { title, body, tag }) {
  try {
    if (!userId) return { sent: false, reason: "no_agent" };
    if (!isFcmConfigured()) return { sent: false, reason: "not_configured" };
    const { data: devices } = await supabase
      .from("mobile_devices")
      .select("id, fcm_token, last_used_at")
      .eq("user_id", String(userId))
      .is("revoked_at", null)
      .not("fcm_token", "is", null)
      .order("last_used_at", { ascending: false, nullsFirst: false })
      .limit(1);
    const device = devices?.[0];
    if (!device?.fcm_token) return { sent: false, reason: "no_phone" };
    const r = await sendAndroidNotice({ fcmToken: device.fcm_token, title, body, tag });
    if (!r.ok) {
      if (r.unregistered) await supabase.from("mobile_devices").update({ fcm_token: null }).eq("id", device.id);
      console.warn("[chat push] failed:", r.status || "", r.error || "");
      return { sent: false, reason: r.error || "failed" };
    }
    return { sent: true };
  } catch (e) {
    console.warn("[chat push] error:", e?.message || e);
    return { sent: false, reason: "error" };
  }
}
