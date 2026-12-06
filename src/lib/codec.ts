import { CATEGORIES, type Battle, type Fighter, type Round } from "./types";

// A share link carries the whole fight inside it, so a friend's link always
// lands on the real result without needing a database lookup.

type F = [string, string, string, number[], string, string];
type Packed = [1, F, F, string[], string, string, string, string, number?];

const W = { a: "a", b: "b", tie: "t" } as const;
const R = { a: "a", b: "b", t: "tie" } as const;

const packF = (f: Fighter): F => [f.name, f.domain, f.title, CATEGORIES.map((c) => f.stats[c]), f.move, f.weakness];
const unpackF = (f: F): Fighter => ({
  name: String(f[0]).slice(0, 40),
  domain: String(f[1]).slice(0, 80),
  title: String(f[2]).slice(0, 40),
  stats: Object.fromEntries(CATEGORIES.map((c, i) => [c, Math.max(1, Math.min(10, Math.round(Number(f[3][i]) || 1)))])) as Fighter["stats"],
  move: String(f[4]).slice(0, 60),
  weakness: String(f[5]).slice(0, 60),
});

function b64urlEncode(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeBattle(b: Battle): string {
  const packed: Packed = [
    1,
    packF(b.a),
    packF(b.b),
    b.rounds.map((r) => W[r.winner] + r.line),
    W[b.winner],
    b.roast,
    b.fix,
    b.judge === "ai" ? "ai" : "q",
    b.onPoints ? 1 : 0,
  ];
  return b64urlEncode(JSON.stringify(packed));
}

export function decodeBattle(code: string): Battle | null {
  try {
    if (!code || code.length > 6000) return null;
    const p = JSON.parse(b64urlDecode(code)) as Packed;
    if (!Array.isArray(p) || p[0] !== 1) return null;
    const rounds: Round[] = CATEGORIES.map((category, i) => {
      const s = String(p[3][i] ?? "t");
      return { category, winner: R[(s[0] as keyof typeof R) || "t"] ?? "tie", line: s.slice(1, 80) };
    });
    return {
      a: unpackF(p[1]),
      b: unpackF(p[2]),
      rounds,
      winner: R[p[4] as keyof typeof R] ?? "tie",
      roast: String(p[5]).slice(0, 120),
      fix: String(p[6]).slice(0, 140),
      judge: p[7] === "ai" ? "ai" : "quick",
      onPoints: p[8] === 1,
    };
  } catch {
    return null;
  }
}

export const winnerName = (b: Battle) => (b.winner === "a" ? b.a.name : b.winner === "b" ? b.b.name : null);
export const loserName = (b: Battle) => (b.winner === "a" ? b.b.name : b.winner === "b" ? b.a.name : null);
export function headline(b: Battle) {
  const { wa, wb } = score(b);
  const w = winnerName(b);
  if (!w) return `dead heat ${wa}–${wb}`;
  if (b.onPoints) return `${w} wins on points`;
  return `${w} wins ${Math.max(wa, wb)}–${Math.min(wa, wb)}`;
}

export const score = (b: Battle) => {
  const wa = b.rounds.filter((r) => r.winner === "a").length;
  const wb = b.rounds.filter((r) => r.winner === "b").length;
  return { wa, wb };
};
