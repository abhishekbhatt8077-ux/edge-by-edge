import Anthropic from "@anthropic-ai/sdk";
import { CATEGORIES, EDGES, type Battle, type BrandProfile, type Category, type Fighter, type Report, type Round, type Stats } from "./types";
import { digestText, type SiteDigest } from "./scrape";
import { quickVerdict } from "./report";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/* ---------------- shared helpers ---------------- */

const clamp = (n: number) => Math.max(1, Math.min(10, Math.round(n)));
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

function decide(a: Stats, b: Stats, lines: Partial<Record<Category, string>>): { rounds: Round[]; winner: Battle["winner"]; onPoints: boolean } {
  let wa = 0;
  let wb = 0;
  const rounds = CATEGORIES.map((category) => {
    const d = a[category] - b[category];
    const winner: Round["winner"] = d > 0 ? "a" : d < 0 ? "b" : "tie";
    if (winner === "a") wa++;
    if (winner === "b") wb++;
    return { category, winner, line: lines[category] || "" };
  });
  if (wa !== wb) return { rounds, winner: wa > wb ? "a" : "b", onPoints: false };
  const sum = (s: Stats) => CATEGORIES.reduce((t, c) => t + s[c], 0);
  const d = sum(a) - sum(b);
  return { rounds, winner: d > 0 ? "a" : d < 0 ? "b" : "tie", onPoints: d !== 0 };
}

/* ---------------- quick judge: real rules over the real copy ---------------- */

