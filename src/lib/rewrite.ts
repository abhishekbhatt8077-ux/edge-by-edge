import Anthropic from "@anthropic-ai/sdk";
import { digestText, type SiteDigest } from "./scrape";

// "jammie rewrites it": gen AI rewrites a brand's homepage hero (headline + subline)
// in three angles, using only facts that are already on the brand's own page.

export interface RewriteOption {
  angle: string;
  headline: string;
  subline: string;
  why: string;
}
export interface Rewrite {
  brand: string;
  domain: string;
  current: { headline: string; subline: string };
  options: RewriteOption[];
}
export interface RewriteContext {
  weakness: string;
  rivalName: string;
  rivalMove: string;
}

const optionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["angle", "headline", "subline", "why"],
  properties: { angle: { type: "string" }, headline: { type: "string" }, subline: { type: "string" }, why: { type: "string" } },
};
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["current_headline", "current_subline", "options"],
  properties: {
    current_headline: { type: "string" },
    current_subline: { type: "string" },
    options: { type: "array", items: optionSchema },
  },
};

const SYSTEM = `you are jammie, an ai marketing teammate. you rewrite the hero (main headline + supporting line) of a brand's homepage.
you get the brand's real homepage copy, its weak spot from a brand fight, and the rival it fought.
current_headline: the brand's main headline exactly as written on the page (the h1, else the page title). current_subline: its supporting line exactly as written (meta description or first paragraph), or "".
options: exactly 3 rewrites, each from a different angle, in this order:
1. angle "say who it's for": name the customer and what they get
2. angle "lead with your edge": open with the one thing on their page that the rival can't claim
3. angle "make it punchy": short, memorable, still clear
each option: headline (max 8 words), subline (max 18 words), why (max 16 words, lowercase: what this fixes, tied to the weak spot or the rival).
rules: use only facts that appear in their copy (products, numbers, claims). never invent numbers, awards, prices, guarantees, ratings or customer counts. keep the brand name spelled as on the page. headlines and sublines use normal sentence case. no em dashes, no exclamation marks, no hype words (revolutionary, ultimate, best-in-class, game-changing, world-class).`;

const MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

export const rewriteAvailable = () => !!(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);

type Raw = { current_headline?: string; current_subline?: string; options?: Partial<RewriteOption>[] };

async function ask(user: string): Promise<Raw> {
  if (process.env.ANTHROPIC_API_KEY) {
    const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const r = await client.messages.create({
      model: MODEL,
      max_tokens: 1500,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
    if (r.stop_reason === "refusal") throw new Error("refused");
    const t = r.content.find((c) => c.type === "text");
    if (!t || t.type !== "text") throw new Error("no text");
    return JSON.parse(t.text);
  }
  let res: Response | null = null;
  for (const model of MODELS) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${SYSTEM}\nreply with only a json object matching this json schema:\n${JSON.stringify(schema)}` }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.8 },
      }),
    });
    if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
  }
  if (!res || !res.ok) throw new Error(`gemini ${res?.status}: ${(await res?.text())?.slice(0, 200)}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
}

const cut = (s: unknown, n: number) => {
  const t = String(s ?? "").replace(/\s+/g, " ").replace(/\s*—\s*/g, ", ").replace(/!/g, ".").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

export async function aiRewrite(d: SiteDigest, ctx: RewriteContext): Promise<Rewrite> {
  const user = `brand homepage copy\n${digestText(d)}\n\nweak spot from the fight: ${ctx.weakness}\nrival: ${ctx.rivalName} (their special move: ${ctx.rivalMove})`;
  const raw = await ask(user);
  const options = (raw.options || [])
    .map((o) => ({ angle: cut(o.angle, 28).toLowerCase(), headline: cut(o.headline, 70), subline: cut(o.subline, 150), why: cut(o.why, 120).toLowerCase() }))
    .filter((o) => o.headline.length > 2)
    .slice(0, 3);
  if (options.length < 2) throw new Error("rewrite: too few options");
  // fall back to the real page copy if the model left "current" blank
  const headline = cut(raw.current_headline || d.h1[0] || d.title, 120);
  const subline = cut(raw.current_subline || d.description || d.paragraphs[0] || "", 200);
  return { brand: d.name, domain: d.domain, current: { headline, subline }, options };
}
