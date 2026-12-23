import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { agentChatState } from "@/lib/chatRouting.server";

export const dynamic = "force-dynamic";

// Called every ~25 seconds while an agent is switched ON. It proves the browser is still open (even in a background tab)
// and does NOT refresh the login session, so the normal idle sign-out still works.
export async function POST(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
  }
  const profile = caller.profile;
  const st = await agentChatState(supabase, profile);
  if (st.switched_on && !st.eligible) {
    // Removed from the campaign, role changed, or chat turned off: stop receiving chats.
    await supabase.from("chat_agent_presence").update({ is_available: false }).eq("user_id", profile.id);
    return NextResponse.json({ ok: true, ...st, available: false, switched_on: false });
  }
  if (st.switched_on) {
    await supabase.from("chat_agent_presence").update({ last_seen_at: new Date().toISOString() }).eq("user_id", profile.id).eq("is_available", true);
  }
  return NextResponse.json({ ok: true, ...st, available: Boolean(st.switched_on && st.eligible) });
}
 
