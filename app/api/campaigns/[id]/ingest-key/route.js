import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const LOOSE_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Only company admins (and the platform super admin) may see a campaign's API key.
const KEY_ROLES = new Set(["super_admin", "tenant_admin", "admin"]);

function noStore(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

// GET /api/campaigns/<id>/ingest-key
// Returns the API key for ONE campaign. The key is calculated from the server secret
// CAMPAIGN_INGEST_SECRET and the campaign id (same formula the ingest route checks),
// so nothing is stored in the database and the key works for this campaign only.
export async function GET(req, context) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) {
      return noStore({ error: "Supabase server client not configured." }, 500);
    }

    const params = await context?.params;
    const projectId = String(params?.id || "").trim();
    if (!LOOSE_UUID_REGEX.test(projectId)) {
      return noStore({ error: "Invalid campaign/project ID." }, 400);
    }

    const caller = await getCallerProfile(req, supabase);
    if (caller.error || !caller.profile) {
      return noStore({ error: caller.error || "Unauthorized" }, caller.status || 401);
    }
    const role = String(caller.profile.role || "").trim().toLowerCase();
    if (!KEY_ROLES.has(role)) {
      return noStore({ error: "Forbidden: only company admins can view the API key." }, 403);
    }

    const secret = String(process.env.CAMPAIGN_INGEST_SECRET || "").trim();
    if (!secret) {
      return noStore(
        {
          error:
            "API keys are not set up on this server yet. The platform owner must set CAMPAIGN_INGEST_SECRET.",
        },
        503
      );
    }

    const { data: project, error: projErr } = await supabase
      .from("projects")
      .select("id, tenant_id")
      .eq("id", projectId)
      .maybeSingle();
    if (projErr) return noStore({ error: "Unable to load campaign." }, 400);
    if (!project) return noStore({ error: "Campaign/project not found." }, 404);

    if (role !== "super_admin") {
      const callerTenant = String(caller.profile.tenant_id || "");
      const projectTenant = String(project.tenant_id || "");
      if (!callerTenant || !projectTenant || callerTenant !== projectTenant) {
        return noStore({ error: "Forbidden: campaign belongs to another tenant." }, 403);
      }
    }

    const key = crypto
      .createHmac("sha256", secret)
      .update(projectId.toLowerCase())
      .digest("hex");

    const baseUrl = String(
      process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || ""
    )
      .trim()
      .replace(/\/$/, "");

    return noStore({ key, base_url: baseUrl });
  } catch (err) {
    return noStore({ error: safeMsg(err, "Failed to load API key.") }, 500);
  }
}
