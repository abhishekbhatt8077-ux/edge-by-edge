import { NextResponse } from "next/server";
import { EVENT_TYPES, record, type EventType } from "@/lib/store";
import { ipOf, overLimit } from "@/lib/limit";

export const runtime = "nodejs";

// Only client-side actions can be reported here. Results and waitlist clicks
// are recorded server-side where they happen, so they can't be inflated from here.
const CLIENT_EVENTS: EventType[] = ["share_whatsapp", "share_linkedin", "share_copy", "share_native", "share_download", "fight_back", "referral_open", "toy_open", "game_start", "challenge_created", "challenge_open", "rematch"];

export async function POST(req: Request) {
  let body: { type?: string; ref?: string; meta?: string; visitor?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const type = body.type as EventType;
  if (!EVENT_TYPES.includes(type) || !CLIENT_EVENTS.includes(type)) return NextResponse.json({ ok: false }, { status: 400 });
  // a real visitor shares a few times at most; anything beyond this is someone inflating the counter
  if (overLimit(`track:${ipOf(req)}`, 10) || overLimit(`track:${ipOf(req)}:${type}`, 4)) return NextResponse.json({ ok: false, limited: true }, { status: 429 });
  try {
    await record({ type, ref: body.ref || null, visitor: body.visitor || null, meta: body.meta || null });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
