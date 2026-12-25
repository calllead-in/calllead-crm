import { clientIp, memoryLimit, tooManyRequests } from "@/lib/rateLimit";
import { withTiming } from "@/lib/timing";
import { callInputError } from "@/lib/validate";
import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { flagOn, verifySignedWebhook } from "@/lib/webhookGuard";
import { normalizeCallDirection, normalizeCallStatus } from "@/lib/callClassification";

export const dynamic = "force-dynamic";

function verifyWebhookSecret(req, expectedSecret) {
  const secret = String(expectedSecret || "").trim();
  if (!secret) {
    return { ok: false, status: 503, error: "Webhook secret is not configured." };
  }

  const provided = String(
    req.headers.get("x-calllead-secret") ||
      req.headers.get("x-smartcall-secret") || // old header name, still accepted
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      ""
  ).trim();

  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(secret, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return { ok: false, status: 401, error: "Invalid webhook secret" };
  }

  if (!crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, status: 401, error: "Invalid webhook secret" };
  }

  return { ok: true };
}

async function handlePost(req) {
  if (!memoryLimit(`calls-webhook:${clientIp(req)}`, 600, 60)) return tooManyRequests(60);
  try {
    const secret = process.env.CALLLEAD_WEBHOOK_SECRET || process.env.SMARTCALL_WEBHOOK_SECRET; // old name, still accepted
    const signed = flagOn("CALLS_WEBHOOK_REQUIRE_SIGNATURE");
    const rawBody = await req.text().catch(() => "");
    if (rawBody.length > 256 * 1024) {
      return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    }
    let body = {};
    try {
      body = JSON.parse(rawBody) || {};
    } catch {
      /* invalid JSON is rejected by the required-field check below */
    }

    // A tenant key, HMAC(secret, tenant_id), works for that tenant only.
    const allowShared = String(process.env.CALLS_WEBHOOK_ALLOW_SHARED || "").trim().toLowerCase() !== "false";
    const claimedTenant = String(body.tenant_id || "").trim().toLowerCase();
    const tenantKey = secret && claimedTenant ? crypto.createHmac("sha256", secret).update(claimedTenant).digest("hex") : "";
    let authCheck;
    if (signed) {
      const signingKey = allowShared ? secret : tenantKey;
      authCheck = await verifySignedWebhook(req, rawBody, signingKey, getServiceSupabase(), "calls");
      // While shared secrets are allowed, a tenant-key signature must work too.
      if (authCheck.status === 401 && allowShared && tenantKey) {
        authCheck = await verifySignedWebhook(req, rawBody, tenantKey, getServiceSupabase(), "calls");
      }
    } else {
      authCheck = verifyWebhookSecret(req, allowShared ? secret : tenantKey);
      if (!authCheck.ok && allowShared && tenantKey && verifyWebhookSecret(req, tenantKey).ok) authCheck = { ok: true };
      if (!authCheck.ok && secret) authCheck = { ok: false, status: 401, error: "Invalid webhook secret" };
    }
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const invalid = callInputError(body);
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
    const tenantId = String(body.tenant_id || "").trim();
    const phone = String(body.phone || body.customer_number || "").trim();

    if (!tenantId || !phone) {
      return NextResponse.json(
        { error: "tenant_id and phone (or customer_number) are required" },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    const { data: tenantRow, error: tenantErr } = await supabase
      .from("tenants")
      .select("id")
      .eq("id", tenantId)
      .maybeSingle();

    if (tenantErr || !tenantRow) {
      return NextResponse.json(
        { error: "Invalid or unknown tenant_id" },
        { status: 400 }
      );
    }

    let verifiedProjectId = null;
    if (body.project_id) {
      const reqProjId = String(body.project_id).trim();
      const { data: projRow } = await supabase
        .from("projects")
        .select("id, tenant_id")
        .eq("id", reqProjId)
        .maybeSingle();

      if (!projRow || String(projRow.tenant_id || "") !== tenantId) {
        return NextResponse.json(
          { error: "project_id does not belong to the specified tenant_id" },
          { status: 400 }
        );
      }
      verifiedProjectId = projRow.id;
    }

    let verifiedLeadId = null;
    if (body.lead_id) {
      const reqLeadId = String(body.lead_id).trim();
      const { data: leadRow } = await supabase
        .from("leads")
        .select("id, tenant_id, project_id")
        .eq("id", reqLeadId)
        .maybeSingle();

      if (!leadRow || String(leadRow.tenant_id || "") !== tenantId) {
        return NextResponse.json(
          { error: "lead_id does not belong to the specified tenant_id" },
          { status: 400 }
        );
      }
      if (
        verifiedProjectId &&
        leadRow.project_id &&
        String(leadRow.project_id) !== String(verifiedProjectId)
      ) {
        return NextResponse.json(
          { error: "lead_id does not belong to the specified project_id" },
          { status: 400 }
        );
      }
      verifiedLeadId = leadRow.id;
      if (!verifiedProjectId && leadRow.project_id) {
        verifiedProjectId = leadRow.project_id;
      }
    }

    let verifiedAgentId = null;
    if (body.agent_id) {
      const reqAgentId = String(body.agent_id).trim();
      const { data: agentRow } = await supabase
        .from("profiles")
        .select("id, tenant_id")
        .eq("id", reqAgentId)
        .maybeSingle();

      if (!agentRow || String(agentRow.tenant_id || "") !== tenantId) {
        return NextResponse.json(
          { error: "agent_id does not belong to the specified tenant_id" },
          { status: 400 }
        );
      }
      verifiedAgentId = agentRow.id;
    }

    const durationSeconds = Math.max(
      0,
      Number(body.duration_seconds ?? body.duration ?? 0)
    );
    const status = String(body.status || body.event || "completed").trim();
    const disposition = body.disposition ? String(body.disposition).trim() : null;

    const externalId = body.call_id || body.external_call_id || null;
    if (externalId) {
      // An identical re-delivery returns the stored row instead of inserting again.
      let dup = supabase
        .from("call_logs")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("provider", "smartcall")
        .eq("external_call_id", String(externalId))
        .eq("status", status)
        .eq("duration_seconds", Math.round(durationSeconds));
      dup = disposition ? dup.eq("disposition", disposition) : dup.is("disposition", null);
      const { data: existing } = await dup.limit(1);
      if (existing?.length) return NextResponse.json({ ok: true, call: existing[0], duplicate: true });
    }

    const { data: created, error } = await supabase
      .from("call_logs")
      .insert({
        tenant_id: tenantId,
        project_id: verifiedProjectId,
        lead_id: verifiedLeadId,
        agent_id: verifiedAgentId,
        phone,
        provider: "smartcall",
        external_call_id: externalId,
        status,
        direction: /^(in|inbound|incoming)/i.test(String(body.direction || "")) ? "inbound" : "outbound",
        call_direction: normalizeCallDirection({ call_direction: body.call_direction, direction: body.direction }),
        call_status: normalizeCallStatus({ call_status: body.call_status, status, duration_seconds: durationSeconds }),
        disposition,
        notes: body.notes || body.recording_url || null,
        custom_fields:
          body.custom_fields && typeof body.custom_fields === "object"
            ? body.custom_fields
            : {},
        duration_seconds: durationSeconds,
        started_at: body.started_at || new Date().toISOString(),
        ended_at: body.ended_at || new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: safeMsg(error) }, { status: 400 });
    }

    if (verifiedLeadId) {
      const patch = { last_called_at: new Date().toISOString() };
      if (disposition) patch.disposition = disposition;
      await supabase
        .from("leads")
        .update(patch)
        .eq("id", verifiedLeadId)
        .eq("tenant_id", tenantId);
    }

    return NextResponse.json({ ok: true, call: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err) }, { status: 500 });
  }
}

export const POST = withTiming("calls/webhook", handlePost);
