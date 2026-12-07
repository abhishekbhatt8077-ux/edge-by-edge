export const CATEGORIES = ["branding", "positioning", "tagline", "audience", "creativity"] as const;
export type Category = (typeof CATEGORIES)[number];

export type Stats = Record<Category, number>; // 1-10, an opinion

/** What each edge measures, and what a high or low score looks like. Shown in the app and given to the AI as its rubric. */
export const EDGES: Record<Category, { label: string; asks: string; high: string; low: string }> = {
  branding: {
    label: "branding",
    asks: "would you recognise this brand without its logo? a distinct name, voice and personality, used the same way on the site and its socials.",
    high: "a voice and look you'd spot anywhere, consistent everywhere it shows up",
    low: "generic words any company could use, no personality",
  },
  positioning: {
    label: "positioning",
    asks: "does it say clearly what it is, who it's for and why it beats the alternatives?",
    high: "in one read you know the category, the customer and the reason to pick it",
    low: "you finish the page unsure what it sells or why it's different",
  },
  tagline: {
    label: "tagline",
    asks: "is the main headline short, specific and memorable, and does it make sense on its own?",
    high: "a line you could repeat to a friend that says what you get",
    low: "long, vague or just the company name",
  },
  audience: {
    label: "audience",
    asks: "does it talk to a specific customer and their problem, and do real people respond to it?",
    high: "names who it's for and speaks their language; people talk about it",
    low: "talks to everyone, so it lands with no one",
  },
  creativity: {
    label: "creativity",
    asks: "are the words and ideas fresh: hooks, a point of view, lines you remember?",
    high: "surprising lines and ideas you'd screenshot",
    low: "template text, buzzwords and filler",
  },
};

export interface Social {
  platform: "instagram" | "x" | "linkedin" | "youtube" | "facebook" | "threads" | "pinterest" | "tiktok";
  handle: string;
  url: string;
  found?: "homepage" | "wikidata"; // where we learned this handle is the brand's own
  read?: boolean; // its public profile was read through the platform's official api
  stat?: string; // e.g. "1.2M subscribers", only when read
}

export interface RedditPost {
  title: string;
  subreddit: string;
  score: number;
  comments: number;
  url: string;
}

export interface Fighter {
  name: string;
  domain: string;
  title: string; // "the closer"
  stats: Stats;
  move: string; // special move
  weakness: string;
}

export interface Round {
  category: Category;
  winner: "a" | "b" | "tie";
  line: string; // one short commentary line
}

export interface Battle {
  a: Fighter;
  b: Fighter;
  rounds: Round[];
  winner: "a" | "b" | "tie";
  roast: string; // gentle roast of the loser
  fix: string; // what jammie could fix for the loser
  judge: "ai" | "quick"; // who judged
  onPoints?: boolean; // rounds were level, decided on total stats
  report?: FullReport; // detailed analysis (only in the live result, not in share links)
}

export interface CategoryNote {
  saw: string; // what we actually saw on their homepage (quotes real copy)
  why: string; // why it scored that way
  tip: string; // one concrete fix
}

export interface Report {
  summary: string;
  notes: Record<Category, CategoryNote>;
  strengths: string[];
  fixes: string[];
  socials?: Social[]; // handles linked from the brand's own homepage
  reddit?: RedditPost[]; // real threads that mention the brand (only when the reddit api is connected)
  buzz?: string; // what those threads say, summarised by the ai
  profile?: BrandProfile; // the brand file, built only from the material we had
}

export interface FullReport {
  a: Report;
  b: Report;
  verdict: string;
}

/* ---------------- research: where each fact came from ---------------- */

/**
 * homepage: we read the official homepage ourselves
 * homepage-google: Google's fetcher read the official homepage for us
 * profile: a public company profile (wikipedia), matched to the brand
 * search-summary: an AI summary written from live search results (sources listed)
 * snippet: a search-result snippet (the full page was NOT read)
 * social: the brand's own social profile (bio, numbers, recent posts) read through the platform's official api
 * user: text the person typed or pasted (not verified by us)
 */
export type EvidenceKind = "homepage" | "homepage-google" | "profile" | "search-summary" | "snippet" | "social" | "user";

export interface Evidence {
  kind: EvidenceKind;
  title: string;
  url?: string;
  source: string; // domain or provider it came from
  text: string;
  retrieved: string; // ISO date it was fetched
  verified?: boolean; // profile: its official website matches the brand's domain
  links?: { title: string; url: string }[]; // search-summary: the results it was written from
  socials?: Social[]; // profile: official handles listed on a verified wikidata entry
  platform?: Social["platform"]; // social: which network
}

export type StepStatus = "running" | "ok" | "failed" | "skipped" | "empty";

export interface SourceStep {
  id: string;
  label: string;
  status: StepStatus;
  note?: string;
}

export interface BrandResearch {
  name: string;
  domain: string;
  via: "direct" | "google" | "search" | "user"; // how the brand's own words were obtained
  confidence: "high" | "medium" | "low";
  evidence: Evidence[];
  steps: SourceStep[];
  at: string; // ISO time of the research
}

/** the brand file: every field says "not found in the sources" rather than guess */
export interface BrandProfile {
  overview: string;
  category: string;
  offer: string; // main products and services
  audience: string;
  model: string; // pricing and business model
  voice: string; // personality and communication style
  competitors: string;
  differentiation: string;
  recent: string; // recent developments
}
