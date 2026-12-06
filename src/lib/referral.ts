// who sent this visitor, and who they are when they share onward. Used for referral links and waitlist clicks.
export function rid(): string {
  try {
    let id = localStorage.getItem("ebe_rid");
    if (!id) {
      id = Math.random().toString(36).slice(2, 10);
      localStorage.setItem("ebe_rid", id);
    }
    return id;
  } catch {
    return "anon";
  }
}
export function via(): string | null {
  try {
    return sessionStorage.getItem("ebe_via");
  } catch {
    return null;
  }
}
// adds the visitor's referral id to a waitlist link at click time
export function withRef(e: React.MouseEvent<HTMLAnchorElement>) {
  const a = e.currentTarget;
  const u = new URL(a.href, location.origin);
  const r = via();
  if (r) u.searchParams.set("ref", r); // who brought this visitor here
  u.searchParams.set("v", rid()); // this visitor (anonymous)
  a.href = u.toString();
}

/** report a client-side event with this visitor's anonymous id and whoever referred them */
export function track(type: string, meta?: string) {
  try {
    const body = JSON.stringify({ type, ref: via(), visitor: rid(), meta });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    else fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {}
}

/** remember who referred this visitor for the rest of the session; never yourself */
export function acceptReferral(ref: string | null, kind: "referral_open" | "challenge_open") {
  if (!ref) return;
  try {
    if (ref === rid()) return; // you opened your own link
    if (sessionStorage.getItem("ebe_via")) return; // the first referrer of a session keeps the credit
    sessionStorage.setItem("ebe_via", ref);
    track(kind, ref);
  } catch {}
}

/** once per visitor per day */
export function trackOpen() {
  try {
    const k = `ebe_open_${new Date().toISOString().slice(0, 10)}`;
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, "1");
    track("toy_open");
  } catch {}
}
