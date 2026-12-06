// Brand-name input rules for the "your brand vs your rival" screen.
// Pure functions only: the UI reads these, the server still does the real checks.

export const MAX_BRAND = 200; // the server cuts names at 200 characters too

export type FieldState = "empty" | "typing" | "invalid" | "ready";

/** "https://www.Boat-Lifestyle.com/" -> "boat-lifestyle.com" (used to compare and to show short names) */
export function normalise(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

/** the short name on a fighter's plate: "boat-lifestyle.com" -> "boat-lifestyle" */
export function shortName(s: string) {
  const n = normalise(s).split("/")[0] || s.trim();
  return /\.[a-z]{2,}$/.test(n) ? n.replace(/\.[a-z.]{2,}$/, "") : n;
}

/** what's wrong with one brand name, or null when it's fine. Empty is handled separately. */
export function brandProblem(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  if (t.length < 2) return "at least 2 characters";
  if (t.length > MAX_BRAND) return `keep it under ${MAX_BRAND} characters`;
  if (!/[\p{L}\p{N}]/u.test(t)) return "use the brand's name or its website";
  return null;
}

export function fieldState(v: string, showErrors: boolean): FieldState {
  if (!v.trim()) return showErrors ? "invalid" : "empty";
  if (brandProblem(v)) return showErrors ? "invalid" : "typing";
  return "ready";
}

/** checks both names before a fight starts. Returns the first problem and which side has it. */
export function pairProblem(a: string, b: string): { side: "a" | "b" | null; msg: string } | null {
  if (!a.trim() && !b.trim()) return { side: "a", msg: "type both brands first" };
  if (!a.trim()) return { side: "a", msg: "type your brand first" };
  if (!b.trim()) return { side: "b", msg: "now pick a rival" };
  const pa = brandProblem(a);
  if (pa) return { side: "a", msg: `your brand: ${pa}` };
  const pb = brandProblem(b);
  if (pb) return { side: "b", msg: `your rival: ${pb}` };
  if (sameBrand(a, b)) return { side: "b", msg: "a brand can't fight itself. pick a rival." };
  return null;
}

/** "Apple" and "https://www.apple.com/" are the same fighter; "swiggy.com/instamart" is its own brand */
export function sameBrand(a: string, b: string) {
  const na = normalise(a);
  const nb = normalise(b);
  if (na === nb) return true;
  if (na.includes("/") || nb.includes("/")) return false;
  return shortName(na) === shortName(nb);
}
