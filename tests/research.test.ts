import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { NeedsInfoError, classifyInput, cleanNotes, researchBrand } from "../src/lib/research/engine";
import { ScrapeError, type SiteDigest } from "../src/lib/scrape";
import type { Resolved } from "../src/lib/resolve";
import type { SourceStep } from "../src/lib/types";

// The research engine with every network call replaced by a fake, so these run offline and
// prove what happens when sites block us, providers fail, keys are missing or names are ambiguous.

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
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.TAVILY_API_KEY;
  delete process.env.BRAVE_SEARCH_API_KEY;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const blocked = (domain: string) => async (): Promise<Resolved> => {
  throw new ScrapeError(`found it at ${domain}, but it said no (403). try another link`, true, domain);
};
const homepage = (domain: string): ((t: string) => Promise<Resolved>) => async (t) => ({
  typed: t,
  fromName: false,
  site: { url: `https://${domain}`, domain, name: domain.split(".")[0], title: "Order food online", description: "food delivery near you", h1: ["hungry?"], h2: [], ctas: [], paragraphs: [], hasOgImage: true, via: "direct", socials: [] } as SiteDigest,
});

// a wikipedia search answer and wikidata "official website" claims
function wiki(pages: { title: string; qid: string; extract: string; description?: string }[], sites: Record<string, string | undefined>): Handler {
  return (url) => {
    if (url.includes("en.wikipedia.org/w/api.php")) {
      return json({ query: { pages: Object.fromEntries(pages.map((p, i) => [String(i + 1), { title: p.title, index: i + 1, extract: p.extract, description: p.description, fullurl: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title)}`, pageprops: { wikibase_item: p.qid } }])) } });
    }
    if (url.includes("wikidata.org")) {
      const qid = new URL(url).searchParams.get("entity")!;
      const site = sites[qid];
      return json({ claims: site ? { P856: [{ mainsnak: { datavalue: { value: site } } }] } : {} });
    }
    return json({}, 404);
  };
}

const groundedGemini = (facts: object, chunks = [{ web: { uri: "https://vertexaisearch.example/r1", title: "economictimes.com" } }]) =>
  json({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(facts) + "\n```" }] }, groundingMetadata: { groundingChunks: chunks } }] });

const ZOMATO_PAGE = { title: "Zomato", qid: "Q8073715", description: "Indian food delivery service", extract: "Zomato is an Indian online food ordering and delivery company founded in 2008 and based in Gurgaon. It lists restaurants and delivers food in hundreds of cities." };

test("classifies what was typed", () => {
  assert.equal(classifyInput("zomato"), "name");
  assert.equal(classifyInput("zomato.com"), "domain");
  assert.equal(classifyInput("https://www.zomato.com/delhi"), "url");
  assert.equal(classifyInput("tata cliq"), "name");
});

test("user notes are plain text, bounded", () => {
  assert.equal(cleanNotes("<b>hello</b>\u0007 <script>x</script>world"), "hello x world");
  assert.equal(cleanNotes("a".repeat(5000)).length, 2000);
  assert.equal(cleanNotes(42), "");
});

test("blocked homepage (zomato case): falls back to the verified public profile and grounded search", async () => {
  const w = wiki([ZOMATO_PAGE], { Q8073715: "https://www.zomato.com/" });
  mockFetch((url, init) => (url.includes("generativelanguage") ? groundedGemini({ found: true, overview: "Zomato is a food delivery platform.", competitors: ["Swiggy"], recent: [{ date: "2025", what: "renamed parent to Eternal" }] }) : w(url, init)));
  const steps: SourceStep[] = [];
  const r = await researchBrand("zomato.com", {}, { resolve: blocked("zomato.com"), onStep: (s) => steps.push(s) });

  assert.equal(r.site.via, "search");
  assert.equal(r.site.domain, "zomato.com");
  const kinds = r.research.evidence.map((e) => e.kind);
  assert.deepEqual(kinds, ["profile", "search-summary"]);
  assert.equal(r.research.evidence[0].verified, true, "wikidata's official site matches zomato.com");
  assert.equal(r.research.evidence[1].links?.[0].title, "economictimes.com", "search summary lists the results it came from");
  assert.equal(r.research.confidence, "medium");
  // nothing pretends the homepage was read
  assert.ok(!kinds.includes("homepage"));
  const last = (id: string) => [...steps].reverse().find((s) => s.id === id)?.status;
  assert.equal(last("homepage"), "failed");
  assert.equal(last("wikipedia"), "ok");
  assert.equal(last("google-search"), "ok");
  assert.equal(last("tavily"), "skipped", "paid providers without keys are reported as skipped");
  assert.equal(last("brave"), "skipped");
  assert.match(r.site.paragraphs.join(" "), /food ordering and delivery/);
});

test("similarly named entities: only the article whose official site matches is used", async () => {
  mockFetch(
    wiki(
      [
        { title: "Mars", qid: "Q111", description: "Fourth planet from the Sun", extract: "Mars is the fourth planet from the Sun and the second-smallest planet in the Solar System, often called the red planet." },
        { title: "Mars Inc.", qid: "Q2", description: "American food manufacturing company", extract: "Mars, Incorporated is an American multinational manufacturer of confectionery, pet food, and other food products." },
      ],
      { Q2: "https://www.mars.com/" },
    ),
  );
  const r = await researchBrand("mars.com", {}, { resolve: homepage("mars.com") });
  const profile = r.research.evidence.find((e) => e.kind === "profile");
  assert.ok(profile, "found a profile");
  assert.match(profile!.title, /Mars Inc/);
  assert.equal(profile!.verified, true);
});

test("a same-named article pointing at a different site is rejected, never used", async () => {
  const w = wiki([{ title: "Mars Inc.", qid: "Q2", description: "American food manufacturing company", extract: "Mars, Incorporated is an American multinational manufacturer of confectionery." }], { Q2: "https://93.184.216.34/" });
  // the listed site doesn't redirect to marsbikes.in either
  mockFetch((url, init) => (url.startsWith("https://93.184.216.34") ? new Response("ok", { status: 200 }) : url.includes("generativelanguage") ? json({}, 429) : w(url, init)));
  await assert.rejects(
    researchBrand("marsbikes.in", {}, { resolve: blocked("marsbikes.in") }),
    (e: unknown) => e instanceof NeedsInfoError && /don't say enough/.test(e.message),
  );
});

test("every provider failing: asks the user instead of inventing; their notes then carry the fight, labelled", async () => {
  mockFetch(() => json({ error: "down" }, 503));
  const steps: SourceStep[] = [];
  await assert.rejects(researchBrand("bigbasket", {}, { resolve: blocked("bigbasket.com"), onStep: (s) => steps.push(s) }), NeedsInfoError);
  assert.equal([...steps].reverse().find((s) => s.id === "wikipedia")?.status, "failed");
  assert.equal([...steps].reverse().find((s) => s.id === "google-search")?.status, "failed");

  const notes = "BigBasket is an online grocery store for families in Indian cities, owned by Tata. It sells fruit, vegetables and staples with scheduled and 10 minute delivery.";
  const r = await researchBrand("bigbasket", {}, { resolve: blocked("bigbasket.com"), notes });
  assert.equal(r.site.via, "user");
  assert.equal(r.research.confidence, "low");
  assert.deepEqual(r.research.evidence.map((e) => e.kind), ["user"]);
});

test("search answers without search results behind them are dropped", async () => {
  const w = wiki([], {});
  mockFetch((url, init) => (url.includes("generativelanguage") ? groundedGemini({ found: true, overview: "made up" }, []) : w(url, init)));
  const steps: SourceStep[] = [];
  await assert.rejects(researchBrand("tiny startup", {}, { resolve: blocked("tinystartup.io"), onStep: (s) => steps.push(s) }), NeedsInfoError);
  const g = [...steps].reverse().find((s) => s.id === "google-search");
  assert.equal(g?.status, "failed");
  assert.match(g?.note || "", /backed by search results/);
});

test("missing api keys: search sources are skipped, the free profile still runs", async () => {
  delete process.env.GEMINI_API_KEY;
  mockFetch(wiki([ZOMATO_PAGE], { Q8073715: "https://www.zomato.com/" }));
  const steps: SourceStep[] = [];
  const r = await researchBrand("zomato.com", {}, { resolve: blocked("zomato.com"), onStep: (s) => steps.push(s) });
  assert.equal([...steps].reverse().find((s) => s.id === "google-search")?.status, "skipped");
  assert.equal(r.research.evidence[0].kind, "profile");
  assert.ok(!calls.some((u) => u.includes("generativelanguage")), "no gemini call without a key");
});

test("an invalid or non-existent site is a real error: no research around it", async () => {
  mockFetch(() => json({}, 500));
  await assert.rejects(
    researchBrand("nosuchbrand-xyz.com", {}, {
      resolve: async () => {
        throw new ScrapeError("couldn't find a live website at nosuchbrand-xyz.com. check the link");
      },
    }),
    (e: unknown) => e instanceof ScrapeError && !(e instanceof NeedsInfoError),
  );
  assert.equal(calls.length, 0, "no provider was asked about a site that doesn't exist");
});

test("readable homepage: paid/search fallbacks don't run, the free profile adds context", async () => {
  mockFetch(wiki([ZOMATO_PAGE], { Q8073715: "https://zomato.com" }));
  process.env.TAVILY_API_KEY = "x";
  const steps: SourceStep[] = [];
  const r = await researchBrand("zomato.com", {}, { resolve: homepage("zomato.com"), onStep: (s) => steps.push(s) });
  assert.equal(r.site.via, "direct");
  assert.equal(r.research.confidence, "high");
  assert.ok(!steps.some((s) => s.id === "tavily" || s.id === "google-search"));
  assert.equal(r.site.evidence?.[0].kind, "profile", "extra sources reach the judge");
});
