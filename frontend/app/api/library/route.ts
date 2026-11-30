import { NextResponse } from "next/server";
import { getLibraryPayload } from "@/lib/catalog-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(getLibraryPayload());
  } catch (err) {
    console.error("GET /api/library failed:", err);
    return NextResponse.json({ detail: "Could not load study library." }, { status: 500 });
  }
}
