import { NextResponse } from "next/server";
import { getBridgeStatus } from "@/lib/python-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    runtime: "nextjs",
    pythonBridge: getBridgeStatus(),
  });
}
