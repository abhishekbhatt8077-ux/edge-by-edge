// Small, shared network rules for research providers: a timeout on every call,
// one retry with backoff for rate limits and server errors, and readable failures.
// Providers only ever call fixed, public API hosts (never a user-supplied URL).

export class ProviderError extends Error {
  constructor(
    msg: string,
    public status = 0,
  ) {
    super(msg);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getJson<T>(url: string, init: RequestInit = {}, { timeout = 8000, retries = 1 }: { timeout?: number; retries?: number } = {}): Promise<T> {
  let last: ProviderError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
    } catch (e) {
      last = new ProviderError(e instanceof Error && e.name === "TimeoutError" ? "timed out" : "unreachable");
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
      throw last;
    }
    if (res.ok) {
      try {
        return (await res.json()) as T;
      } catch {
        throw new ProviderError("sent back something that isn't json", res.status);
      }
    }
    last = new ProviderError(res.status === 429 ? "rate limited" : res.status === 401 || res.status === 403 ? "key rejected" : `answered ${res.status}`, res.status);
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(600 * 2 ** attempt);
      continue;
    }
    throw last;
  }
  throw last ?? new ProviderError("failed");
}

/** "Zomato Ltd." -> "zomatoltd": loose name matching across sources */
export const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** host of a domain-or-page id: "swiggy.com/instamart" -> "swiggy.com" */
export const hostOf = (d: string) => d.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].toLowerCase();

/** same site, allowing subdomains either way: "zomato.com" ~ "www.zomato.com" ~ "blog.zomato.com" */
export function sameSite(a: string, b: string) {
  const x = hostOf(a);
  const y = hostOf(b);
  return !!x && !!y && (x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`));
}

export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export const today = () => new Date().toISOString();
