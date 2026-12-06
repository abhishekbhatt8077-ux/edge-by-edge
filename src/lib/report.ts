import { CATEGORIES, type Battle, type Category, type CategoryNote, type Fighter, type FullReport, type Report } from "./types";
import type { SiteDigest } from "./scrape";

// Rule-based detailed report. Every "saw" line quotes or counts something that is
// really on the brand's homepage, so the analysis stays grounded in their copy.

const q = (s: string, n = 90) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `"${t.slice(0, n - 1).trimEnd()}…"` : `"${t}"`;
};
const words = (s: string) => s.toLowerCase().match(/[a-z']+/g) || [];

const DIFF = /\b(only|first|without|unlike|never|guarantee[d]?|free shipping|free delivery|award[- ]winning|patented|made in [a-z]+|handmade|organic|certified|#1|no\.? ?1|official|since \d{4}|\d+% ?off|\d+\+? (customers|users|reviews|countries))\b/gi;
const GROUP = /\bfor (women|men|kids|moms|mums|parents|runners|athletes|teams|founders|creators|developers|students|pets|dogs|cats|families|professionals|businesses|everyone)\b/i;

type Bucket = "high" | "mid" | "low";
const bucket = (n: number): Bucket => (n >= 8 ? "high" : n >= 5 ? "mid" : "low");

const WHY: Record<Category, Record<Bucket, string>> = {
  branding: {
    high: "the name, title and description all pull in the same direction, so the brand feels finished and easy to recognise.",
    mid: "the basics are there, but the brand doesn't repeat its name or promise enough for it to stick after one visit.",
    low: "the page gives very few brand signals (thin title, missing description or preview image), so it feels generic.",
  },
  positioning: {
    high: "the hero says what makes them different, not just what they sell, so a visitor knows why to pick them.",
    mid: "they say what they sell, but the reason to choose them over the next tab is soft or buried below the fold.",
    low: "there's no clear 'why us' near the top. it could be any brand in the category.",
  },
  tagline: {
    high: "the headline is short and lands in one read, which is what a tagline should do.",
    mid: "the headline works, but it's either long or descriptive rather than memorable.",
    low: "the headline is missing, very long, or reads like a menu label instead of a line people remember.",
  },
  audience: {
    high: "the copy talks straight to a reader ('you', a named group) and gives them a clear next step.",
    mid: "there's some direct talk to the reader, but the ideal customer is never named, so it speaks to everyone a little.",
    low: "the copy talks about the brand, not the customer, and the next step for a visitor isn't obvious.",
  },
  creativity: {
    high: "varied, fresh wording and enough story on the page that it doesn't read like a template.",
    mid: "competent copy, but it leans on familiar category phrases.",
    low: "thin or repetitive copy that sounds like every other site in the space.",
  },
};

const TIP: Record<Category, string> = {
  branding: "repeat the brand name and one promise in the title, meta description and preview image so every share looks like you.",
  positioning: "put one line in the hero that only you can say: a number, a guarantee or a 'without the X' that rivals can't copy.",
  tagline: "cut the main headline to 3–8 words that make sense on their own, then let the subhead do the explaining.",
  audience: "name your customer in the hero ('for busy parents', 'for first-time founders') and make the main button say what they get.",
  creativity: "swap one stock phrase for a line in your own voice, and add a short story or proof block below the hero.",
};

function noteFor(c: Category, d: SiteDigest, f: Fighter): CategoryNote {
  const all = [d.title, d.description, ...d.h1, ...d.h2, ...d.paragraphs].join(" ");
  const hero = d.h1[0] || d.title;
  let saw = "";
  if (c === "branding") {
    const nameHits = (all.toLowerCase().match(new RegExp(d.name.replace(/[^a-z0-9 ]/g, "").split(" ")[0] || "zzz", "g")) || []).length;
    saw = `page title ${d.title ? q(d.title, 70) : "(missing)"}; ${d.description ? `description ${q(d.description, 80)}` : "no meta description"}; ${d.hasOgImage ? "has a share preview image" : "no share preview image"}; name appears ${nameHits}× in the copy.`;
  } else if (c === "positioning") {
    const hits = [...new Set((all.match(DIFF) || []).map((x) => x.toLowerCase()))].slice(0, 3);
    saw = `hero says ${hero ? q(hero) : "(no headline)"}. ${hits.length ? `differentiators spotted: ${hits.map((h) => `"${h}"`).join(", ")}.` : "no clear differentiator words (only, first, guarantee, numbers) near the top."}`;
  } else if (c === "tagline") {
    const n = words(hero).length;
    saw = hero ? `main headline is ${n} word${n === 1 ? "" : "s"}: ${q(hero)}.` : "no main headline found on the homepage.";
  } else if (c === "audience") {
    const you = (all.match(/\b(you|your)\b/gi) || []).length;
    const group = all.match(GROUP)?.[0];
    saw = `"you/your" used ${you}×; ${group ? `names a group: "${group.toLowerCase()}"` : "no named customer group"}; ${d.ctas.length ? `buttons say ${d.ctas.slice(0, 3).map((x) => `"${x.toLowerCase()}"`).join(", ")}` : "no clear call-to-action buttons found"}.`;
  } else {
    const w = words(all);
    const div = w.length ? Math.round((new Set(w).size / w.length) * 100) : 0;
    saw = `${w.length} words of copy, ${div}% of them unique; ${d.paragraphs.length} story blocks; ${d.h2.length} section headings${d.h2[0] ? `, e.g. ${q(d.h2[0], 60)}` : ""}.`;
  }
  return { saw, why: WHY[c][bucket(f.stats[c])], tip: TIP[c] };
}

const LABEL: Record<Category, string> = {
  branding: "a recognisable brand",
  positioning: "a sharp reason to choose them",
  tagline: "a headline that lands",
  audience: "knowing who they talk to",
  creativity: "a voice of their own",
};

export function quickReport(f: Fighter, d: SiteDigest): Report {
  const ranked = [...CATEGORIES].sort((x, y) => f.stats[y] - f.stats[x]);
  const top = ranked[0];
  const low = ranked[ranked.length - 1];
  const avg = CATEGORIES.reduce((t, c) => t + f.stats[c], 0) / CATEGORIES.length;
  const mood = avg >= 7.5 ? "a strong, confident homepage" : avg >= 5.5 ? "a solid homepage with a couple of soft spots" : "a homepage that undersells the brand";
  const notes = Object.fromEntries(CATEGORIES.map((c) => [c, noteFor(c, d, f)])) as Record<Category, CategoryNote>;
  return {
    summary: `${f.name} has ${mood}. its best edge is ${top} (${f.stats[top]}/10): ${LABEL[top]}. the weakest is ${low} (${f.stats[low]}/10), and that's where a rival can get in.`,
    notes,
    strengths: ranked.slice(0, 2).map((c) => `${c} ${f.stats[c]}/10: ${LABEL[c]}`),
    fixes: [...ranked].reverse().slice(0, 3).map((c) => TIP[c]),
  };
}

export function quickVerdict(b: Battle): string {
  const won = b.rounds.filter((r) => r.winner !== "tie");
  if (b.winner === "tie") return `${b.a.name} and ${b.b.name} split the rounds and the points. neither homepage gives a visitor a decisive reason to pick it, so whoever sharpens their positioning first takes this.`;
  const W = b[b.winner];
  const L = b.winner === "a" ? b.b : b.a;
  const wonCats = won.filter((r) => r.winner === b.winner).map((r) => r.category);
  const lostCats = won.filter((r) => r.winner !== b.winner).map((r) => r.category);
  const margin = (c: Category) => Math.abs(b.a.stats[c] - b.b.stats[c]);
  const big = [...CATEGORIES].sort((x, y) => margin(y) - margin(x))[0];
  return `${W.name} takes it${b.onPoints ? " on points after the rounds finished level" : ""} by winning ${wonCats.join(", ") || "on total score"}. the biggest gap was ${big} (${b.a.name} ${b.a.stats[big]} vs ${b.b.name} ${b.b.stats[big]}). ${L.name} ${lostCats.length ? `still landed ${lostCats.join(" and ")}, so this isn't a blowout` : "didn't take a single round"}. fix ${L.weakness} and the rematch could flip.`;
}

export function buildQuickReport(b: Battle, da: SiteDigest, db: SiteDigest): FullReport {
  return { a: quickReport(b.a, da), b: quickReport(b.b, db), verdict: quickVerdict(b) };
}
