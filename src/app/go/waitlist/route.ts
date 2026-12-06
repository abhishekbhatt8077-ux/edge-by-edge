import { NextResponse } from "next/server";
import { record } from "@/lib/store";
import { waitlistTarget } from "@/lib/site";
import { ipOf, overLimit } from "@/lib/limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Counted server-side, then sent on to jammie's waitlist with the team tag.
// Everyone is always redirected; only the first few clicks a minute per visitor are counted.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ref = u.searchParams.get("ref")?.slice(0, 40) || null;
  const from = u.searchParams.get("from")?.slice(0, 20) || null;
  const visitor = u.searchParams.get("v")?.slice(0, 40) || null;
  if (!overLimit(`waitlist:${ipOf(req)}`, 3)) {
    await record({ type: "waitlist_click", ref: ref === visitor ? null : ref, visitor, meta: from }).catch((e) => console.error("record failed", e));
  }
  return NextResponse.redirect(waitlistTarget(ref), 302);
}
