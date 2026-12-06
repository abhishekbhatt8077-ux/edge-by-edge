import type { Evidence } from "@/lib/types";
import { cut, ProviderError, today } from "../net";
import type { BrandQuery, Provider } from "./types";

// Gemini with the Google Search tool: Google runs live searches and the model summarises
// what the results say. We only keep the answer when Google reports the search results it was
// grounded in (groundingChunks), and we list those results as the sources. It is a summary of
// search results, never presented as a page we read.

const MODELS = (process.env.GEMINI_SEARCH_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

interface Grounded {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] };
  }[];
}

interface Facts {
  found?: boolean;
  overview?: string;
  category?: string;
  products?: string;
  audience?: string;
  positioning?: string;
  business_model?: string;
  slogan?: string;
  voice?: string;
  competitors?: string[];
  recent?: { date?: string; what?: string }[];
}

const str = (x: unknown, n = 300) => (typeof x === "string" ? cut(x.replace(/\s+/g, " ").trim(), n) : "");

export function factsToText(f: Facts) {
  const recent = (Array.isArray(f.recent) ? f.recent : [])
    .map((r) => [str(r?.date, 30), str(r?.what, 200)].filter(Boolean).join(": "))
    .filter(Boolean)
    .slice(0, 3);
  const comps = (Array.isArray(f.competitors) ? f.competitors : []).map((c) => str(c, 40)).filter(Boolean).slice(0, 5);
  return [
    str(f.overview, 400),
    f.category && `category: ${str(f.category, 80)}`,
    f.products && `products and services: ${str(f.products)}`,
    f.audience && `audience: ${str(f.audience, 200)}`,
    f.positioning && `positioning: ${str(f.positioning, 200)}`,
    f.business_model && `business model: ${str(f.business_model, 200)}`,
    f.slogan && `slogan found in sources: "${str(f.slogan, 120)}"`,
    f.voice && `communication style: ${str(f.voice, 160)}`,
    comps.length && `competitors named in sources: ${comps.join(", ")}`,
    recent.length && `recent: ${recent.join(" / ")}`,
  ]
    .filter(Boolean)
    .join(". ");
}

export const geminiSearch: Provider = {
  id: "google-search",
  label: "live google search (summarised by gemini)",
  fallbackOnly: true,
  available: () => !!process.env.GEMINI_API_KEY,
  async research(q: BrandQuery): Promise<Evidence[]> {
    const prompt = `research the company or brand "${q.name}"${q.domain ? ` whose official website is ${q.domain}` : ""}. use google search.
reply with only a json object:
{"found": true, "overview": "", "category": "", "products": "", "audience": "", "positioning": "", "business_model": "", "slogan": "", "voice": "", "competitors": [], "recent": [{"date": "", "what": ""}]}
rules: only include facts the search results support. leave a field "" or [] when the results don't say. slogan only if a source quotes the brand's own slogan or tagline word for word.
if the results are not about this exact brand${q.domain ? ` (${q.domain})` : ""}, reply {"found": false}.`;
    let last = "";
    for (const model of MODELS) {
      let res: Response;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
          signal: AbortSignal.timeout(18_000),
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0 } }),
        });
      } catch {
        last = "timed out";
        continue;
      }
      if (!res.ok) {
        last = res.status === 429 ? "search quota used up for now" : `answered ${res.status}`;
        if ([404, 429, 500, 503].includes(res.status)) continue;
        break;
      }
      const data = (await res.json()) as Grounded;
      const c = data.candidates?.[0];
      const chunks = (c?.groundingMetadata?.groundingChunks || []).map((x) => x.web).filter((w): w is { uri: string; title?: string } => !!w?.uri);
      // no search results behind the answer = it could be made up, so it's dropped
      if (!chunks.length) throw new ProviderError("answer wasn't backed by search results");
      const text = c?.content?.parts?.map((p) => p.text || "").join("") || "";
      let facts: Facts;
      try {
        facts = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Facts;
      } catch {
        throw new ProviderError("reply wasn't readable");
      }
      if (facts.found === false) return [];
      const body = factsToText(facts);
      if (!body) return [];
      const links = chunks.slice(0, 6).map((w) => ({ title: str(w.title, 80) || "search result", url: w.uri }));
      return [
        {
          kind: "search-summary",
          title: "google search summary",
          source: links.map((l) => l.title).join(", "),
          text: cut(body, 1400),
          retrieved: today(),
          links,
        },
      ];
    }
    throw new ProviderError(last || "no model available");
  },
};
