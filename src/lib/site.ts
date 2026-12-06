export const TEAM_TAG = process.env.NEXT_PUBLIC_TEAM_TAG || "team12";

// Where the "join the waitlist" button finally lands. Every click goes through
// /go/waitlist first so it is counted, then redirects here with the team tag.
export const WAITLIST_URL =
  process.env.WAITLIST_URL ||
  "https://jammie.ai/?utm_source=edgebyedge&utm_medium=webtoy&utm_campaign=thenextbet";

export function waitlistTarget(ref?: string | null) {
  const u = new URL(WAITLIST_URL);
  u.searchParams.set("ref", TEAM_TAG);
  u.searchParams.set("utm_content", TEAM_TAG);
  if (ref) u.searchParams.set("via", ref.slice(0, 40));
  return u.toString();
}

export function siteUrl(reqUrl?: string) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (reqUrl) return new URL(reqUrl).origin;
  return "http://localhost:3000";
}