const DIFF_WORDS = /\b(only|first|without|unlike|never|guarantee|free shipping|award|patented|%|made in|handmade|organic|certified|#1|no\.? ?1|official|since \d{4})\b/i;
const AUDIENCE_WORDS = /\b(for (women|men|kids|moms|mums|parents|runners|athletes|teams|founders|creators|developers|students|pets|dogs|cats|everyone)|you|your)\b/gi;

function words(s: string) {
  return s.toLowerCase().match(/[a-z']+/g) || [];
}

function quickStats(d: SiteDigest): Stats {
  const all = [d.title, d.description, ...d.h1, ...d.h2, ...d.paragraphs].join(" ");
  const w = words(all);
  const hero = d.h1[0] || d.title;
  const heroWords = words(hero).length;
  const nameMentions = (all.toLowerCase().match(new RegExp(d.name.replace(/[^a-z0-9]/g, ""), "g")) || []).length;

  const branding = 3 + (d.title ? 1.5 : 0) + (d.description.length > 60 ? 1.5 : d.description ? 0.5 : 0) + (d.hasOgImage ? 1.5 : 0) + Math.min(2, nameMentions * 0.5);
  const positioning = 3 + (DIFF_WORDS.test(all) ? 2.5 : 0) + (heroWords >= 3 && heroWords <= 12 ? 2 : 0.5) + Math.min(2, d.h2.length * 0.4);
  const tagline = 3 + (heroWords >= 2 && heroWords <= 8 ? 3 : heroWords <= 14 ? 1.5 : 0) + (/[.!?]$/.test(hero) ? 0.5 : 0) + (d.description && d.description.length < 160 ? 1.5 : 0);
  const audHits = (all.match(AUDIENCE_WORDS) || []).length;
  const audience = 3 + Math.min(4, audHits * 0.35) + (d.ctas.length ? 1.5 : 0);
  const diversity = w.length ? new Set(w).size / w.length : 0;
  const creativity = 3 + Math.min(4, diversity * 6) + (d.paragraphs.length >= 3 ? 1 : 0);

  return {
    branding: clamp(branding),
    positioning: clamp(positioning),
    tagline: clamp(tagline),
    audience: clamp(audience),
    creativity: clamp(creativity),
  };
}

const TITLES: Record<Category, string[]> = {
  branding: ["the icon", "the poster child"],
  positioning: ["the sharpshooter", "the strategist"],
  tagline: ["the closer", "the wordsmith"],
  audience: ["the crowd favourite", "the people's champ"],
  creativity: ["the wildcard", "the showman"],
};
const MOVES: Record<Category, string[]> = {
  branding: ["logo slam", "signature look suplex"],
  positioning: ["unfair advantage hook", "why-us jab"],
  tagline: ["one-liner uppercut", "headline haymaker"],
  audience: ["know-your-crowd combo", "you-shaped right hook"],
  creativity: ["plot twist kick", "out-of-nowhere spin"],
};
const WEAK: Record<Category, string> = {
  branding: "a look people forget",
  positioning: "sounds like everyone else",
  tagline: "a headline that needs coffee",
  audience: "no clear crowd",
  creativity: "plays it too safe",
};
const ROAST: Record<Category, string> = {
  branding: "needs a look people actually remember",
  positioning: "sounds a lot like everyone else",
  tagline: "has a headline that needs a coffee",
  audience: "is talking to nobody in particular",
  creativity: "is playing it way too safe",
};
const LINES: Record<Category, (w: string) => string> = {
  branding: (w) => `${w} simply looks the part`,
  positioning: (w) => `${w} finds the sharper angle`,
  tagline: (w) => `${w}'s headline lands clean`,
  audience: (w) => `${w} knows who's watching`,
  creativity: (w) => `${w} pulls a trick from nowhere`,
};

const ranked = (st: Stats) => [...CATEGORIES].sort((x, y) => st[y] - st[x]);
/** lines about technology or our own reading limits, which aren't marketing judgements */
export const TECH = /\b(javascript|js\b|html|seo|index(ing|ed)?|crawl|render(s|ing|ed)?|loads?\b|loading|unreadable|can'?t be read|couldn'?t be read|automated readers?|bots?\b|static (copy|text|html)|homepage that loads|hiding so well|wikipedia|corporate profile|profile notes|search (results?|summar(y|ies))|public (sources?|profiles?)|profile summar(y|ies)|secondary summar(y|ies)|external (sources?|profiles?)|encyclopedic|scripts?\b|snippets?\b|api\b|not read|unread)/i;

function quickFighter(d: SiteDigest, avoidTop?: Category, alt = 0): Fighter & { _top: Category; _low: Category } {
  const stats = quickStats(d);
  const r = ranked(stats);
  const top = r[0] === avoidTop && r[1] ? r[1] : r[0];
  const low = r[r.length - 1];
  return {
    name: cut(d.name, 24),
    domain: d.domain,
    title: TITLES[top][alt],
    stats,
    move: MOVES[top][alt],
    weakness: WEAK[low],
    _top: top,
    _low: low,
  };
}

export function quickJudge(da: SiteDigest, db: SiteDigest): Battle {
  const fa = quickFighter(da);
  const fb = quickFighter(db, fa._top, 1);
  const lowA = fa._low;
  const lowB = fb._low === lowA ? ranked(fb.stats).at(-2)! : fb._low;
  const strip = (f: typeof fa, low: Category): Fighter => ({ name: f.name, domain: f.domain, title: f.title, stats: f.stats, move: f.move, weakness: WEAK[low] });
  const a = strip(fa, lowA);
  const b = strip(fb, lowB);
  const lines: Partial<Record<Category, string>> = {};
  for (const c of CATEGORIES) {
    const d = a.stats[c] - b.stats[c];
    lines[c] = d === 0 ? "both block. nothing lands" : LINES[c](d > 0 ? a.name : b.name);
  }
  const { rounds, winner, onPoints } = decide(a.stats, b.stats, lines);
  const loserLow = winner === "b" ? lowA : lowB;
  const loser = winner === "b" ? a : b;
  return {
    a,
    b,
    rounds,
    winner,
    roast: winner === "tie" ? "two brands, zero knockouts. rematch?" : `${loser.name} ${ROAST[loserLow]}.`,
    fix: winner === "tie" ? "jammie can find the edge that breaks the tie." : `jammie can help ${loser.name} fix ${WEAK[loserLow]}.`,
    judge: "quick",
    onPoints,
  };
}

/* ---------------- ai judge ---------------- */

const statSchema = {
  type: "object",
  additionalProperties: false,
  required: [...CATEGORIES],
  properties: Object.fromEntries(CATEGORIES.map((c) => [c, { type: "integer" }])),
};
const fighterSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "stats", "move", "weakness"],
  properties: {
    title: { type: "string" },
    stats: statSchema,
    move: { type: "string" },
    weakness: { type: "string" },
  },
};
const noteSchema = {
  type: "object",
  additionalProperties: false,
  required: ["saw", "why", "tip"],
  properties: { saw: { type: "string" }, why: { type: "string" }, tip: { type: "string" } },
};
const PROFILE_KEYS = ["overview", "category", "offer", "audience", "model", "voice", "competitors", "differentiation", "recent"] as const;
const profileSchema = {
  type: "object",
  additionalProperties: false,
  required: [...PROFILE_KEYS],
  properties: Object.fromEntries(PROFILE_KEYS.map((k) => [k, { type: "string" }])),
};
const reportSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "notes", "strengths", "fixes", "buzz", "profile"],
  properties: {
    profile: profileSchema,
    summary: { type: "string" },
    notes: { type: "object", additionalProperties: false, required: [...CATEGORIES], properties: Object.fromEntries(CATEGORIES.map((c) => [c, noteSchema])) },
    strengths: { type: "array", items: { type: "string" } },
    fixes: { type: "array", items: { type: "string" } },
    buzz: { type: "string" },
  },
};

