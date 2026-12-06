"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import type { Growth } from "@/lib/store";

interface Counts {
  results: number;
  shares: number;
  waitlist: number;
  breakdown: Record<string, number>;
  growth: Growth | null;
  backend: string;
  updated: string;
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");

export default function Stats() {
  const [c, setC] = useState<Counts | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/stats", { cache: "no-store" });
        const j = r.ok ? ((await r.json()) as Counts) : null;
        if (!alive) return;
        // keep the last good numbers on screen if one refresh fails
        if (j && j.breakdown) setC(j);
        setDown(!j?.breakdown);
      } catch {
        if (alive) setDown(true);
      }
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const g = c?.growth;
  // K = invitations sent per player × invitation-to-play conversion = referred players ÷ players
  const invitesPerPlayer = g && g.players ? g.invites / g.players : 0;
  const inviteToPlay = g && g.invites ? g.ref_players / g.invites : 0;
  const k = invitesPerPlayer * inviteToPlay;

  const tiles: [string, string | number, string?][] = g
    ? [
        ["unique visitors", g.visitors, "opened the brand fight (once per visitor per day)"],
        ["games started", g.starts],
        ["games completed", g.results, `completion rate ${pct(g.tracked_results, g.starts)} (since start tracking began)`],
        ["unique players", g.players],
        ["shares", g.shares, "result card shares (whatsapp, linkedin, copy, save)"],
        ["challenges sent", g.challenges],
        ["referral visits", g.ref_visits, "unique people who opened someone's link"],
        ["referred players", g.ref_players, `referral visit → play ${pct(g.ref_players, g.ref_visits)}`],
        ["waitlist clicks", g.waitlist, `${g.badge} from the jammie badge`],
        ["confirmed signups", "n/a", "jammie's waitlist doesn't report signups back to us yet"],
      ]
    : c
      ? [["fights finished", c.results], ["shares", c.shares], ["waitlist clicks", c.waitlist]]
      : [];

  return (
    <main className="mx-auto max-w-[900px] px-5 py-8">
      <div className="flex items-center gap-3">
        <Badge size={40} />
        <h1 className="font-display text-[40px] leading-none">growth room</h1>
      </div>
      <p className="mt-1 text-[13px] text-fg3">every number is a recorded event, counted on the server and de-duplicated per anonymous visitor. refreshes every 5 seconds.</p>
      {down && <p role="status" className="mt-2 text-[13px] font-semibold text-jamink">{c ? "couldn't refresh just now, showing the last numbers. retrying…" : "loading the counter… retrying"}</p>}

      {g && (
        <section className="mt-6 rounded-[22px] bg-ink p-6 text-cream">
          <p className="text-[13px] font-bold text-mar">viral coefficient (k)</p>
          <p className="font-display text-[88px] leading-none tabular-nums">{k.toFixed(2)}</p>
          <p className="mt-2 text-[14px] text-cream/80">
            {invitesPerPlayer.toFixed(2)} invitations per player × {pct(g.ref_players, g.invites)} of invitations turning into a played game.
          </p>
          <p className="mt-2 max-w-[60ch] text-[12.5px] text-cream/60">
            invitations = challenge links sent + result shares. a play only counts when the invited person finishes a fight themselves (link opens and share clicks don&apos;t count as plays). k above 1 means every player brings in more than one new player.
          </p>
        </section>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, v, note]) => (
          <div key={label} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="text-[12px] font-bold text-fg3">{label}</div>
            <div className="font-display mt-1 text-[44px] leading-none tabular-nums">{v}</div>
            {note && <div className="mt-1 text-[11.5px] leading-snug text-fg3">{note}</div>}
          </div>
        ))}
      </div>

      {g && (
        <section className="mt-4 rounded-2xl bg-white p-5 shadow-sm">
          <p className="font-bold">top referrers</p>
          {g.top_refs.length ? (
            <ol className="mt-2 space-y-1 text-[14px]">
              {g.top_refs.map((r, i) => (
                <li key={r.ref} className="flex justify-between border-b border-line py-1.5 last:border-0">
                  <span className="text-fg2">
                    {i + 1}. player {r.ref}
                  </span>
                  <span className="font-bold tabular-nums">{r.players} played</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-[13px] text-fg3">nobody has brought in a player yet. share a challenge link to start the chain.</p>
          )}
          <p className="mt-2 text-[11px] text-fg3">players are anonymous random ids, no names or emails.</p>
        </section>
      )}

      {c && (
        <details className="mt-4 rounded-2xl bg-white p-5 text-[14px] shadow-sm">
          <summary className="cursor-pointer font-bold">raw event counts</summary>
          {Object.entries(c.breakdown).map(([k2, v]) => (
            <div key={k2} className="flex justify-between border-b border-line py-1.5 last:border-0">
              <span className="text-fg2">{k2.replace(/_/g, " ")}</span>
              <span className="font-bold tabular-nums">{v}</span>
            </div>
          ))}
          <p className="mt-3 text-[11px] text-fg3">storage: {c.backend} · updated {new Date(c.updated).toLocaleTimeString()}</p>
        </details>
      )}
    </main>
  );
}
