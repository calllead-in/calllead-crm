import { NextResponse } from "next/server";

/** null when the caller may use this campaign; otherwise a 403 response. */
export async function denyForeignCampaign(supabase, profile, projectId) {
  if (String(profile?.role || "").toLowerCase() === "super_admin") return null;
  const { data } = await supabase.from("projects").select("tenant_id").eq("id", projectId).maybeSingle();
  if (data?.tenant_id && String(data.tenant_id) === String(profile?.tenant_id || "")) return null;
  return NextResponse.json({ error: "Forbidden." }, { status: 403 });
}