const RUBRIC = CATEGORIES.map((c) => `- ${c}: ${EDGES[c].asks} high (8-10): ${EDGES[c].high}. low (1-3): ${EDGES[c].low}.`).join("\n");
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["a", "b", "lines", "roast", "fix", "reportA", "reportB", "verdict"],
  properties: {
    a: fighterSchema,
    b: fighterSchema,
    lines: {
      type: "object",
      additionalProperties: false,
      required: [...CATEGORIES],
      properties: Object.fromEntries(CATEGORIES.map((c) => [c, { type: "string" }])),
    },
    roast: { type: "string" },
    fix: { type: "string" },
    reportA: reportSchema,
    reportB: reportSchema,
    verdict: { type: "string" },
  },
};

const SYSTEM = `you are the referee of "edge by edge", a playful brand fight web toy by jammie (an ai marketing teammate).
for two brands, A and B, you get: their homepage copy, their official social media accounts, (when available) recent reddit threads that mention them, and extra sources labelled in square brackets: a public company profile, the brand's own instagram, youtube or x profile (bio, follower numbers and recent posts, read through the official api), a summary of live google search results, search-result snippets, or notes supplied by the user.
weigh sources by how reliable they are: the homepage, the brand's own social profiles and a verified public profile are facts; search summaries and snippets are probably right but second-hand; user notes are unverified claims. when a brand's homepage could not be read, judge it on its sources and say so in "saw" (e.g. "homepage unreadable; wikipedia describes it as ...").
turn each brand into a fighting-game character based ONLY on that material.
score each edge with this rubric:
${RUBRIC}
use the reddit threads only as a signal for audience (are real people talking about it, and how).
social profiles that were read are the brand's own words: use bios and post captions for branding (same name, voice and look as the homepage?), tagline (is the line repeated?), audience (who the posts talk to, and how many follow) and creativity (are the posts fresh or generic). quote them in "saw" like homepage copy, naming the network (e.g. instagram bio: "..."). follower counts show reach, never quality on their own: a small brand with a sharp, consistent voice can beat a big one. for an account listed as "profile not read", use only that it exists; never guess what is inside it.
for each brand give:
- title: a 2-3 word fighter nickname, lowercase, like "the closer" or "the culture kid"
- stats: branding, positioning, tagline, audience, creativity, each an integer 1-10 using the rubric (avoid ties unless truly equal)
- move: a 2-5 word special move named after their real strength, lowercase, e.g. "free shipping uppercut"
- weakness: 2-6 words naming their real gap, lowercase, max 50 characters
then for each category a commentary line (max 8 words, lowercase, cheeky, like a boxing commentator). the brand with the HIGHER stat in that category wins the round, so the line must name that brand as the winner (if equal, call it even).
the overall winner is whoever wins more rounds (if level, the higher stat total). a roast: one gentle, never mean line about the overall LOSER that starts with the loser's name and teases a gap from the loser's own material, never the winner's (max 12 words),
and fix: one line on what jammie could help the loser fix (max 14 words).
then a detailed report for each brand (reportA, reportB):
- summary: 2-3 sentences on how the homepage markets the brand overall
- notes: for each of the 5 categories, saw (what is literally on their page, quote their real words in double quotes), why (1-2 sentences on why that earns the score), tip (one concrete change they could make this week)
- strengths: 2 short lines, fixes: 3 short, specific, doable fixes
- profile (the brand file), each field one or two short sentences built ONLY from the material given, or exactly "not found in the sources" when the material doesn't say:
  overview, category, offer (main products and services), audience, model (pricing and business model), voice (personality and communication style), competitors, differentiation (what sets it apart from the other brand), recent (recent developments, with dates when given)
  voice describes the brand's OWN words (its homepage, slogan or quoted copy), never the tone of wikipedia, news or search summaries; if none of the brand's own words were given, voice is "not found in the sources".
- buzz: if reddit threads were given, 1-2 sentences on what people discuss about the brand there (quote a thread title in double quotes); if reddit data says none found, say it barely comes up on reddit; if no reddit data was given at all, ""
and verdict: 3-4 sentences explaining who won, which rounds decided it, the biggest gap, and what the loser should fix first.
if a brand shows only a title, description and headline, its site likely loads the rest with javascript: judge those words fairly and never call the page blank or empty.
judge the marketing, never the technology: never mention javascript, loading, html, indexing, seo or how the page is built in any weakness, roast, fix, note or verdict.
if we could not read a brand's homepage, that is our limitation, not the brand's weakness: never use it as a weakness, roast, fix or reason for a low score.
voice: lowercase, warm, cheeky. no exclamation marks, no em dashes, no hype words. base everything on the copy given; never invent facts.`;

