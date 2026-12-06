/** POST json and always come back with readable data or a friendly error, never "Unexpected token" or "Failed to fetch" */
export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; error: string; data: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  } catch {
    if (signal?.aborted) return { ok: false, error: "cancelled", data: { aborted: true } };
    return { ok: false, error: "couldn't reach edge by edge. check your connection and try again.", data: {} };
  }
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    // a timeout or crash page from the host, not our json
  }
  if (res.ok && Object.keys(data).length) return { ok: true, data: data as T };
  const fallback = res.status === 504 ? "that took too long. try again, or try two other brands." : res.status === 429 ? "easy, champ. too many tries in a minute. try again shortly." : "the toaster jammed. try again.";
  return { ok: false, error: typeof data.error === "string" ? data.error : fallback, data };
}

type Outcome<T> = { ok: true; data: T } | { ok: false; error: string; data: Record<string, unknown> };

/**
 * POST and read a stream of progress events (one json object per line) until "done" or "error".
 * onEvent gets every progress line as it arrives. Falls back to plain json when the server answers without a stream
 * (rate limits, bad requests), so the caller always gets one readable outcome.
 */
export async function postStream<T>(url: string, body: Record<string, unknown>, onEvent: (e: Record<string, unknown>) => void, signal?: AbortSignal): Promise<Outcome<T>> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: true }), signal });
  } catch {
    if (signal?.aborted) return { ok: false, error: "cancelled", data: { aborted: true } };
    return { ok: false, error: "couldn't reach edge by edge. check your connection and try again.", data: {} };
  }
  if (!res.body || !(res.headers.get("content-type") || "").includes("ndjson")) {
    let data: Record<string, unknown> = {};
    try {
      data = await res.json();
    } catch {}
    if (res.ok && Object.keys(data).length) return { ok: true, data: data as T };
    const fallback = res.status === 504 ? "that took too long. try again, or try two other brands." : res.status === 429 ? "easy, champ. too many tries in a minute. try again shortly." : "the toaster jammed. try again.";
    return { ok: false, error: typeof data.error === "string" ? data.error : fallback, data };
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let o: Record<string, unknown>;
        try {
          o = JSON.parse(line);
        } catch {
          continue;
        }
        if (o.t === "done") return { ok: true, data: o as T };
        if (o.t === "error") return { ok: false, error: typeof o.error === "string" ? o.error : "the toaster jammed. try again.", data: o };
        onEvent(o);
      }
      if (done) break;
    }
  } catch {
    if (signal?.aborted) return { ok: false, error: "cancelled", data: { aborted: true } };
  }
  return { ok: false, error: "the connection dropped before the result came back. try again.", data: { dropped: true } };
}
