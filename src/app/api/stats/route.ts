import { NextResponse } from "next/server";
import { counts } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await counts(), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("stats failed", e);
    return NextResponse.json({ error: "counter unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
