import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";

// Shared by the chat admin APIs. Company admins manage chat; super admin may act for a company via tenant_id.
const MANAGE_ROLES = new Set(["tenant_admin", "admin", "super_admin"]);

export async function requireChatAdmin(req, tenantIdFromRequest = "") {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  const role = String(caller.profile.role || "").trim().toLowerCase();
  if (!MANAGE_ROLES.has(role)) {
    return { error: NextResponse.json({ error: "Only the company admin can manage chat." }, { status: 403 }) };
  }
  const tenantId = role === "super_admin" ? tenantIdFromRequest || caller.profile.tenant_id : caller.profile.tenant_id;
  if (!tenantId) return { error: NextResponse.json({ error: "Choose a company first." }, { status: 400 }) };
  return { supabase, caller, tenantId };
}
