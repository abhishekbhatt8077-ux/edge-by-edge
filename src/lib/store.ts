import { promises as fs } from "fs";
import path from "path";

// Every number on /stats comes from an event recorded here. Nothing is seeded.
// Production: Supabase (SUPABASE_URL + SUPABASE_KEY, server-only). The key is the
// project's publishable key: database rules let it add known event types and read
// totals through event_counts(), nothing else. A service role key also works.
// Local dev without Supabase: a JSON file in .data/.

export const EVENT_TYPES = [
  "result", "share_whatsapp", "share_linkedin", "share_copy", "share_native", "share_download", "waitlist_click", "fight_back", "referral_open",
  "toy_open", "game_start", "challenge_created", "challenge_open", "rematch",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface EventRow {
  type: EventType;
  ref?: string | null; // who referred this visitor (their anonymous id), if anyone
  visitor?: string | null; // this visitor's anonymous random id
  meta?: string | null;
  created_at?: string;
}

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const sbHeaders = () => ({ apikey: SB_KEY!, "content-type": "application/json" });
const supabaseOn = () => !!(SB_URL && SB_KEY);

const FILE = path.join(process.env.VERCEL ? "/tmp" : process.cwd(), ".data", "events.json");

async function readFile(): Promise<EventRow[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8"));
  } catch {
    return [];
  }
}

let chain: Promise<unknown> = Promise.resolve();

export async function record(ev: EventRow): Promise<void> {
  const visitor = ev.visitor?.slice(0, 40) || null;
  let ref = ev.ref?.slice(0, 40) || null;
  if (ref && ref === visitor) ref = null; // nobody refers themselves
  const row = { type: ev.type, ref, visitor, meta: ev.meta?.slice(0, 120) || null };
  if (supabaseOn()) {
    const res = await fetch(`${SB_URL}/rest/v1/events`, {
      method: "POST",
      headers: { ...sbHeaders(), prefer: "return=minimal" },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`supabase insert ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return;
  }
  // serialize file writes within this process
  chain = chain.then(async () => {
    const rows = await readFile();
    rows.push({ ...row, created_at: new Date().toISOString() });
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(rows));
  });
  await chain;
}

export interface Growth {
  visitors: number;
  starts: number;
  results: number;
  tracked_results: number; // results recorded with visitor tracking (comparable to starts)
  players: number;
  shares: number;
  challenges: number;
  invites: number;
  ref_visits: number;
  ref_players: number;
  rematches: number;
  waitlist: number;
  badge: number;
  top_refs: { ref: string; players: number }[];
}

/** unique, server-side aggregates for the growth dashboard (null without supabase) */
export async function growth(): Promise<Growth | null> {
  if (!supabaseOn()) return null;
  const res = await fetch(`${SB_URL}/rest/v1/rpc/growth_stats`, { method: "POST", headers: sbHeaders(), body: "{}", cache: "no-store" });
  if (!res.ok) throw new Error(`supabase growth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as Growth;
}

export interface Counts {
  results: number;
  shares: number;
  waitlist: number;
  breakdown: Record<string, number>;
  growth: Growth | null;
  backend: "supabase" | "file";
  updated: string;
}

async function sbCounts(): Promise<Record<string, number>> {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/event_counts`, { method: "POST", headers: sbHeaders(), body: "{}", cache: "no-store" });
  if (!res.ok) throw new Error(`supabase counts ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const rows = (await res.json()) as { type: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.type, Number(r.n)]));
}

export async function counts(): Promise<Counts> {
  const breakdown: Record<string, number> = {};
  if (supabaseOn()) {
    const got = await sbCounts();
    for (const t of EVENT_TYPES) breakdown[t] = got[t] || 0;
  } else {
    for (const t of EVENT_TYPES) breakdown[t] = 0;
    for (const r of await readFile()) breakdown[r.type] = (breakdown[r.type] || 0) + 1;
  }
  const shares = ["share_whatsapp", "share_linkedin", "share_copy", "share_native", "share_download"].reduce((s, k) => s + (breakdown[k] || 0), 0);
  return {
    growth: await growth().catch((e) => (console.error("growth failed", e), null)),
    results: breakdown.result || 0,
    shares,
    waitlist: breakdown.waitlist_click || 0,
    breakdown,
    backend: supabaseOn() ? "supabase" : "file",
    updated: new Date().toISOString(),
  };
}
