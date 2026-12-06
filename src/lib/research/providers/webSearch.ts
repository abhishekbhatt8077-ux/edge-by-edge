import type { Evidence } from "@/lib/types";
import { cut, getJson, hostOf, squash, today } from "../net";
import type { BrandQuery, Provider } from "./types";

// Paid web-search APIs. Each only switches on when its key is in the server environment.
// They return search-result snippets (short excerpts), so evidence is labelled "snippet":
// the full page behind a result is never claimed as read.
//
// Tavily  POST https://api.tavily.com/search        (Authorization: Bearer <TAVILY_API_KEY>)  -> results[{title,url,content}]
// Brave   GET  https://api.search.brave.com/res/v1/web/search?q=  (X-Subscription-Token: <BRAVE_SEARCH_API_KEY>) -> web.results[{title,url,description}]
// Exa was considered: its search also needs a paid key and overlaps with these two, so it isn't wired in.

const strip = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

function toEvidence(q: BrandQuery, rows: { title?: string; url?: string; text?: string }[], provider: string): Evidence[] {
  const name = squash(q.name);
  return rows
    .filter((r) => r.url && r.text && /^https?:\/\//.test(r.url))
    // keep results that are actually about the brand
    .filter((r) => squash(`${r.title} ${r.text} ${r.url}`).includes(name))
    .slice(0, 4)
    .map((r) => ({
      kind: "snippet" as const,
      title: cut(strip(r.title || hostOf(r.url!)), 110),
      url: r.url,
      source: `${hostOf(r.url!)} via ${provider}`,
      text: cut(strip(r.text!), 420),
      retrieved: today(),
    }));
}

const query = (q: BrandQuery) => `${q.name}${q.domain ? ` ${q.domain.split("/")[0]}` : ""} company products customers`;

export const tavily: Provider = {
  id: "tavily",
  label: "web search (tavily)",
  fallbackOnly: true,
  available: () => !!process.env.TAVILY_API_KEY,
  async research(q) {
    const j = await getJson<{ results?: { title?: string; url?: string; content?: string }[] }>("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
      body: JSON.stringify({ query: query(q), search_depth: "basic", max_results: 6, include_answer: false }),
    });
    return toEvidence(q, (j.results || []).map((r) => ({ title: r.title, url: r.url, text: r.content })), "tavily");
  },
};

export const brave: Provider = {
  id: "brave",
  label: "web search (brave)",
  fallbackOnly: true,
  available: () => !!process.env.BRAVE_SEARCH_API_KEY,
  async research(q) {
    const j = await getJson<{ web?: { results?: { title?: string; url?: string; description?: string }[] } }>(
      `https://api.search.brave.com/res/v1/web/search?count=6&q=${encodeURIComponent(query(q))}`,
      { headers: { accept: "application/json", "x-subscription-token": process.env.BRAVE_SEARCH_API_KEY! } },
    );
    return toEvidence(q, (j.web?.results || []).map((r) => ({ title: r.title, url: r.url, text: r.description })), "brave");
  },
};
