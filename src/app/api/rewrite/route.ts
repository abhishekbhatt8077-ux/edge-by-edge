import { NextResponse } from "next/server";
import { decodeBattle } from "@/lib/codec";
import { readSite, ScrapeError } from "@/lib/scrape";
import { aiRewrite, rewriteAvailable, type Rewrite } from "@/lib/rewrite";

export const runtime = "nodejs";
export const maxDuration = 60;

// 6 rewrites per minute per IP
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 6;
}

// same brand + rival in the last 30 minutes returns the same rewrite (saves the free AI quota)
const cache = new Map<string, { at: number; rewrite: Rewrite }>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "easy. too many rewrites in a minute. try again shortly." }, { status: 429 });
  if (!rewriteAvailable()) return NextResponse.json({ error: "the ai writer is switched off right now." }, { status: 503 });

  let body: { code?: string; side?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const battle = body.code ? decodeBattle(body.code) : null;
  const side = body.side === "b" ? "b" : body.side === "a" ? "a" : null;
  if (!battle || !side) return NextResponse.json({ error: "that fight link looks broken." }, { status: 400 });

  const me = battle[side];
  const rival = battle[side === "a" ? "b" : "a"];
  const key = `${me.domain}|${rival.domain}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return NextResponse.json({ rewrite: hit.rewrite, cached: true });

  try {
    const site = await readSite(me.domain);
    // keep the fighter's own page and name (a sub-brand like swiggy.com/instamart, not the parent homepage)
    site.domain = me.domain;
    site.name = me.name;
    const rewrite = await aiRewrite(site, { weakness: me.weakness, rivalName: rival.name, rivalMove: rival.move });
    cache.set(key, { at: Date.now(), rewrite });
    return NextResponse.json({ rewrite });
  } catch (e) {
    if (e instanceof ScrapeError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("rewrite failed", e);
    return NextResponse.json({ error: "the ai writer is busy. try again in a minute." }, { status: 502 });
  }
}