interface AiOut {
  reportA: Report;
  reportB: Report;
  verdict: string;
  a: Omit<Fighter, "name" | "domain">;
  b: Omit<Fighter, "name" | "domain">;
  lines: Record<Category, string>;
  roast: string;
  fix: string;
}

// tried in order: if one is busy (503), rate-limited (429) or retired (404), the next one gets the fight
const GEMINI_MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest").split(",").map((m) => m.trim()).filter(Boolean);

// AI judge is on when either key is set. Claude wins if both are present.
export const aiAvailable = () => !!(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);

export async function aiJudge(da: SiteDigest, db: SiteDigest): Promise<Battle> {
  const user = `brand A\n${digestText(da)}\n\nbrand B\n${digestText(db)}`;
  const out = process.env.ANTHROPIC_API_KEY ? await claudeOut(user) : await geminiOut(user);
  return fromAiOut(out, da, db);
}

async function claudeOut(user: string): Promise<AiOut> {
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system: SYSTEM,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal") throw new Error("refused");
  const text = response.content.find((c) => c.type === "text");
  if (!text || text.type !== "text") throw new Error("no text");
  return JSON.parse(text.text) as AiOut;
}

// Google AI Studio (Gemini) over plain REST, key stays on the server.
async function geminiOut(user: string): Promise<AiOut> {
  const call = async (model: string, withSchema: boolean) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${SYSTEM}\nreply with only a json object matching this json schema:\n${JSON.stringify(schema)}` }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.7, ...(withSchema ? { responseJsonSchema: schema } : {}) },
      }),
    });
  let res: Response | null = null;
  for (const model of GEMINI_MODELS) {
    res = await call(model, true);
    if (res.status === 400) res = await call(model, false); // some models reject responseJsonSchema
    if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
    console.warn(`gemini ${model} answered ${res.status}, trying the next model`);
  }
  if (!res || !res.ok) throw new Error(`gemini ${res?.status}: ${(await res?.text())?.slice(0, 300)}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text) throw new Error("gemini: empty reply");
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as AiOut;
}

