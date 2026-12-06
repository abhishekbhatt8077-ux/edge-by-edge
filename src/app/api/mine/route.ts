import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// "did anyone take my challenge?" counts for one anonymous player id, nothing else
export async function GET(req: Request) {
  const v = new URL(req.url).searchParams.get("v")?.slice(0, 40) || "";
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^[a-z0-9]{4,40}$/i.test(v) || !url || !key) return NextResponse.json({ opened: 0, played: 0, available: !!url });
  const res = await fetch(`${url}/rest/v1/rpc/referral_status`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ rid: v }),
    cache: "no-store",
  });
  if (!res.ok) return NextResponse.json({ opened: 0, played: 0, available: false }, { status: 502 });
  return NextResponse.json({ ...(await res.json()), available: true }, { headers: { "cache-control": "no-store" } });
}
