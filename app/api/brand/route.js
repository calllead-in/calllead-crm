import { NextResponse } from "next/server";
import { getPublicCompany } from "@/lib/companyPublic.server";

// Public and safe: only says where the logo is switched on (website / app / receipt). No company details.
export const dynamic = "force-dynamic";

export async function GET() {
  const c = await getPublicCompany();
  return NextResponse.json(
    { ok: true, logo_places: c.logoPlaces },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } }
  );
}