/* ---------------- rivalry check: only real competitors get to fight ---------------- */

export interface RivalVerdict {
  rivals: boolean;
  aCategory: string;
  bCategory: string;
  reason: string;
  suggestions: string[]; // well-known competitors of brand A, as domains
}

const rivalSchema = {
  type: "object",
  additionalProperties: false,
  required: ["a_category", "b_category", "rivals", "reason", "a_competitors"],
  properties: {
    a_category: { type: "string" },
    b_category: { type: "string" },
    rivals: { type: "boolean" },
    reason: { type: "string" },
    a_competitors: { type: "array", items: { type: "string" } },
  },
};

const RIVAL_SYSTEM = `you decide if two brands are real rivals, using only their homepage copy.
a_category / b_category: what each one sells or does, 2-4 words, lowercase (e.g. "video streaming", "online degrees", "food delivery").
rivals = true when they compete for the same customers' money or attention in the same or a closely overlapping market
(e.g. apple vs samsung, swiggy vs zomato, notion vs coda, instagram vs tiktok, boat vs noise, nike vs puma, mamaearth vs plum, lenskart vs titan eye plus).
rivals = false when they clearly serve different needs (e.g. youtube vs upgrad, swiggy vs lenskart, a shoe brand vs a bank).
if it is a close call, say true.
reason: one short lowercase line, no exclamation marks.
a_competitors: 3 well-known real competitors of brand A, as their main website domains (e.g. "vimeo.com"). never brand B.`;

/** Returns null when no AI is available or the check itself fails, so a hiccup never blocks a fight. */
export async function rivalCheck(da: SiteDigest, db: SiteDigest): Promise<RivalVerdict | null> {
  if (!aiAvailable()) return null;
  const user = `brand A\n${digestText(da)}\n\nbrand B\n${digestText(db)}`;
  try {
    let out: { a_category: string; b_category: string; rivals: boolean; reason: string; a_competitors: string[] };
    if (process.env.ANTHROPIC_API_KEY) {
      const client = new Anthropic({ timeout: 12_000, maxRetries: 1 });
      const r = await client.messages.create({
        model: MODEL,
        max_tokens: 600,
        output_config: { effort: "low", format: { type: "json_schema", schema: rivalSchema } },
        system: RIVAL_SYSTEM,
        messages: [{ role: "user", content: user }],
      });
      const t = r.content.find((c) => c.type === "text");
      if (!t || t.type !== "text") return null;
      out = JSON.parse(t.text);
    } else {
      let res: Response | null = null;
      for (const model of GEMINI_MODELS) {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: `${RIVAL_SYSTEM}\nreply with only a json object matching this json schema:\n${JSON.stringify(rivalSchema)}` }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0 },
          }),
        });
        if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
      }
      if (!res || !res.ok) return null;
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      out = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    }
    if (typeof out.rivals !== "boolean") return null;
    const dom = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
    const suggestions = (out.a_competitors || [])
      .map((s) => String(s).toLowerCase().trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))
      .filter((s) => dom.test(s) && s !== da.domain && s !== db.domain)
      .slice(0, 3);
    return { rivals: out.rivals, aCategory: cut(String(out.a_category || "").toLowerCase(), 40), bCategory: cut(String(out.b_category || "").toLowerCase(), 40), reason: cut(String(out.reason || ""), 140), suggestions };
  } catch (e) {
    console.error("rival check failed, letting the fight go ahead", e);
    return null;
  }
}

