import type { Evidence, Social } from "@/lib/types";
import { ProviderError, cut, getJson, today } from "../net";
import { bareHandle, compact, youtubeChannelId } from "./handles";

// Reading a brand's own social profiles, only through each platform's official api.
// No api key on the server means the network is reported as skipped: we never scrape instagram or x
// pages, never log in as anyone and never work around their limits.

export interface SocialRead {
  evidence: Evidence;
  stat: string; // "1.2M followers", shown on the handle chip
}

export interface SocialReader {
  platform: Social["platform"];
  label: string;
  available(): boolean;
  read(s: Social): Promise<SocialRead | null>; // null: no such public account
}

const short = (s: string | undefined, n: number) => cut((s || "").replace(/\s+/g, " ").trim(), n);
const day = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "";
};
const quoteList = (items: string[]) => items.filter(Boolean).join(" / ");

/* --------------------------------- youtube -------------------------------- */
// youtube data api v3 (free key, 10,000 units a day; one channel read costs 2 units)

const YT = "https://www.googleapis.com/youtube/v3";

interface YtChannel {
  id: string;
  snippet?: { title?: string; description?: string; customUrl?: string };
  statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string; viewCount?: string };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
}

export const youtube: SocialReader = {
  platform: "youtube",
  label: "youtube channel",
  available: () => !!process.env.YOUTUBE_API_KEY,
  async read(s) {
    const key = encodeURIComponent(process.env.YOUTUBE_API_KEY || "");
    const id = youtubeChannelId(s);
    const path = s.url.match(/youtube\.com\/(@|c\/|user\/)([A-Za-z0-9_.-]{1,100})/);
    let lookup: string;
    if (id) lookup = `id=${id}`;
    else if (path?.[1] === "user/") lookup = `forUsername=${encodeURIComponent(path[2])}`;
    else {
      const h = bareHandle("youtube", path?.[2] || s.handle);
      if (!h) return null;
      lookup = `forHandle=${encodeURIComponent("@" + h)}`; // old /c/ links usually match the handle
    }
    const j = await getJson<{ items?: YtChannel[] }>(`${YT}/channels?part=snippet,statistics,contentDetails&${lookup}&key=${key}`);
    const ch = j.items?.[0];
    if (!ch) return null;
    let videos: { title: string; at: string }[] = [];
    const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
    if (uploads) {
      try {
        const v = await getJson<{ items?: { snippet?: { title?: string; publishedAt?: string } }[] }>(
          `${YT}/playlistItems?part=snippet&maxResults=5&playlistId=${encodeURIComponent(uploads)}&key=${key}`,
        );
        videos = (v.items || []).map((i) => ({ title: short(i.snippet?.title, 90), at: day(i.snippet?.publishedAt) })).filter((x) => x.title);
      } catch {
        // the channel itself is still worth reporting
      }
    }
    const st = ch.statistics || {};
    const subs = st.hiddenSubscriberCount ? "subscriber count hidden" : `${compact(Number(st.subscriberCount || 0))} subscribers`;
    const title = short(ch.snippet?.title, 60) || s.handle;
    const handle = ch.snippet?.customUrl || s.handle;
    return {
      stat: subs,
      evidence: {
        kind: "social",
        platform: "youtube",
        title: `${title} · youtube`,
        url: `https://www.youtube.com/channel/${ch.id}`,
        source: "youtube.com",
        text: cut(
          [
            `youtube channel "${title}" (${handle}): ${subs}, ${compact(Number(st.videoCount || 0))} videos, ${compact(Number(st.viewCount || 0))} total views.`,
            ch.snippet?.description ? `channel description: "${short(ch.snippet.description, 300)}"` : "",
            videos.length ? `latest videos: ${quoteList(videos.map((x) => `"${x.title}"${x.at ? ` (${x.at})` : ""}`))}` : "",
          ]
            .filter(Boolean)
            .join(" "),
          900,
        ),
        retrieved: today(),
        verified: true,
      },
    };
  },
};

/* ------------------------------------ x ----------------------------------- */
// x api v2 with an app bearer token. recent posts need a plan that allows reading timelines;
// without one we still report the profile.

const X = "https://api.x.com/2";

