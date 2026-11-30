import { NextRequest, NextResponse } from "next/server";
import { DegreeQueryError, getRolesForDegree } from "@/lib/catalog-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const degree = (sp.get("degree") ?? sp.get("code") ?? "").trim();
  const specialization = sp.get("specialization") ?? sp.get("branch") ?? "";
  const status = (sp.get("status") ?? "Completed").trim() || "Completed";

  if (!degree) {
    return NextResponse.json(
      { detail: "Missing required query parameter: degree." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(getRolesForDegree(degree, specialization, status));
  } catch (err) {
    if (err instanceof DegreeQueryError) {
      return NextResponse.json({ detail: err.message }, { status: 400 });
    }
    console.error("GET /api/roles-for-degree failed:", err);
    return NextResponse.json(
      { detail: "Could not compute roles for degree." },
      { status: 500 },
    );
  }
}
