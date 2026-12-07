import type { Evidence } from "@/lib/types";
import { finalHost } from "@/lib/scrape";
import { cut, getJson, hostOf, sameSite, squash, today } from "../net";
import type { BrandQuery, Provider } from "./types";
import { wikidataHandles } from "../social/handles";

// Wikipedia + Wikidata: free, public, no key.
// Many brands share a name, so when we know the brand's domain we only accept the article whose
// Wikidata "official website" (P856) is that domain. Without a domain we accept an article only if
// its title is the brand name and it describes a business, and we mark it unverified.

const UA = { "user-agent": "edge-by-edge/1.0 (brand comparison toy; public api use)", accept: "application/json" };

interface WikiPage {
  title: string;
  index?: number;
  extract?: string;
  description?: string;
  fullurl?: string;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
}

const BUSINESS = /\b(company|brand|startup|platform|service|app|application|manufacturer|retailer|business|chain|marketplace|software|corporation|conglomerate|subsidiary|label|store|website|network|provider|maker|firm|enterprise|unicorn)\b/i;

async function officialSite(qid: string): Promise<string | null> {
  const j = await getJson<{ claims?: { P856?: { mainsnak?: { datavalue?: { value?: string } } }[] } }>(
    `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${encodeURIComponent(qid)}&property=P856&format=json`,
    { headers: UA },
    { timeout: 6000 },
  );
  return j.claims?.P856?.[0]?.mainsnak?.datavalue?.value ?? null;
}

export async function findProfile(q: BrandQuery): Promise<{ page: WikiPage; verified: boolean; site: string | null } | null> {
  const search = q.domain ? q.name : `${q.name} company`;
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=5&prop=pageprops|extracts|description|info" +
    "&exintro=1&explaintext=1&exsentences=5&inprop=url&ppprop=wikibase_item|disambiguation&redirects=1&gsrsearch=" +
    encodeURIComponent(search);
  const j = await getJson<{ query?: { pages?: Record<string, WikiPage> } }>(url, { headers: UA });
  const pages = Object.values(j.query?.pages || {})
    .filter((p) => p.pageprops?.disambiguation === undefined && p.extract)
    .sort((x, y) => (x.index ?? 99) - (y.index ?? 99));
  if (!pages.length) return null;

  const name = squash(q.name);
  if (q.domain) {
    // check the official website of the top few articles; the right one must point at the brand's own site
    const top = pages.slice(0, 4).filter((p) => p.pageprops?.wikibase_item);
    const sites = await Promise.all(top.map((p) => officialSite(p.pageprops!.wikibase_item!).catch(() => null)));
    const path = q.domain.includes("/");
    for (let i = 0; i < top.length; i++) {
      const site = sites[i];
      if (!site || !sameSite(site, q.domain)) continue;
      // a sub-brand on its parent's site (swiggy.com/instamart) must also be named in the article title
      if (path && !squash(top[i].title).includes(name)) continue;
      return { page: top[i], verified: true, site };
    }
    // renamed brands: the article titled as the brand may still list its old domain (blinkit -> grofers.com).
    // accept it only if that old site really redirects to the brand's domain today.
    for (let i = 0; i < top.length; i++) {
      const site = sites[i];
      if (!site || !squash(top[i].title).includes(name)) continue;
      const lands = await finalHost(site);
      if (lands && sameSite(lands, q.domain)) return { page: top[i], verified: true, site };
    }
    // no article lists this site. accept one titled exactly as the brand only if it lists NO official site
    // (so nothing contradicts it) and reads like a business; it's shown as a name match, not verified.
    const core = squash(q.domain.split("/")[0].split(".")[0]);
    for (let i = 0; i < top.length; i++) {
      const title = squash(top[i].title);
      if (sites[i] || !(title === name || title === core)) continue;
      if (BUSINESS.test(`${top[i].description || ""} ${top[i].extract || ""}`)) return { page: top[i], verified: false, site: null };
    }
    return null; // never hand back a same-named stranger
  }
  const hit = pages.find((p) => squash(p.title).startsWith(name) && BUSINESS.test(`${p.description || ""} ${p.extract || ""}`));
  return hit ? { page: hit, verified: false, site: hit.pageprops?.wikibase_item ? await officialSite(hit.pageprops.wikibase_item).catch(() => null) : null } : null;
}

export const wikipedia: Provider = {
  id: "wikipedia",
  label: "public company profile (wikipedia)",
  fallbackOnly: false,
  available: () => true,
  async research(q: BrandQuery): Promise<Evidence[]> {
    const found = await findProfile(q);
    if (!found) return [];
    const { page, verified, site } = found;
    // the brand's official social accounts, only from an entry we matched to its own website
    const qid = page.pageprops?.wikibase_item;
    const socials = verified && qid ? await wikidataHandles(qid) : [];
    return [
      {
        kind: "profile",
        title: `${page.title} · wikipedia`,
        url: page.fullurl,
        source: "en.wikipedia.org",
        text: cut([page.description, page.extract].filter(Boolean).join(". ").replace(/\s+/g, " "), 900),
        retrieved: today(),
        verified,
        ...(site ? { links: [{ title: `official site listed: ${hostOf(site)}`, url: site }] } : {}),
        ...(socials.length ? { socials } : {}),
      },
    ];
  },
};
