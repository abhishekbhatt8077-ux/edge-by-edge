import type { BrandResearch, Evidence, SourceStep } from "@/lib/types";
import { ScrapeError, normalizeUrl, pageId, type SiteDigest } from "@/lib/scrape";
import { looksLikeLink, resolveBrand, type Resolved } from "@/lib/resolve";
import { PROVIDERS, type Provider } from "./providers";
import { cut, squash, today } from "./net";
import { mergeHandles } from "./social/handles";
import { SOCIAL_READERS, type SocialReader } from "./social/readers";

// The brand research engine.
// 1. work out what was typed (name, domain or full link)
// 2. read the official homepage (directly, then through Google's fetcher)
// 3. ask public sources about the brand: always the free profile; when the homepage can't be read,
//    also live search and any paid search API that's configured
// 4. read the brand's own instagram, youtube and x profiles through their official apis
//    (handles come only from the homepage's links or a wikidata entry matched to the brand)
// 5. add anything the user pasted, clearly marked as theirs
// 6. if there still isn't enough to judge fairly, stop and ask the user for it (never invent)

export type InputKind = "url" | "domain" | "name";

export function classifyInput(raw: string): InputKind {
  const t = raw.trim();
  if (/^https?:\/\//i.test(t)) return "url";
  return looksLikeLink(t) ? "domain" : "name";
}

/** the homepage couldn't be read and public sources didn't say enough: the user can fill the gap */
export class NeedsInfoError extends Error {
  constructor(
    msg: string,
    public brand: string,
    public missing: string[],
  ) {
    super(msg);
  }
}

/** user-pasted notes: plain text only, no markup, bounded size */
export function cleanNotes(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
}

const MIN_WORDS = 25; // below this there's nothing fair to judge
const words = (ev: Evidence[]) => ev.reduce((n, e) => n + e.text.split(/\s+/).filter((w) => /[a-z]{2,}/i.test(w)).length, 0);

export interface ResearchResult extends Resolved {
  research: BrandResearch;
}

export interface ResearchOptions {
  notes?: string;
  onStep?: (s: SourceStep) => void;
  resolve?: typeof resolveBrand; // swapped in tests
  providers?: Provider[]; // swapped in tests
  socialReaders?: SocialReader[]; // swapped in tests
}

export async function researchBrand(typed: string, hints: Record<string, string[]>, opts: ResearchOptions = {}): Promise<ResearchResult> {
  const resolve = opts.resolve ?? resolveBrand;
  const providers = opts.providers ?? PROVIDERS;
  const steps = new Map<string, SourceStep>();
  const step = (s: SourceStep) => {
    steps.set(s.id, s);
    opts.onStep?.(s);
  };
  const t = typed.trim();
  const kind = classifyInput(t);
  const notes = cleanNotes(opts.notes);

  // --- 1. the official homepage
  step({ id: "homepage", label: "official website", status: "running" });
  let site: SiteDigest | null = null;
  let fromName = kind === "name";
  let homepageError: ScrapeError | null = null;
  try {
    const r = await resolve(t, hints);
    site = r.site;
    fromName = r.fromName;
    step({ id: "homepage", label: "official website", status: "ok", note: `${site.domain}, ${site.via === "google" ? "read through google's fetcher" : "read directly"}` });
  } catch (e) {
    if (!(e instanceof ScrapeError)) throw e;
    // a site that doesn't exist, a parked domain or a private address is a real error, not something to research around
    if (!e.blocked) {
      step({ id: "homepage", label: "official website", status: "failed", note: e.message });
      throw e;
    }
    homepageError = e;
    step({ id: "homepage", label: "official website", status: "failed", note: `${e.message.replace(/\. (try|paste|check).*$/, "")}. checking public sources instead` });
  }

  // what to call the brand and which site is officially theirs, for matching other sources
  let domain = site?.domain || homepageError?.domain;
  if (!domain && kind !== "name") {
    try {
      domain = pageId(normalizeUrl(t));
    } catch {
      // not a usable link
    }
  }
  const name = site?.name || (kind === "name" ? t.toLowerCase().replace(/\s+/g, " ").slice(0, 24) : (domain || t).split(".")[0]);

  // --- 2. public sources (in parallel; one failing never stops the others)
  const fallback = !site;
  const evidence: Evidence[] = [];
  if (site) {
    evidence.push({
      kind: site.via === "google" ? "homepage-google" : "homepage",
      title: site.title || site.domain,
      url: site.url,
      source: site.domain,
      text: cut([site.title, site.description, site.h1.join(" | ")].filter(Boolean).join(". "), 500) || site.domain,
      retrieved: today(),
    });
  }
  const runs = providers
    .filter((p) => fallback || !p.fallbackOnly)
    .map(async (p) => {
      if (!p.available()) {
        step({ id: p.id, label: p.label, status: "skipped", note: "not configured on this server" });
        return [];
      }
      step({ id: p.id, label: p.label, status: "running" });
      try {
        const found = await p.research({ name, domain });
        step({ id: p.id, label: p.label, status: found.length ? "ok" : "empty", note: found.length ? `${found.length} source${found.length > 1 ? "s" : ""}` : "nothing about this exact brand" });
        return found;
      } catch (e) {
        step({ id: p.id, label: p.label, status: "failed", note: e instanceof Error ? e.message : "failed" });
        return [];
      }
    });
  for (const found of await Promise.all(runs)) evidence.push(...found);

  // --- 3. the brand's own social profiles
  // wikidata is community-edited and sometimes wrong, so its handles must carry the brand's name
  // (a youtube channel id can't, so its channel title is checked once read)
  const core = [squash(name), squash((domain || "").split("/")[0].split(".")[0])].filter((c) => c.length >= 3);
  const named = (s: string) => core.some((c) => squash(s).includes(c));
  const listed = evidence
    .filter((e) => e.kind === "profile" && e.verified)
    .flatMap((e) => e.socials || [])
    .filter((s) => s.platform === "youtube" || named(s.handle));
  const handles = mergeHandles(site?.socials, listed);
  await Promise.all(
    (opts.socialReaders ?? SOCIAL_READERS).map(async (r) => {
      const id = `social-${r.platform}`;
      const h = handles.find((s) => s.platform === r.platform);
      if (!h) return step({ id, label: r.label, status: "empty", note: `no ${r.platform} account linked from the homepage or a matching public profile` });
      if (!r.available()) return step({ id, label: r.label, status: "skipped", note: `${h.handle} found, not read: no ${r.platform} api access on this server` });
      step({ id, label: r.label, status: "running", note: h.handle });
      try {
        const got = await r.read(h);
        if (!got) return step({ id, label: r.label, status: "empty", note: `${h.handle}: no public profile the official api can read` });
        if (h.found === "wikidata" && !named(got.evidence.title)) {
          handles.splice(handles.indexOf(h), 1);
          return step({ id, label: r.label, status: "empty", note: `${h.handle}: profile name doesn't match ${name}, not used` });
        }
        evidence.push(got.evidence);
        h.read = true;
        h.stat = got.stat;
        step({ id, label: r.label, status: "ok", note: `${h.handle} · ${got.stat}` });
      } catch (e) {
        step({ id, label: r.label, status: "failed", note: `${h.handle}: ${e instanceof Error ? e.message : "failed"}` });
      }
    }),
  );

  // --- 4. the user's own notes
  if (notes) {
    evidence.push({ kind: "user", title: "your notes", source: "you", text: notes, retrieved: today() });
    step({ id: "user", label: "your notes", status: "ok", note: `${notes.split(/\s+/).length} words, marked as yours` });
  }

  const extra = evidence.filter((e) => e.kind !== "homepage" && e.kind !== "homepage-google");
  if (!site) {
    if (words(extra) < MIN_WORDS) {
      const missing = ["what the brand sells", "who it's for", "how it describes itself (its tagline or about text)"];
      throw new NeedsInfoError(
        `${domain ? `couldn't read ${domain}` : `couldn't find a website for ${name}`}, and public sources don't say enough about it to judge fairly. paste a short description or its about text and we'll use that.`,
        name,
        missing,
      );
    }
    site = digestFromEvidence(name, domain, extra, !!notes && extra.every((e) => e.kind === "user"));
  } else {
    site.evidence = extra;
  }
  site.socials = handles;

  const verifiedProfile = extra.some((e) => e.kind === "profile" && e.verified);
  const confidence: BrandResearch["confidence"] =
    site.via === "direct" || site.via === "google" ? (verifiedProfile ? "high" : "medium") : verifiedProfile && extra.some((e) => e.kind === "search-summary" || e.kind === "snippet") ? "medium" : "low";

  return {
    site,
    typed: t,
    fromName,
    research: { name: site.name, domain: site.domain, via: site.via || "direct", confidence, evidence, steps: [...steps.values()], at: today() },
  };
}

/** when the homepage can't be read, the judge gets the public sources in the same shape */
function digestFromEvidence(name: string, domain: string | undefined, ev: Evidence[], userOnly: boolean): SiteDigest {
  const profile = ev.find((e) => e.kind === "profile");
  const dom = domain || `${squash(name) || "brand"}`;
  return {
    url: domain ? `https://${domain}` : "",
    domain: dom,
    name,
    title: profile ? profile.title.replace(/ · wikipedia$/, "") : name,
    description: cut(ev[0].text, 300),
    h1: [],
    h2: [],
    ctas: [],
    paragraphs: ev.slice(0, 6).map((e) => cut(e.text, 280)),
    hasOgImage: false,
    via: userOnly ? "user" : "search",
    socials: [],
    evidence: ev,
  };
}
