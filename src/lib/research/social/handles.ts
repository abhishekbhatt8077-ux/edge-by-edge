import type { Social } from "@/lib/types";
import { getJson } from "../net";

// Which social accounts are really the brand's own.
// We only trust two places: links on the brand's own homepage, and the handles listed on a
// Wikidata entry whose official website matches the brand. A handle found anywhere else is ignored.

const UA = { "user-agent": "edge-by-edge/1.0 (brand comparison toy; public api use)", accept: "application/json" };

// the characters each network allows in a handle; anything else never reaches an api url
const VALID: Partial<Record<Social["platform"], RegExp>> = {
  instagram: /^[A-Za-z0-9_.]{1,30}$/,
  x: /^[A-Za-z0-9_]{1,15}$/,
  youtube: /^[A-Za-z0-9_.-]{1,100}$/,
};
const YT_CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;

/** "@zomato" -> "zomato", or null when it isn't a valid handle for that network */
export function bareHandle(platform: Social["platform"], handle: string): string | null {
  const h = handle.trim().replace(/^@/, "");
  const re = VALID[platform];
  return re && re.test(h) ? h : null;
}

/** a youtube channel id (UC…) from a channel url, if the handle points at one */
export function youtubeChannelId(s: Social): string | null {
  const m = s.url.match(/\/channel\/(UC[A-Za-z0-9_-]{22})/);
  return m ? m[1] : null;
}

// wikidata properties: P2003 instagram username, P2002 x username, P2397 youtube channel id
const PROPS: [string, Social["platform"]][] = [
  ["P2003", "instagram"],
  ["P2002", "x"],
  ["P2397", "youtube"],
];

/** official handles listed on a wikidata entry (call only for an entry already matched to the brand) */
export async function wikidataHandles(qid: string): Promise<Social[]> {
  if (!/^Q\d+$/.test(qid)) return [];
  const found = await Promise.all(
    PROPS.map(async ([prop, platform]): Promise<Social | null> => {
      try {
        const j = await getJson<{ claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } }; rank?: string }[]> }>(
          `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=${prop}&format=json`,
          { headers: UA },
          { timeout: 6000, retries: 0 },
        );
        const claims = (j.claims?.[prop] || []).filter((c) => c.rank !== "deprecated");
        const v = (claims.find((c) => c.rank === "preferred") || claims[0])?.mainsnak?.datavalue?.value;
        if (typeof v !== "string") return null;
        if (platform === "youtube") return YT_CHANNEL.test(v) ? { platform, handle: "channel", url: `https://www.youtube.com/channel/${v}`, found: "wikidata" } : null;
        const h = bareHandle(platform, v);
        if (!h) return null;
        return { platform, handle: `@${h}`, url: platform === "x" ? `https://x.com/${h}` : `https://instagram.com/${h}`, found: "wikidata" };
      } catch {
        return null; // a missing handle never stops the research
      }
    }),
  );
  return found.filter((s): s is Social => !!s);
}

/** homepage links win (the brand chose them); wikidata fills the networks the homepage didn't link */
export function mergeHandles(homepage: Social[] = [], wikidata: Social[] = []): Social[] {
  const out: Social[] = homepage.map((s) => ({ ...s, found: s.found || "homepage" }));
  for (const s of wikidata) if (!out.some((o) => o.platform === s.platform)) out.push(s);
  return out;
}

/** 1234567 -> "1.2M" */
export function compact(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}
