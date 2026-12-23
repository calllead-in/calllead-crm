import crypto from "crypto";
import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { rateLimit, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

// The file's first bytes tell what it really is. The browser-supplied type can be faked.
function sniffMime(buf) {
  if (buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return "application/pdf"; // %PDF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return "";
}

export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    if (caller.error) {
      return NextResponse.json(
        { error: caller.error },
        { status: caller.status || 401 }
      );
    }

    if (!(await rateLimit(supabase, `proof:${caller.profile.id}`, 20, 600))) return tooManyRequests(600);

    const formData = await req.formData().catch(() => null);
    const file = formData?.get("file");
    const requestedTenantId = String(formData?.get("tenant_id") || "").trim();

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { error: "Please attach a payment screenshot (PNG/JPG/WEBP) or NEFT PDF." },
        { status: 400 }
      );
    }

    const mimeType = String(file.type || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WEBP images or PDF files are allowed." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 8 MB." },
        { status: 400 }
      );
    }

    const realMime = sniffMime(buffer);
    if (!realMime || realMime !== mimeType) {
      return NextResponse.json(
        { error: "This file is not a valid JPG, PNG, WEBP or PDF." },
        { status: 400 }
      );
    }

    const role = String(caller.profile.role || "").trim().toLowerCase();
    const isGlobalBillingOrSuper =
      role === "super_admin" ||
      ((role === "billing" || role === "billing_admin") && !caller.profile.tenant_id);

    const tenantFolder = isGlobalBillingOrSuper
      ? requestedTenantId || caller.profile.tenant_id || ""
      : String(caller.profile.tenant_id || "").trim();

    if (!tenantFolder) {
      return NextResponse.json(
        { error: "A valid tenant context is required to upload payment proof." },
        { status: 400 }
      );
    }

    const safeName = String(file.name || "payment-proof")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);
    const storagePath = `${tenantFolder}/${crypto.randomUUID()}.${mimeType === "application/pdf" ? "pdf" : mimeType.split("/")[1]}`;

    const { error: uploadErr } = await supabase.storage
      .from("payment-proofs")
      .upload(storagePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: safeMsg(uploadErr, "Failed to upload payment proof.") },
        { status: 400 }
      );
    }

    const { data: signed } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrl(storagePath, 60 * 60 * 24);

    return NextResponse.json(
      {
        ok: true,
        tenant_id: tenantFolder,
        proof_path: storagePath,
        proof_name: file.name || safeName,
        proof_type: mimeType,
        proof_url: signed?.signedUrl || "",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeMsg(err, "Failed to upload proof file.") },
      { status: 500 }
    );
  }
}