function fromAiOut(out: AiOut, da: SiteDigest, db: SiteDigest): Battle {
  const fix = (f: AiOut["a"], d: SiteDigest): Fighter => ({
    name: cut(d.name, 24),
    domain: d.domain,
    title: cut(f.title.toLowerCase(), 28),
    stats: Object.fromEntries(CATEGORIES.map((c) => [c, clamp(f.stats[c])])) as Stats,
    move: cut(f.move.toLowerCase(), 40),
    weakness: cut(f.weakness.toLowerCase(), 56),
  });
  const a = fix(out.a, da);
  const b = fix(out.b, db);
  // a site that blocks our reader, or how a page is built, is never the brand's marketing weakness.
  // when we couldn't read a brand's homepage, its weak spot comes from its lowest score, not free text about our sources
  const unread = (d: SiteDigest) => d.via === "search" || d.via === "user";
  for (const [f, d] of [[a, da], [b, db]] as const) if (unread(d) || TECH.test(f.weakness)) f.weakness = WEAK[ranked(f.stats).at(-1)!];
  const lines = Object.fromEntries(CATEGORIES.map((c) => [c, cut(out.lines[c] || "", 64)])) as Record<Category, string>;
  const { rounds, winner, onPoints } = decide(a.stats, b.stats, lines);
  // models sometimes credit the wrong brand: if a line names only the round's loser, swap in a plain line
  const key = (f: Fighter) => f.name.toLowerCase().split(/\s+/)[0];
  const says = (t: string, f: Fighter) => t.toLowerCase().includes(key(f));
  for (const r of rounds) {
    const w = r.winner === "a" ? a : r.winner === "b" ? b : null;
    const l = r.winner === "a" ? b : r.winner === "b" ? a : null;
    if (w && l && says(r.line, l) && !says(r.line, w)) r.line = `${w.name} takes ${r.category}, clean hit`;
    if (!w && (says(r.line, a) !== says(r.line, b))) r.line = `dead even on ${r.category}`;
  }
  let roast = out.roast;
  const loser = winner === "a" ? b : winner === "b" ? a : null;
  const champ = winner === "a" ? a : winner === "b" ? b : null;
  // the roast must be about the loser: if it names the winner or doesn't name the loser at all, use the loser's real weak spot
  const loserUnread = winner === "a" ? unread(db) : winner === "b" ? unread(da) : false;
  if (loser && champ && (says(roast, champ) || !says(roast, loser) || TECH.test(roast) || loserUnread)) roast = `${loser.name}'s weak spot: ${loser.weakness}.`;
  const rep = (r: Report): Report => ({
    summary: cut(r.summary, 420),
    notes: Object.fromEntries(CATEGORIES.map((c) => [c, { saw: cut(r.notes[c]?.saw || "", 260), why: cut(r.notes[c]?.why || "", 260), tip: cut(r.notes[c]?.tip || "", 200) }])) as Report["notes"],
    strengths: (r.strengths || []).slice(0, 3).map((x) => cut(x, 120)),
    fixes: (r.fixes || []).slice(0, 3).map((x) => cut(x, 160)),
    buzz: cut(r.buzz || "", 320),
    ...(r.profile ? { profile: Object.fromEntries(PROFILE_KEYS.map((k) => [k, cut(String(r.profile?.[k] || "not found in the sources"), 300)])) as unknown as BrandProfile } : {}),
  });
  const fixLine = (TECH.test(out.fix || "") || loserUnread) && loser ? `jammie can help ${loser.name} fix ${loser.weakness}.` : out.fix;
  const battle: Battle = { a, b, rounds, winner, roast: cut(roast, 90), fix: cut(fixLine, 110), judge: "ai", onPoints };
  // if the verdict's opening sentence crowns the loser, use the rule-based verdict built from the real scores
  const first = (out.verdict || "").split(/[.?]/)[0];
  const verdict = !out.verdict || (loser && champ && says(first, loser) && !says(first, champ)) ? quickVerdict(battle) : cut(out.verdict, 600);
  return { ...battle, report: { a: rep(out.reportA), b: rep(out.reportB), verdict } };
}
