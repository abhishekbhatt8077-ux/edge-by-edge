import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { researchBrand } from "../src/lib/research/engine";
import { wikipedia } from "../src/lib/research/providers/wikipedia";
import { bareHandle, compact, mergeHandles } from "../src/lib/research/social/handles";
import { ScrapeError, type SiteDigest } from "../src/lib/scrape";
import type { Resolved } from "../src/lib/resolve";
import type { Social, SourceStep } from "../src/lib/types";

// Social profiles with every network call faked: which handles we trust, which apis we call,
// and what happens when a key is missing, rejected, or the account can't be read.

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
const realFetch = globalThis.fetch;
let calls: string[] = [];
function mockFetch(h: Handler) {
  calls = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    return h(url, init);
  }) as typeof fetch;
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

const savedEnv = { ...process.env };
beforeEach(() => {
  for (const k of ["YOUTUBE_API_KEY", "X_BEARER_TOKEN", "INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_BUSINESS_ID", "GEMINI_API_KEY", "TAVILY_API_KEY", "BRAVE_SEARCH_API_KEY"]) delete process.env[k];
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const socials: Social[] = [
  { platform: "instagram", handle: "@boat.nirvana", url: "https://instagram.com/boat.nirvana" },
  { platform: "youtube", handle: "@boatlifestyle", url: "https://www.youtube.com/@boatlifestyle" },
  { platform: "x", handle: "@RockWithboAt", url: "https://x.com/RockWithboAt" },
];
const homepage =
  (domain: string, links: Social[]) =>
  async (t: string): Promise<Resolved> => ({
    typed: t,
    fromName: false,
    site: { url: `https://${domain}`, domain, name: domain.split(".")[0], title: "boAt", description: "audio for the bold", h1: ["plug into nirvana"], h2: [], ctas: [], paragraphs: [], hasOgImage: true, via: "direct", socials: links } as SiteDigest,
  });

const youtubeApi: Handler = (url) => {
  if (url.includes("/youtube/v3/channels")) {
    return json({ items: [{ id: "UC1234567890123456789012", snippet: { title: "boAt", description: "plug into nirvana", customUrl: "@boatlifestyle" }, statistics: { subscriberCount: "1234567", videoCount: "820", viewCount: "99000000" }, contentDetails: { relatedPlaylists: { uploads: "UU1234567890123456789012" } } }] });
  }
  if (url.includes("/youtube/v3/playlistItems")) return json({ items: [{ snippet: { title: "airdopes 141: 42 hours of play", publishedAt: "2026-11-30T10:00:00Z" } }] });
  return json({}, 404);
};

test("handles: the homepage's links win, wikidata only fills missing networks, bad handles never reach an api", () => {
  const merged = mergeHandles([socials[0]], [
    { platform: "instagram", handle: "@someone_else", url: "https://instagram.com/someone_else", found: "wikidata" },
    { platform: "x", handle: "@boat_x", url: "https://x.com/boat_x", found: "wikidata" },
  ]);
  assert.deepEqual(merged.map((s) => `${s.platform}:${s.handle}:${s.found}`), ["instagram:@boat.nirvana:homepage", "x:@boat_x:wikidata"]);
  assert.equal(bareHandle("x", "@RockWithboAt"), "RockWithboAt");
  for (const bad of ["../admin", "a b", "x?y=1", "@" + "a".repeat(16)]) assert.equal(bareHandle("x", bad), null, bad);
  assert.equal(compact(1234567), "1.2M");
  assert.equal(compact(9400), "9.4K");
});

test("youtube is read through the official api; instagram and x without keys are skipped, never scraped", async () => {
  process.env.YOUTUBE_API_KEY = "yt-test";
  mockFetch(youtubeApi);
  const steps: SourceStep[] = [];
  const r = await researchBrand("boat-lifestyle.com", {}, { resolve: homepage("boat-lifestyle.com", socials), providers: [], onStep: (s) => steps.push(s) });

  const yt = r.research.evidence.find((e) => e.kind === "social" && e.platform === "youtube")!;
  assert.ok(yt, "youtube evidence");
  assert.match(yt.text, /1\.2M subscribers/);
  assert.match(yt.text, /airdopes 141/);
  assert.equal(r.site.socials?.find((s) => s.platform === "youtube")?.stat, "1.2M subscribers");
  assert.equal(r.site.socials?.find((s) => s.platform === "youtube")?.read, true);

  const last = (id: string) => [...steps].reverse().find((s) => s.id === id)!;
  assert.equal(last("social-youtube").status, "ok");
  assert.equal(last("social-instagram").status, "skipped");
  assert.match(last("social-instagram").note!, /@boat\.nirvana found, not read/);
  assert.equal(last("social-x").status, "skipped");
  assert.equal(r.site.socials?.find((s) => s.platform === "x")?.read, undefined);
  // only the youtube api host was called: no instagram.com or x.com pages
  assert.ok(calls.every((u) => u.startsWith("https://www.googleapis.com/youtube/v3/")), calls.join("\n"));
});

let wikidataInstagram = "zomato";
test("a blocked homepage still gets the brand's instagram from its verified wikidata entry, and that's enough to judge", async () => {
  process.env.INSTAGRAM_ACCESS_TOKEN = "ig-test";
  process.env.INSTAGRAM_BUSINESS_ID = "17841400000000000";
  mockFetch((url) => {
    if (url.includes("en.wikipedia.org/w/api.php")) {
      return json({ query: { pages: { "1": { title: "Zomato", index: 1, extract: "Zomato is an Indian company.", description: "Indian food delivery company", fullurl: "https://en.wikipedia.org/wiki/Zomato", pageprops: { wikibase_item: "Q8072169" } } } } });
    }
    if (url.includes("wikidata.org")) {
      const prop = new URL(url).searchParams.get("property");
      if (prop === "P856") return json({ claims: { P856: [{ mainsnak: { datavalue: { value: "https://www.zomato.com" } } }] } });
      if (prop === "P2003") return json({ claims: { P2003: [{ rank: "normal", mainsnak: { datavalue: { value: wikidataInstagram } } }] } });
      return json({ claims: {} });
    }
    if (url.startsWith("https://graph.facebook.com/")) {
      assert.match(url, /business_discovery\.username\(zomato\)/);
      return json({
        business_discovery: {
          username: "zomato",
          name: "zomato",
          biography: "india's favourite food delivery app. better food for more people.",
          followers_count: 2100000,
          media_count: 6400,
          media: { data: [{ caption: "when the biryani arrives before the guests do", timestamp: "2026-12-01T09:00:00+0000", like_count: 41000 }, { caption: "rate your monday: 1 to paneer tikka", timestamp: "2026-11-28T09:00:00+0000", like_count: 22000 }] },
        },
      });
    }
    return json({}, 404);
  });
  const steps: SourceStep[] = [];
  const r = await researchBrand("zomato.com", {}, {
    resolve: async () => {
      throw new ScrapeError("found it at zomato.com, but it said no (403). try another link", true, "zomato.com");
    },
    providers: [wikipedia],
    onStep: (s) => steps.push(s),
  });
  assert.equal(r.site.via, "search");
  const ig = r.research.evidence.find((e) => e.platform === "instagram")!;
  assert.match(ig.text, /2\.1M followers/);
  assert.match(ig.text, /biryani arrives/);
  assert.deepEqual(r.site.socials?.map((s) => `${s.platform}:${s.handle}:${s.found}:${!!s.read}`), ["instagram:@zomato:wikidata:true"]);
  assert.equal([...steps].reverse().find((s) => s.id === "social-youtube")?.status, "empty");
  // the token goes in a header, never in the url
  assert.ok(!calls.some((u) => u.includes("ig-test")));
});

test("a rejected x key fails only that step; an instagram account the api can't read is reported as empty", async () => {
  process.env.X_BEARER_TOKEN = "x-test";
  process.env.INSTAGRAM_ACCESS_TOKEN = "ig-test";
  process.env.INSTAGRAM_BUSINESS_ID = "17841400000000000";
  mockFetch((url) => {
    if (url.startsWith("https://api.x.com/")) return json({ title: "Unauthorized" }, 401);
    if (url.startsWith("https://graph.facebook.com/")) return json({ error: { message: "Invalid user id", code: 110 } }, 400);
    return json({}, 404);
  });
  const steps: SourceStep[] = [];
  const r = await researchBrand("boat-lifestyle.com", {}, { resolve: homepage("boat-lifestyle.com", socials), providers: [], onStep: (s) => steps.push(s) });
  const last = (id: string) => [...steps].reverse().find((s) => s.id === id)!;
  assert.equal(last("social-x").status, "failed");
  assert.match(last("social-x").note!, /key rejected/);
  assert.equal(last("social-instagram").status, "empty");
  assert.equal(last("social-youtube").status, "skipped");
  assert.equal(r.research.evidence.filter((e) => e.kind === "social").length, 0);
  assert.equal(r.site.title, "boAt"); // the homepage result is untouched
});

test("old youtube /c/ links are looked up by handle, channel links by id", async () => {
  process.env.YOUTUBE_API_KEY = "yt-test";
  mockFetch(youtubeApi);
  await researchBrand("boat-lifestyle.com", {}, { resolve: homepage("boat-lifestyle.com", [{ platform: "youtube", handle: "boatlifestyle", url: "https://www.youtube.com/c/boatlifestyle" }]), providers: [] });
  assert.ok(calls.some((u) => u.includes("forHandle=%40boatlifestyle")), calls.join("\n"));
  mockFetch(youtubeApi);
  await researchBrand("boat-lifestyle.com", {}, { resolve: homepage("boat-lifestyle.com", [{ platform: "youtube", handle: "channel", url: "https://www.youtube.com/channel/UC1234567890123456789012" }]), providers: [] });
  assert.ok(calls.some((u) => u.includes("id=UC1234567890123456789012")), calls.join("\n"));
});

test("a wikidata handle that doesn't carry the brand's name is ignored (community data can be wrong)", async () => {
  process.env.INSTAGRAM_ACCESS_TOKEN = "ig-test";
  process.env.INSTAGRAM_BUSINESS_ID = "17841400000000000";
  wikidataInstagram = "cxq1jnlpkwc";
  try {
    mockFetch((url) => {
      if (url.includes("en.wikipedia.org/w/api.php")) {
        return json({ query: { pages: { "1": { title: "Zomato", index: 1, extract: "Zomato is an Indian multinational restaurant aggregator and food delivery company founded in 2008 by Deepinder Goyal and Pankaj Chaddah, serving customers across hundreds of Indian cities today.", description: "Indian food delivery company", fullurl: "https://en.wikipedia.org/wiki/Zomato", pageprops: { wikibase_item: "Q8073715" } } } } });
      }
      if (url.includes("wikidata.org")) {
        const prop = new URL(url).searchParams.get("property");
        if (prop === "P856") return json({ claims: { P856: [{ mainsnak: { datavalue: { value: "https://www.zomato.com" } } }] } });
        if (prop === "P2003") return json({ claims: { P2003: [{ rank: "normal", mainsnak: { datavalue: { value: wikidataInstagram } } }] } });
        return json({ claims: {} });
      }
      return json({}, 404);
    });
    const r = await researchBrand("zomato.com", {}, {
      resolve: async () => {
        throw new ScrapeError("found it at zomato.com, but it said no (403). try another link", true, "zomato.com");
      },
      providers: [wikipedia],
    });
    assert.deepEqual(r.site.socials, []);
    assert.ok(!calls.some((u) => u.startsWith("https://graph.facebook.com/")), "the wrong handle was never looked up");
  } finally {
    wikidataInstagram = "zomato";
  }
});
