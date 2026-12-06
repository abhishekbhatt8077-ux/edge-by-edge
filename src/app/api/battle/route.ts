import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { ScrapeError } from "@/lib/scrape";
import { looksLikeLink, suggestPages } from "@/lib/resolve";
import { redditBuzz } from "@/lib/reddit";
import { aiAvailable, aiJudge, quickJudge, rivalCheck, type RivalVerdict } from "@/lib/judge";
import { encodeBattle } from "@/lib/codec";
import { buildQuickReport } from "@/lib/report";
import { record } from "@/lib/store";
import { NeedsInfoError, cleanNotes, researchBrand } from "@/lib/research/engine";
import type { Battle, BrandResearch, SourceStep } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60; // blocked sites take extra public-source lookups

// light abuse protection: 8 fights per minute per IP (per server instance)
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 8;
}

// same pair in the last 30 minutes returns the same fight (and costs nothing)
type Cached = { at: number; battle: Battle; research: { a: BrandResearch; b: BrandResearch } };
const cache = new Map<string, Cached>();
const rivalCache = new Map<string, { at: number; verdict: RivalVerdict }>();

type Body = { a?: string; b?: string; ref?: string; visitor?: string; fresh?: boolean; notes?: { a?: string; b?: string }; stream?: boolean };
type Emit = (e: Record<string, unknown>) => void;

/** a failure with the status and json the page should get */
class Fail extends Error {
  constructor(
    public status: number,
    public body: Record<string, unknown>,
  ) {
    super(String(body.error));
  }
}

