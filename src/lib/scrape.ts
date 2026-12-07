import * as cheerio from "cheerio";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { Evidence, RedditPost, Social } from "./types";

export interface SiteDigest {
  url: string;
  domain: string;
  name: string;
  title: string;
  description: string;
  h1: string[];
  h2: string[];
  ctas: string[];
  paragraphs: string[];
  hasOgImage: boolean;
  via?: "direct" | "google" | "search" | "user"; // search/user: the homepage couldn't be read, words come from other sources
  evidence?: Evidence[]; // public profiles, search summaries, snippets and user notes found by the research step
  socials?: Social[]; // handles the brand links to from its own homepage
  reddit?: RedditPost[]; // filled in later by the battle route when reddit is connected
}

// Social profiles the brand links to from its own page (footer icons, JSON-LD "sameAs").
// We only note which handles exist; we never open or scrape the profiles themselves.
const SOCIAL_RE: [Social["platform"], RegExp][] = [
  ["instagram", /https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.]{2,30})\/?(?=["'\s?#<\\]|$)/g],
  ["x", /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]{2,15})\/?(?=["'\s?#<\\]|$)/g],
  ["linkedin", /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|school)\/([A-Za-z0-9_.-]{2,60})\/?(?=["'\s?#<\\]|$)/g],
  ["youtube", /https?:\/\/(?:www\.)?youtube\.com\/((?:@|c\/|user\/|channel\/)[A-Za-z0-9_.-]{2,60})\/?(?=["'\s?#<\\]|$)/g],
  ["facebook", /https?:\/\/(?:www\.)?facebook\.com\/([A-Za-z0-9_.-]{2,60})\/?(?=["'\s?#<\\]|$)/g],
  ["threads", /https?:\/\/(?:www\.)?threads\.(?:net|com)\/(@[A-Za-z0-9_.]{2,30})\/?(?=["'\s?#<\\]|$)/g],
  ["pinterest", /https?:\/\/(?:[a-z]{2}\.)?pinterest\.[a-z.]+\/([A-Za-z0-9_]{2,30})\/?(?=["'\s?#<\\]|$)/g],
  ["tiktok", /https?:\/\/(?:www\.)?tiktok\.com\/(@[A-Za-z0-9_.]{2,30})\/?(?=["'\s?#<\\]|$)/g],
];
const NOT_A_HANDLE = /^(share|sharer|sharer\.php|intent|home|login|signup|explore|hashtag|p|reel|reels|tv|stories|watch|embed|plugins|dialog|privacy|legal|help|about|search|pages|groups|events|i|hashtags|feed)$/i;

export function findSocials(html: string): Social[] {
  const out: Social[] = [];
  for (const [platform, re] of SOCIAL_RE) {
    const counts = new Map<string, number>();
    for (const m of html.matchAll(re)) {
      const h = m[1].replace(/\/$/, "");
      if (NOT_A_HANDLE.test(h.replace(/^@/, ""))) continue;
      counts.set(h, (counts.get(h) || 0) + 1);
    }
    // the handle linked most often is the brand's own (embeds of other accounts show up once)
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!best) continue;
    const base = { instagram: "https://instagram.com/", x: "https://x.com/", linkedin: "https://www.linkedin.com/company/", youtube: "https://www.youtube.com/", facebook: "https://www.facebook.com/", threads: "https://www.threads.net/", pinterest: "https://www.pinterest.com/", tiktok: "https://www.tiktok.com/" }[platform];
    const handle =
      platform === "youtube" && best.startsWith("channel/")
        ? "channel"
        : platform === "youtube" || platform === "linkedin"
          ? best.replace(/^(c|user)\//, "")
          : best.startsWith("@")
            ? best
            : `@${best}`;
    out.push({ platform, handle, url: base + best });
  }
  return out;
}

/** host plus a single short path segment, so a sub-brand page stays itself: "swiggy.com/instamart", "apple.com/in" */
export function pageId(url: URL) {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const seg = url.pathname.split("/").filter(Boolean);
  return seg.length === 1 && /^[a-z0-9-]{2,24}$/i.test(seg[0]) ? `${host}/${seg[0].toLowerCase()}` : host;
}

export class ScrapeError extends Error {
  /** blocked: the site exists (or the brand is real) but couldn't be read, so other public sources may still describe it */
  constructor(
    msg: string,
    public blocked = false,
    public domain?: string, // the site we tried, when known
  ) {
    super(msg);
  }
}

export function normalizeUrl(raw: string): URL {
  let s = raw.trim();
  if (!s) throw new ScrapeError("empty link");
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new ScrapeError(`"${raw}" doesn't look like a website`);
  }
  if (!u.hostname.includes(".")) throw new ScrapeError(`"${raw}" doesn't look like a website`);
  // block local / private hosts so the server can't be pointed at itself
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || /^(127|10|192\.168|169\.254)\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === "0.0.0.0" || h.startsWith("[")) {
    throw new ScrapeError("that link points somewhere private");
  }
  return u;
}

const clean = (t: string) => t.replace(/\s+/g, " ").trim();
const uniq = (xs: string[], max: number, maxLen = 160) =>
  [...new Set(xs.map(clean).filter((x) => x.length > 1 && x.length <= maxLen))].slice(0, max);

function prettyName(host: string) {
  const core = host.replace(/^www\./, "").split(".")[0];
  return core.toLowerCase();
}

// A public-looking name can still point inside a network (localtest.me → 127.0.0.1),
// so every host is resolved and checked before we connect, on every redirect hop.
export function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return privateIp(mapped[1]);
    return v === "::1" || v === "::" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

async function assertPublicHost(u: URL) {
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((x) => privateIp(x.address))) throw new ScrapeError("that link points somewhere private");
}

const HEADERS = {
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml",
  "accept-language": "en",
};

/** fetch that follows up to 5 redirects itself, checking each hop is a public host */
async function safeFetch(start: URL, signal: AbortSignal): Promise<Response> {
  let current = start;
  for (let hop = 0; hop < 6; hop++) {
    await assertPublicHost(current);
    const res = await fetch(current, { redirect: "manual", signal, headers: HEADERS });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!loc) return res;
    const next = new URL(loc, current);
    if (next.protocol !== "https:" && next.protocol !== "http:") throw new ScrapeError("that link redirects somewhere we can't follow");
    normalizeUrl(next.toString()); // same name rules as the first link
    current = next;
  }
  throw new ScrapeError(`${pageId(start)} redirects too many times. try another link`);
}

/** where a public link ends up after redirects (e.g. an old brand domain pointing at the new one). same private-address checks as scraping. */
export async function finalHost(raw: string, timeoutMs = 5000): Promise<string | null> {
  try {
    const url = normalizeUrl(raw);
    let current = url;
    const signal = AbortSignal.timeout(timeoutMs);
    for (let hop = 0; hop < 6; hop++) {
      await assertPublicHost(current);
      const res = await fetch(current, { redirect: "manual", signal, headers: HEADERS });
      await res.body?.cancel().catch(() => {});
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!loc) return current.hostname.replace(/^www\./, "").toLowerCase();
      const next = new URL(loc, current);
      if (next.protocol !== "https:" && next.protocol !== "http:") return null;
      current = normalizeUrl(next.toString());
    }
  } catch {
    // unreachable or private: no answer
  }
  return null;
}

export async function scrape(raw: string, timeoutMs = 8000): Promise<SiteDigest> {
  const url = normalizeUrl(raw);
  const domain = pageId(url);
  let res: Response;
  try {
    res = await safeFetch(url, AbortSignal.timeout(timeoutMs));
  } catch (err) {
    if (err instanceof ScrapeError) throw err;
    const e = err as Error & { code?: string; cause?: { code?: string } };
    const code = e.cause?.code || e.code || "";
    // the domain doesn't exist or nothing is listening: don't ask anyone else to "read" a site that isn't there
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "ECONNREFUSED" || code === "ERR_INVALID_URL") throw new ScrapeError(`couldn't find a live website at ${domain}. check the link`);
    // slow or flaky but real: Google may still read it (and only if it really fetches the page)
    throw new ScrapeError(`couldn't reach ${domain} right now. try again or another link`, true);
  }
  if (res.status === 404 || res.status === 410) throw new ScrapeError(`${domain} has no homepage (${res.status}). check the link`);
  // 401/403/429/5xx: the site is there but turned us away, so Google may read it for us
  if (!res.ok) throw new ScrapeError(`${domain} said no (${res.status}). try another link`, true);
  const html = (await res.text()).slice(0, 1_500_000);
  const socials = findSocials(html);
  const $ = cheerio.load(html);
  $("script,style,noscript,svg,iframe").remove();

  const meta = (n: string) =>
    $(`meta[property="${n}"]`).attr("content") || $(`meta[name="${n}"]`).attr("content") || "";
  const title = clean($("title").first().text() || meta("og:title"));
  // "Apple (India)" → "apple", "Nike | Just Do It" → "nike"
  const siteName = clean(meta("og:site_name").replace(/\s*\([^)]*\)/g, " ").replace(/\s[|·–—-]\s.*$/, ""));
  const description = clean(meta("description") || meta("og:description"));
  const h1 = uniq($("h1").map((_, e) => $(e).text()).get(), 4);
  const h2 = uniq($("h2").map((_, e) => $(e).text()).get(), 8);
  const ctas = uniq(
    $("a,button")
      .map((_, e) => $(e).text())
      .get()
      .filter((t) => /shop|buy|start|try|get|join|book|order|sign|discover|explore|learn/i.test(t)),
    6,
    40,
  );
  const paragraphs = uniq($("p").map((_, e) => $(e).text()).get().filter((t) => t.length > 40), 6, 280);

  const name = (siteName && siteName.length <= 30 ? siteName : prettyName(url.hostname)).toLowerCase();
  if (!title && !description && h1.length === 0 && paragraphs.length === 0) {
    throw new ScrapeError(`${domain} loads its words with javascript, so we can't read it. try another link`, true);
  }
  return assertRealBrand({ url: url.toString(), domain, name, title, description, h1, h2, ctas, paragraphs, hasOgImage: !!meta("og:image"), via: "direct", socials });
}

// Pages that exist but are not a brand's homepage: redirects, parked or for-sale domains, server defaults, placeholders.
const JUNK =
  /\b(redirecting|please wait while|domain (name )?(is |may be )?for sale|buy this domain|(this )?website is for sale|this domain (has been|is) (registered|parked|for sale)|parked (free|domain)|domain parking|hugedomains|sedo|dan\.com|afternic|godaddy|namecheap parking|welcome to nginx|apache2? (ubuntu )?default page|it works!|index of \/|account (has been )?suspended|site (is )?(under construction|coming soon)|coming soon|website is under maintenance|default web page|future home of|example domain|illustrative examples)\b/i;

/** Throws unless the digest looks like a real brand homepage with enough words to judge. */
export function assertRealBrand(d: SiteDigest): SiteDigest {
  const all = [d.title, d.description, ...d.h1, ...d.h2, ...d.ctas, ...d.paragraphs].join(" ");
  const head = [d.title, d.description, ...d.h1].join(" ");
  if (JUNK.test(head) || (JUNK.test(all) && all.split(/\s+/).length < 60)) {
    throw new ScrapeError(`${d.domain} isn't a brand homepage (it's a redirect, parked or placeholder page). try a real brand's site`);
  }
  const words = all.split(/\s+/).filter((w) => /[a-z]{2,}/i.test(w)).length;
  if (words < 8) {
    // a real site with a near-empty first load (e.g. a login wall): Google's fetcher may see more
    throw new ScrapeError(`${d.domain} shows a login screen or almost no words, so there's nothing fair to judge. try its "about" page link instead`, true);
  }
  return d;
}

/** Read the site directly; if that fails, ask Gemini's url_context tool (Google's fetcher) to read the same homepage. */
export async function readSite(raw: string): Promise<SiteDigest> {
  try {
    return await scrape(raw);
  } catch (e) {
    if (!(e instanceof ScrapeError) || !e.blocked || !process.env.GEMINI_API_KEY) throw e;
    try {
      return await googleRead(normalizeUrl(raw));
    } catch (g) {
      console.error("google read failed", g);
      throw e; // show the original error
    }
  }
}

const READ_MODELS = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

type GeminiCandidate = {
  content?: { parts?: { text?: string }[] };
  urlContextMetadata?: { urlMetadata?: { urlRetrievalStatus?: string }[] };
};

const SHAPE = `{"site_name": "", "title": "", "description": "", "h1": [], "h2": [], "buttons": [], "paragraphs": [], "social_links": []}
social_links: full urls of the brand's own social media profiles linked on the page (instagram, x, linkedin, youtube, facebook), exactly as linked.
h1: main headlines, h2: section headings (max 8), buttons: call-to-action texts (max 6), paragraphs: up to 6 longer marketing sentences. leave a field empty rather than guess.`;

// Google's fetcher opens the homepage itself. Only used when the site exists but turned our server away.
// (No search fallback: search can describe a site that doesn't exist, and we only judge real pages.)
export async function googleRead(url: URL): Promise<SiteDigest> {
  const domain = pageId(url);
  const prompt = `open ${url.toString()} and read its homepage. reply with only a json object, copying the page's exact words (never invent or summarise):\n${SHAPE}\nif the page could not be opened, reply {"error": "unreadable"}.`;
  let lastErr = "";
  for (const model of READ_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ url_context: {} }],
        generationConfig: { temperature: 0 },
      }),
    });
    if (!res.ok) {
      lastErr = `${model} ${res.status}: ${(await res.text()).slice(0, 200)}`;
      if ([404, 429, 500, 503].includes(res.status)) continue;
      break;
    }
    const data = (await res.json()) as { candidates?: GeminiCandidate[] };
    const c = data.candidates?.[0];
    // only trust the answer if Google says it really fetched the page, so nothing is made up
    const statuses = c?.urlContextMetadata?.urlMetadata?.map((m) => m.urlRetrievalStatus) || [];
    if (!statuses.includes("URL_RETRIEVAL_STATUS_SUCCESS")) throw new Error(`google could not fetch ${domain}: ${statuses.join(",") || "no status"}`);
    const text = c?.content?.parts?.map((p) => p.text || "").join("") || "";
    const o = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>;
    if (o.error) throw new Error(`google: ${String(o.error)}`);
    const str = (x: unknown) => clean(typeof x === "string" ? x : "");
    const arr = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
    const title = str(o.title);
    const description = str(o.description);
    const h1 = uniq(arr(o.h1), 4);
    const paragraphs = uniq(arr(o.paragraphs), 6, 280);
    if (!title && !description && !h1.length && !paragraphs.length) throw new Error("google read: empty");
    const site = str(o.site_name);
    return assertRealBrand({
      url: url.toString(),
      domain,
      name: (site && site.length <= 30 ? site : prettyName(url.hostname)).toLowerCase(),
      title,
      description,
      h1,
      h2: uniq(arr(o.h2), 8),
      ctas: uniq(arr(o.buttons), 6, 40),
      paragraphs,
      hasOgImage: false,
      via: "google",
      socials: findSocials(arr(o.social_links).map((u) => `"${u}"`).join(" ")),
    });
  }
  throw new Error(`google read failed: ${lastErr}`);
}

export function digestText(d: SiteDigest) {
  // pages that render with javascript only give us their title, description and headline.
  // say so plainly, and leave empty fields out, so the judge doesn't call a real page "blank".
  const thin = d.h2.length === 0 && d.paragraphs.length === 0 && d.ctas.length < 2;
  return [
    `name: ${d.name} (${d.domain})`,
    d.title && `page title: ${d.title}`,
    d.description && `meta description: ${d.description}`,
    d.h1.length && `main headline: ${d.h1.join(" | ")}`,
    d.h2.length && `section headings: ${d.h2.join(" | ")}`,
    d.ctas.length && `buttons: ${d.ctas.join(" | ")}`,
    d.paragraphs.length && `copy: ${d.paragraphs.join(" / ")}`,
    thin &&
      "note: this site builds most of its page with javascript, so only the lines above could be read. the page itself is not empty. judge these lines fairly and never call the homepage blank, empty, silent or missing copy.",
    d.via === "search" || d.via === "user"
      ? "note: this brand's homepage could not be read (it turns automated readers away or couldn't be found). everything here comes from the public sources or user notes listed below, not from the homepage. judge only what these sources say. for tagline, only quote a slogan that appears in them word for word; if none, say no homepage headline could be read and give tagline a middling 5. never invent homepage copy."
      : "",
    ...evidenceLines(d.evidence),
    `the brand's official social accounts (linked from its homepage or its matched wikidata entry): ${
      d.socials?.length ? d.socials.map((s) => `${s.platform} ${s.handle}${s.read ? ` (${s.stat}, profile read above)` : " (profile not read)"}`).join(", ") : "none found"
    }`,
    d.reddit
      ? `reddit threads mentioning it (title · subreddit · upvotes · comments): ${d.reddit.length ? d.reddit.map((p) => `"${p.title}" · r/${p.subreddit} · ${p.score} · ${p.comments}`).join(" / ") : "none found in the last year"}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const KIND_LABEL: Record<Evidence["kind"], string> = {
  homepage: "homepage, read directly",
  "homepage-google": "homepage, read by google's fetcher",
  profile: "public company profile",
  "search-summary": "summary of live google search results",
  snippet: "search-result snippet (full page not read)",
  social: "the brand's own social profile, read through the platform's official api",
  user: "supplied by the user, not verified",
};

/** the extra sources, labelled by how reliable they are, so the judge can weigh them */
function evidenceLines(ev?: Evidence[]) {
  return (ev || [])
    .filter((e) => e.kind !== "homepage" && e.kind !== "homepage-google")
    .slice(0, 8)
    .map((e) => `[${KIND_LABEL[e.kind]}${e.kind === "profile" && !e.verified ? ", name match only" : ""} · ${e.source}] ${e.text.slice(0, 700)}`);
}
