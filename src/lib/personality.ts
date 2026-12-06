import { CATEGORIES, type Battle, type Category, type Fighter } from "./types";

// Brand personality: worked out from the fighter's five real scores, never random.
// The rule, in order:
//   1. overall under 5            -> the underdog (still finding its voice)
//   2. every edge within 1 point, overall 7+ -> the all-rounder
//   3. otherwise, the edge you score highest on decides it (ties go in rubric order)
// It describes how the homepage markets the brand, so it holds whether you won or lost.

export type PersonaId = "icon" | "strategist" | "headliner" | "crowd" | "rebel" | "allrounder" | "underdog";

export interface Persona {
  id: PersonaId;
  name: string; // "the icon"
  line: string; // one-line description
  bg: string;
  fg: string;
  glyph: string; // a single mark used on cards
}

export const PERSONAS: Record<PersonaId, Persona> = {
  icon: { id: "icon", name: "the icon", line: "people know it's you before they read the name.", bg: "#0D0F12", fg: "#FFF4E2", glyph: "◆" },
  strategist: { id: "strategist", name: "the strategist", line: "you know exactly who you're for and why you win.", bg: "#1D3B8B", fg: "#FFF4E2", glyph: "▲" },
  headliner: { id: "headliner", name: "the headliner", line: "your one-liner does the heavy lifting.", bg: "#F28C1B", fg: "#0D0F12", glyph: "❝" },
  crowd: { id: "crowd", name: "the crowd favourite", line: "you talk to real people, and they talk back.", bg: "#1A6B33", fg: "#FFF4E2", glyph: "●" },
  rebel: { id: "rebel", name: "the rebel", line: "you'd rather be remembered than be safe.", bg: "#D7192F", fg: "#FFF4E2", glyph: "✦" },
  allrounder: { id: "allrounder", name: "the all-rounder", line: "no weak spot to aim at. annoying for rivals.", bg: "#FFFFFF", fg: "#0D0F12", glyph: "✚" },
  underdog: { id: "underdog", name: "the underdog", line: "the story's still being written. that's the fun part.", bg: "#6B4BB0", fg: "#FFF4E2", glyph: "↑" },
};

const BY_EDGE: Record<Category, PersonaId> = { branding: "icon", positioning: "strategist", tagline: "headliner", audience: "crowd", creativity: "rebel" };

export function personaOf(f: Fighter): { persona: Persona; why: string; top: Category } {
  const vals = CATEGORIES.map((c) => f.stats[c]);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const top = CATEGORIES.reduce((best, c) => (f.stats[c] > f.stats[best] ? c : best), CATEGORIES[0]);
  const spread = Math.max(...vals) - Math.min(...vals);
  if (avg < 5) return { persona: PERSONAS.underdog, top, why: `overall ${avg.toFixed(1)}/10, best at ${top} (${f.stats[top]}).` };
  if (spread <= 1 && avg >= 7) return { persona: PERSONAS.allrounder, top, why: `every edge within a point, ${Math.min(...vals)} to ${Math.max(...vals)}.` };
  return { persona: PERSONAS[BY_EDGE[top]], top, why: `${top} is your strongest edge (${f.stats[top]}/10).` };
}

export type Outcome = "won" | "lost" | "draw";
/** the player is always fighter a ("your brand") */
export const outcomeOf = (b: Battle): Outcome => (b.winner === "a" ? "won" : b.winner === "b" ? "lost" : "draw");

export const OUTCOME_COPY: Record<Outcome, { head: string; sub: (me: string, them: string) => string; again: string }> = {
  won: { head: "the crown is yours.", sub: (me, them) => `${me} took this one off ${them}. who's brave enough to challenge you?`, again: "defend your title" },
  lost: { head: "the comeback arc starts now.", sub: (me, them) => `${me} took an L to ${them}. not the end of the story.`, again: "run it back" },
  draw: { head: "nobody blinked.", sub: (me, them) => `${me} and ${them} finished level. settle it.`, again: "settle it" },
};

/** what kind of fight produced this result: a first fight, a rematch, or an accepted challenge */
export type ResultKind = { type: "first" } | { type: "rematch"; prev: Outcome } | { type: "challenge"; by: string };

/** headline + stamp for a result, so rematches and challenges read differently from a first fight */
export function headlineFor(b: Battle, kind: ResultKind): { head: string; sub: string; stamp: string | null } {
  const outcome = outcomeOf(b);
  const base = OUTCOME_COPY[outcome];
  const me = b.a.name;
  const them = b.b.name;
  if (kind.type === "rematch") {
    const heads: Record<Outcome, Record<Outcome, string>> = {
      won: { won: "title defended.", lost: "the comeback is complete.", draw: "settled. you win." },
      lost: { won: "the belt changes hands.", lost: "still swinging.", draw: "so close it hurts." },
      draw: { won: "dead even, round two.", lost: "back from the canvas.", draw: "nobody blinks. again." },
    };
    const subs: Record<Outcome, string> = {
      won: kind.prev === "won" ? `${me} beat ${them} again. two from two. who's next?` : `${me} came back for ${them} and took it. run the next one?`,
      lost: kind.prev === "won" ? `${them} took the belt back. one each now.` : `${them} held on in the rematch. the arc isn't over.`,
      draw: `${me} and ${them} are level again. one more?`,
    };
    return { head: heads[outcome][kind.prev], sub: subs[outcome], stamp: "rematch" };
  }
  if (kind.type === "challenge") {
    const heads: Record<Outcome, string> = { won: "challenge accepted. challenge won.", lost: "they called you out. they took it.", draw: "challenge drawn." };
    const subs: Record<Outcome, string> = {
      won: `${kind.by} threw down the gauntlet. ${me} picked it up and won. send it back to them.`,
      lost: `${kind.by} brought the heat this time. pick your rematch.`,
      draw: `${me} and ${kind.by} couldn't be split. call a decider.`,
    };
    return { head: heads[outcome], sub: subs[outcome], stamp: `challenge vs ${kind.by}` };
  }
  return { head: base.head, sub: base.sub(me, them), stamp: null };
}

/** query string that carries the result kind to the share card */
export function kindQuery(kind: ResultKind) {
  if (kind.type === "rematch") return `&kind=rematch&prev=${kind.prev}`;
  if (kind.type === "challenge") return `&kind=challenge&by=${encodeURIComponent(kind.by.slice(0, 24))}`;
  return "";
}

/** read a result kind back from a share-card url */
export function kindFromParams(p: URLSearchParams): ResultKind {
  const t = p.get("kind");
  const prev = p.get("prev");
  if (t === "rematch" && (prev === "won" || prev === "lost" || prev === "draw")) return { type: "rematch", prev };
  if (t === "challenge" && p.get("by")) return { type: "challenge", by: (p.get("by") || "").slice(0, 24) };
  return { type: "first" };
}