export const xProfile: SocialReader = {
  platform: "x",
  label: "x (twitter) profile",
  available: () => !!process.env.X_BEARER_TOKEN,
  async read(s) {
    const u = bareHandle("x", s.handle);
    if (!u) return null;
    const headers = { authorization: `Bearer ${process.env.X_BEARER_TOKEN}` };
    let j: { data?: { id: string; name?: string; username?: string; description?: string; public_metrics?: { followers_count?: number; tweet_count?: number } } };
    try {
      j = await getJson(`${X}/users/by/username/${u}?user.fields=description,public_metrics`, { headers });
    } catch (e) {
      if (e instanceof ProviderError && e.status === 404) return null;
      throw e;
    }
    const user = j.data;
    if (!user) return null;
    let posts: string[] = [];
    try {
      const t = await getJson<{ data?: { text?: string; created_at?: string; public_metrics?: { like_count?: number } }[] }>(
        `${X}/users/${encodeURIComponent(user.id)}/tweets?max_results=5&exclude=retweets,replies&tweet.fields=created_at,public_metrics`,
        { headers },
        { retries: 0 },
      );
      posts = (t.data || []).map((p) => `"${short(p.text, 140)}"${p.created_at ? ` (${day(p.created_at)}, ${compact(p.public_metrics?.like_count || 0)} likes)` : ""}`);
    } catch {
      // many x plans don't include timelines; the profile alone is still real data
    }
    const m = user.public_metrics || {};
    const stat = `${compact(m.followers_count || 0)} followers`;
    return {
      stat,
      evidence: {
        kind: "social",
        platform: "x",
        title: `@${user.username || u} · x`,
        url: `https://x.com/${user.username || u}`,
        source: "x.com",
        text: cut(
          [
            `x profile "${short(user.name, 50)}" (@${user.username || u}): ${stat}, ${compact(m.tweet_count || 0)} posts.`,
            user.description ? `bio: "${short(user.description, 200)}"` : "",
            posts.length ? `recent posts: ${quoteList(posts)}` : "",
          ]
            .filter(Boolean)
            .join(" "),
          900,
        ),
        retrieved: today(),
        verified: true,
      },
    };
  },
};

/* -------------------------------- instagram ------------------------------- */
// instagram graph api "business discovery": with your own instagram business account and a
// meta access token, it returns the public profile of another business or creator account.
// personal accounts can't be read this way, and we don't try any other way.

const GRAPH = "https://graph.facebook.com/v21.0";

export const instagram: SocialReader = {
  platform: "instagram",
  label: "instagram profile",
  available: () => !!process.env.INSTAGRAM_ACCESS_TOKEN && /^\d+$/.test(process.env.INSTAGRAM_BUSINESS_ID || ""),
  async read(s) {
    const u = bareHandle("instagram", s.handle);
    if (!u) return null;
    const fields = `business_discovery.username(${u}){username,name,biography,followers_count,media_count,media.limit(6){caption,timestamp,like_count,comments_count}}`;
    type Media = { caption?: string; timestamp?: string; like_count?: number; comments_count?: number };
    type Biz = { username?: string; name?: string; biography?: string; followers_count?: number; media_count?: number; media?: { data?: Media[] } };
    let j: { business_discovery?: Biz };
    try {
      j = await getJson(`${GRAPH}/${process.env.INSTAGRAM_BUSINESS_ID}?fields=${encodeURIComponent(fields)}`, {
        headers: { authorization: `Bearer ${process.env.INSTAGRAM_ACCESS_TOKEN}` },
      });
    } catch (e) {
      // meta answers 400 for accounts that don't exist or aren't business/creator accounts
      if (e instanceof ProviderError && e.status === 400) return null;
      throw e;
    }
    const b = j.business_discovery;
    if (!b) return null;
    const posts = (b.media?.data || [])
      .filter((p) => p.caption)
      .slice(0, 5)
      .map((p) => `"${short(p.caption, 140)}"${p.timestamp ? ` (${day(p.timestamp)}, ${compact(p.like_count || 0)} likes)` : ""}`);
    const stat = `${compact(b.followers_count || 0)} followers`;
    return {
      stat,
      evidence: {
        kind: "social",
        platform: "instagram",
        title: `@${b.username || u} · instagram`,
        url: `https://instagram.com/${b.username || u}`,
        source: "instagram.com",
        text: cut(
          [
            `instagram profile "${short(b.name, 50)}" (@${b.username || u}): ${stat}, ${compact(b.media_count || 0)} posts.`,
            b.biography ? `bio: "${short(b.biography, 200)}"` : "",
            posts.length ? `recent posts: ${quoteList(posts)}` : "",
          ]
            .filter(Boolean)
            .join(" "),
          900,
        ),
        retrieved: today(),
        verified: true,
      },
    };
  },
};

export const SOCIAL_READERS: SocialReader[] = [instagram, youtube, xProfile];
