import { ScrapeError, readSite, type SiteDigest } from "./scrape";

// Lets people type a brand name ("boat", "zepto", "instamart") instead of a link.
// The AI looks at BOTH names together (so "instamart vs zepto" is read as Indian
// quick commerce, not some other company with the same name) and suggests each
// brand's official page, sub-brand paths included (swiggy.com/instamart).
// We then open that page and only accept it if it really mentions the brand.

const MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

export const looksLikeLink = (s: string) => {
  const t = s.trim();
  return /^https?:\/\//i.test(t) || (/^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(t) && !/\s/.test(t));
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanUrl = (u: string) =>
  String(u)
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .toLowerCase();
const validUrl = (u: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[a-z0-9._~%-]+)*$/.test(u);

const hintCache = new Map<string, { at: number; hints: Record<string, string[]> }>();

/** one AI call for every brand name in the fight, so each name is read in the context of its rival */
export async function suggestPages(names: string[]): Promise<Record<string, string[]>> {
  const list = names.map((n) => n.trim()).filter(Boolean);
  if (!list.length || !process.env.GEMINI_API_KEY) return {};
  const key = list.map((n) => n.toLowerCase()).join("|");
  const hit = hintCache.get(key);
  if (hit && Date.now() - hit.at < 24 * 60 * 60_000) return hit.hints;

  const prompt = `someone is comparing these brands against each other: ${list.map((n) => `"${n}"`).join(" vs ")}.
for each brand name, give its official website page. read the names together: they are meant to be rivals, so pick the brands with that name that compete with each other (prefer brands popular in india when a name is ambiguous).
if a brand is a sub-brand without its own domain, give the path on the parent site (e.g. "swiggy.com/instamart").
reply with only json: {"pages": {"<name exactly as given>": ["best-url", "second-guess-url"]}} (max 2 per brand, no https://). if you don't know a brand, give [].`;
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
    }).catch(() => null);
    if (!res) continue;
    if (!res.ok) {
      if ([404, 429, 500, 503].includes(res.status)) continue;
      return {};
    }
    try {
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      const o = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { pages?: Record<string, unknown> };
      const hints: Record<string, string[]> = {};
      for (const [name, urls] of Object.entries(o.pages || {})) {
        hints[name.trim().toLowerCase()] = (Array.isArray(urls) ? urls : []).map((u) => cleanUrl(String(u))).filter(validUrl).slice(0, 2);
      }
      hintCache.set(key, { at: Date.now(), hints });
      return hints;
    } catch {
      return {};
    }
  }
  return {};
}

/** does this page really belong to the brand the user typed? */
function matches(d: SiteDigest, name: string, loose: boolean) {
  const n = norm(name);
  // names in other scripts (e.g. hindi) can't be matched letter by letter: trust the AI's pick, which we already opened and read
  if (n.length < 2) return loose;
  const core = norm(d.domain.split(".")[0]);
  const head = norm([d.domain, d.name, d.title, d.description.slice(0, 200)].join(" "));
  if (head.includes(n) || core === n) return true;
  // AI-suggested pages (e.g. a sub-brand on its parent's site) may name the brand further down the page
  return loose && norm([...d.h1, ...d.h2, ...d.ctas, ...d.paragraphs].join(" ")).includes(n);
}

export interface Resolved {
  site: SiteDigest;
  typed: string;
  fromName: boolean;
}

/** turn whatever the user typed (link or brand name) into a verified homepage read */
export async function resolveBrand(typed: string, hints?: Record<string, string[]>): Promise<Resolved> {
  const t = typed.trim();
  if (looksLikeLink(t)) return { site: await readSite(t), typed: t, fromName: false };
  if (t.length < 2 || t.length > 60) throw new ScrapeError("type a brand name or paste its website");

  const suggested = hints?.[t.toLowerCase()] ?? (await suggestPages([t]))[t.toLowerCase()] ?? [];
  let lastError: ScrapeError | null = null;
  for (const url of suggested) {
    try {
      const site = await readSite(url);
      if (matches(site, t, true)) {
        // keep the sub-brand's own page and the name the user typed ("instamart" on swiggy.com/instamart)
        if (url.includes("/")) site.domain = url;
        site.name = t.toLowerCase().replace(/\s+/g, " ").slice(0, 24);
        return { site, typed: t, fromName: true };
      }
    } catch (e) {
      if (e instanceof ScrapeError) lastError = e;
    }
  }
  // the AI knew the brand but its site can't be read: say so, don't swap in a stranger's website
  if (suggested.length) {
    throw new ScrapeError(
      lastError ? `found ${t} at ${suggested[0]}, but ${lastError.message.replace(/^[^ ]+ /, "it ")}` : `found ${suggested[0]} for "${t}", but it doesn't look like ${t}'s page. paste its website link instead`,
      lastError?.blocked ?? false, // the site is real but turned us away: public sources can still describe it
      suggested[0],
    );
  }
  // no AI available: only the plain .com / .in guesses, and only if the page clearly is that brand
  const slug = t.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
  for (const dom of [`${slug}.com`, `${slug}.in`]) {
    try {
      const site = await readSite(dom);
      if (matches(site, t, false)) return { site, typed: t, fromName: true };
    } catch {
      // try the next guess
    }
  }
  // no website found for the name: it may still be a real (small or new) brand that public sources know
  throw new ScrapeError(`couldn't find the official website for "${t}". paste its website link instead`, true);
}
