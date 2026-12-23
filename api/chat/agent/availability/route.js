import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { agentChatState, setAgentAvailability } from "@/lib/chatRouting.server";

export const dynamic = "force-dynamic";

async function who(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  return { supabase, profile: caller.profile };
}

// The agent's own "Available for chat" state.
export async function GET(req) {
  const w = await who(req);
  if (w.error) return w.error;
  return NextResponse.json({ ok: true, ...(await agentChatState(w.supabase, w.profile)) });
}

// Switch on or off. Only people who may take chats (allowed role + member of the chat campaign) can switch on.
export async function POST(req) {
  const w = await who(req);
  if (w.error) return w.error;
  const body = await req.json().catch(() => ({}));
  const on = body.available === true;
  if (on) {
    const st = await agentChatState(w.supabase, w.profile);
    if (!st.eligible) {
      const why = !st.chat_enabled
        ? "Chat is not switched on for your company."
        : !st.role_ok
        ? "Your role is not set up to take chats."
        : "You are not a member of the Website Chat campaign. Ask your admin to add you.";
      return NextResponse.json({ error: why }, { status: 403 });
    }
  }
  const { error } = await setAgentAvailability(w.supabase, w.profile, on);
  if (error) return NextResponse.json({ error: "Could not update your chat status. Run the Step 5 SQL in Supabase." }, { status: 500 });
  return NextResponse.json({ ok: true, ...(await agentChatState(w.supabase, w.profile)) });
}
