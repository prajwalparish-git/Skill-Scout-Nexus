import { NextResponse } from "next/server";
import { getCatalogPayload } from "@/lib/catalog-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(getCatalogPayload());
  } catch (err) {
    console.error("GET /api/catalog failed:", err);
    return NextResponse.json({ detail: "Could not load catalog." }, { status: 500 });
  }
}