async function fight(body: Body, emit: Emit) {
  const a = String(body.a || "").trim().slice(0, 200);
  const b = String(body.b || "").trim().slice(0, 200);
  if (!a || !b) throw new Fail(400, { error: "type both brands first" });
  const notes = { a: cleanNotes(body.notes?.a), b: cleanNotes(body.notes?.b) };
  const started = Date.now();
  const step = (side: "a" | "b" | "both") => (s: SourceStep) => emit({ t: "step", side, ...s });

  // one AI call reads both names together, so "instamart vs zepto" resolves to the two quick-commerce brands
  const hints = await suggestPages([a, b].filter((x) => !looksLikeLink(x)));
  const research = async (side: "a" | "b", typed: string) => {
    try {
      return await researchBrand(typed, hints, { notes: notes[side], onStep: step(side) });
    } catch (e) {
      if (e instanceof NeedsInfoError) throw new Fail(422, { error: e.message, needs: side, brand: e.brand, missing: e.missing });
      if (e instanceof ScrapeError) throw new Fail(422, { error: e.message, side });
      throw e;
    }
  };
  // both corners are researched at the same time; the first real failure is reported
  const [ra, rb] = await Promise.all([research("a", a), research("b", b)]);
  const da = ra.site;
  const db = rb.site;

  // same company page twice (apple vs apple.com/in) is not a fight; a sub-brand on its own path (swiggy.com/instamart) still counts as itself
  const [ha, pathA = ""] = da.domain.split("/");
  const [hb, pathB = ""] = db.domain.split("/");
  const locale = (p: string) => /^[a-z]{2}(-[a-z]{2})?$/.test(p);
  if (ha === hb && (pathA === pathB || !pathA || !pathB || locale(pathA) || locale(pathB))) throw new Fail(400, { error: "a brand can't fight itself. pick a rival." });

  // what real people say (only when the official reddit api is connected)
  const [pa, pb] = await Promise.all([redditBuzz(da.name, da.domain), redditBuzz(db.name, db.domain)]);
  if (pa) da.reddit = pa;
  if (pb) db.reddit = pb;

  const noteKey = notes.a || notes.b ? createHash("sha1").update(`${notes.a}|${notes.b}`).digest("hex").slice(0, 10) : "";
  const key = `${da.domain}|${db.domain}|${noteKey}`;
  const hit = cache.get(key);
  // a rematch asks the judge again instead of replaying the cached verdict
  let cached = !body.fresh && hit && Date.now() - hit.at < 30 * 60_000 ? hit : null;
  if (!cached) {
    // only real competitors fight: youtube vs upgrad would give a meaningless result
    emit({ t: "step", side: "both", id: "rivals", label: "checking they really compete", status: "running" });
    const pair = [da.domain, db.domain].sort().join("|");
    const seen = rivalCache.get(pair);
    const verdict = seen && Date.now() - seen.at < 6 * 60 * 60_000 ? seen.verdict : await rivalCheck(da, db);
    if (verdict) rivalCache.set(pair, { at: Date.now(), verdict });
    if (verdict && !verdict.rivals) {
      emit({ t: "step", side: "both", id: "rivals", label: "checking they really compete", status: "failed", note: "not rivals" });
      const what = (d: typeof da, c: string) => `${d.name} (${[d.domain, c].filter(Boolean).join(", ")})`;
      throw new Fail(422, {
        error: `${what(da, verdict.aCategory)} and ${what(db, verdict.bCategory)} aren't rivals, so the fight wouldn't mean much. pick a brand that competes with ${da.name}${ra.fromName || rb.fromName ? ", or if we picked the wrong website, paste the right link" : ""}.`,
        notRivals: true,
        suggest: verdict.suggestions,
      });
    }
    emit({ t: "step", side: "both", id: "rivals", label: "checking they really compete", status: verdict ? "ok" : "skipped", note: verdict ? `${verdict.aCategory} vs ${verdict.bCategory}` : "check unavailable, fight allowed" });

    emit({ t: "step", side: "both", id: "judge", label: "scoring five edges", status: "running" });
    let battle: Battle;
    if (aiAvailable()) {
      try {
        battle = await aiJudge(da, db);
      } catch (e) {
        console.error("ai judge failed, using quick judge", e);
        battle = quickJudge(da, db);
      }
    } else {
      battle = quickJudge(da, db);
    }
    if (!battle.report) battle.report = buildQuickReport(battle, da, db);
    // real handles from each homepage and real reddit threads, shown as links in the report
    battle.report.a.socials = da.socials || [];
    battle.report.b.socials = db.socials || [];
    if (da.reddit) battle.report.a.reddit = da.reddit;
    if (db.reddit) battle.report.b.reddit = db.reddit;
    emit({ t: "step", side: "both", id: "judge", label: "scoring five edges", status: "ok", note: battle.judge === "ai" ? "judged by ai" : "judged by the rule-based scorer" });
    cached = { at: Date.now(), battle, research: { a: ra.research, b: rb.research } };
    cache.set(key, cached);
  } else {
    emit({ t: "step", side: "both", id: "judge", label: "scoring five edges", status: "ok", note: "same fight in the last 30 minutes, reused" });
  }

  const code = encodeBattle(cached.battle);
  await record({ type: "result", ref: body.ref || null, visitor: body.visitor || null, meta: `${da.domain} vs ${db.domain}` }).catch((e) => console.error("record failed", e));
  return {
    battle: cached.battle,
    code,
    research: cached.research,
    ms: Date.now() - started,
    resolved: { a: { typed: ra.typed, domain: da.domain, fromName: ra.fromName }, b: { typed: rb.typed, domain: db.domain, fromName: rb.fromName } },
  };
}

function failOf(e: unknown): Fail {
  if (e instanceof Fail) return e;
  console.error(e);
  return new Fail(500, { error: "the toaster jammed. try again." });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "easy, champ. too many fights in a minute. try again shortly." }, { status: 429 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  // the page asks for a stream of real progress events (one json object per line)
  if (body.stream) {
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(ctrl) {
        const send: Emit = (o) => {
          try {
            ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
          } catch {
            // the visitor left; keep going quietly so the cache still fills
          }
        };
        try {
          send({ t: "done", ...(await fight(body, send)) });
        } catch (e) {
          const f = failOf(e);
          send({ t: "error", status: f.status, ...f.body });
        } finally {
          try {
            ctrl.close();
          } catch {}
        }
      },
    });
    return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }

  try {
    return NextResponse.json(await fight(body, () => {}));
  } catch (e) {
    const f = failOf(e);
    return NextResponse.json(f.body, { status: f.status });
  }
}
