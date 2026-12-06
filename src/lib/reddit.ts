import type { RedditPost } from "./types";

// What real people say: recent reddit threads that mention the brand.
// Uses reddit's official API (an app-only OAuth token), so it only runs when
// REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET are set. Without them we skip it
// and say so, rather than guessing what reddit thinks.

const UA = "web:edge-by-edge:v1.0 (brand fight web toy)";
let token: { value: string; until: number } | null = null;

export const redditOn = () => !!(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET);

async function getToken(): Promise<string> {
  if (token && Date.now() < token.until) return token.value;
  const basic = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(6_000),
  });
  if (!res.ok) throw new Error(`reddit token ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
  return token.value;
}

const cache = new Map<string, { at: number; posts: RedditPost[] }>();

/** up to 6 threads from the last year whose title or text names the brand. null = reddit not connected or unavailable */
export async function redditBuzz(brand: string, domain: string): Promise<RedditPost[] | null> {
  if (!redditOn()) return null;
  const key = domain;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * 60 * 60_000) return hit.posts;
  try {
    const q = encodeURIComponent(`"${brand}" OR "${domain}"`);
    const res = await fetch(`https://oauth.reddit.com/search?q=${q}&sort=relevance&t=year&limit=25&type=link&raw_json=1`, {
      headers: { authorization: `Bearer ${await getToken()}`, "user-agent": UA },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) throw new Error(`reddit search ${res.status}`);
    const j = (await res.json()) as { data?: { children?: { data: { title: string; selftext?: string; subreddit: string; score: number; num_comments: number; permalink: string; over_18?: boolean } }[] } };
    const name = brand.toLowerCase();
    const posts = (j.data?.children || [])
      .map((c) => c.data)
      .filter((p) => !p.over_18 && `${p.title} ${p.selftext || ""}`.toLowerCase().includes(name))
      .sort((a, b) => b.num_comments + b.score - (a.num_comments + a.score))
      .slice(0, 6)
      .map((p) => ({ title: p.title.slice(0, 140), subreddit: p.subreddit, score: p.score, comments: p.num_comments, url: `https://www.reddit.com${p.permalink}` }));
    cache.set(key, { at: Date.now(), posts });
    return posts;
  } catch (e) {
    console.error("reddit buzz failed", e);
    return null;
  }
}
