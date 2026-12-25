import { NextResponse } from "next/server";
import { isGlobalStaffProfile } from "@/lib/accessControl";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 403 when any of the ids is a record owned by another tenant, else null.
 * Platform staff pass. Unknown ids pass (the caller's own lookups handle those).
 */
export async function denyForeignRecords(supabase, profile, table, ids) {
  if (String(profile?.role || "").toLowerCase() === "super_admin" || isGlobalStaffProfile(profile)) return null;
  const list = [...new Set((ids || []).map((v) => String(v || "").trim()).filter((v) => UUID_RE.test(v)))];
  for (let i = 0; i < list.length; i += 200) {
    const { data, error } = await supabase.from(table).select("tenant_id").in("id", list.slice(i, i + 200));
    if (error) return NextResponse.json({ error: "Could not verify access. Please try again." }, { status: 500 });
    if ((data || []).some((r) => r.tenant_id && String(r.tenant_id) !== String(profile?.tenant_id || ""))) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
  }
  return null;
}

/** null when the caller may use this campaign; otherwise a 403 response. */
export async function denyForeignCampaign(supabase, profile, projectId) {
  if (String(profile?.role || "").toLowerCase() === "super_admin") return null;
  const { data } = await supabase.from("projects").select("tenant_id").eq("id", projectId).maybeSingle();
  if (data?.tenant_id && String(data.tenant_id) === String(profile?.tenant_id || "")) return null;
  return NextResponse.json({ error: "Forbidden." }, { status: 403 });
}
