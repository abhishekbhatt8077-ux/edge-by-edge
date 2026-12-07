"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { CATEGORIES, EDGES, type Battle, type Social } from "@/lib/types";
import { CODES, overall } from "./FighterCard";
import { BrandFile } from "./Research";

const up = { hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 260, damping: 24 } } };
const list = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };

export function ReportView({ battle }: { battle: Battle }) {
  const report = battle.report!;
  const [side, setSide] = useState<"a" | "b">(battle.winner === "a" ? "b" : "a"); // open on the loser: that's who needs it
  const f = battle[side];
  const other = battle[side === "a" ? "b" : "a"];
  const r = report[side];

  return (
    <motion.section initial="hidden" animate="show" variants={list} className="space-y-3">
      {/* verdict */}
      <motion.div variants={up} className="relative overflow-hidden rounded-2xl bg-ink p-5 text-white">
        <motion.div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-jam/40 blur-2xl" animate={{ scale: [1, 1.2, 1], x: [0, -10, 0] }} transition={{ duration: 6, repeat: Infinity }} />
        <p className="relative text-[11px] font-bold uppercase tracking-[.18em] text-mar">the ref&apos;s verdict</p>
        <p className="relative mt-2 text-[15px] leading-relaxed">{report.verdict}</p>
      </motion.div>

      {/* what each edge means */}
      <motion.div variants={up}>
        <HowWeScore />
      </motion.div>

      {/* brand switch */}
      <motion.div variants={up} className="relative grid grid-cols-2 rounded-full bg-white p-1 shadow-sm">
        {(["a", "b"] as const).map((s) => (
          <button key={s} onClick={() => setSide(s)} className="relative z-10 h-11 truncate rounded-full px-3 text-[14px] font-bold">
            {side === s && <motion.span layoutId="pill" className={`absolute inset-0 -z-10 rounded-full ${s === "a" ? "bg-ink" : "bg-jam"}`} transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
            <span className={side === s ? "text-white" : "text-fg2"}>{battle[s].name}&apos;s report</span>
          </button>
        ))}
      </motion.div>

      <AnimatePresence mode="wait">
        <motion.div key={side} initial={{ opacity: 0, x: side === "a" ? -30 : 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: side === "a" ? 30 : -30 }} transition={{ duration: 0.28 }} className="space-y-3">
          {/* summary */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
              <Dial value={overall(f)} tone={side} />
              <div className="min-w-0">
                <p className="font-display truncate text-[30px] leading-none">{f.name}</p>
                <p className="text-[13px] italic text-fg2">{f.title}</p>
              </div>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed">{r.summary}</p>
            <Socials domain={f.domain} socials={r.socials} />
            <div className="mt-3 flex flex-wrap gap-2">
              {r.strengths.map((s, i) => (
                <motion.span key={s} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15 + i * 0.08, type: "spring", stiffness: 400, damping: 18 }} className="rounded-full bg-mar/15 px-3 py-1 text-[12px] font-bold text-[#9A5200]">
                  💪 {s}
                </motion.span>
              ))}
            </div>
          </div>

          {/* the brand file: facts from the sources, gaps left as gaps */}
          {r.profile && <BrandFile profile={r.profile} />}

          {/* what people say on reddit (only when the reddit api is connected) */}
          {r.reddit && (
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-[#FF4500] text-[14px] font-black text-white">r/</span>
                <p className="font-display text-[22px] leading-none">what people say on reddit</p>
              </div>
              {r.buzz && <p className="mt-2 text-[14px] leading-relaxed">{r.buzz}</p>}
              {r.reddit.length ? (
                <ul className="mt-2 space-y-1.5">
                  {r.reddit.slice(0, 3).map((p) => (
                    <li key={p.url}>
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-cream px-3 py-2 text-[13px] leading-snug hover:bg-mar/10">
                        <span className="font-semibold">{p.title}</span>
                        <span className="mt-0.5 block text-[11px] text-fg3">
                          r/{p.subreddit} · ⬆ {p.score} · 💬 {p.comments}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-fg3">no threads about {f.name} on reddit in the last year.</p>
              )}
            </div>
          )}

          {/* edge by edge breakdown */}
          {CATEGORIES.map((c, i) => {
            const n = r.notes[c];
            const mine = f.stats[c];
            const theirs = other.stats[c];
            const res = mine > theirs ? "won" : mine < theirs ? "lost" : "tied";
            return (
              <motion.div key={c} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ delay: i * 0.04, type: "spring", stiffness: 240, damping: 24 }} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className={`font-display grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[18px] text-white ${side === "a" ? "bg-ink" : "bg-jam"}`}>{CODES[c]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-display text-[22px] leading-none">{c}</p>
                      <p className={`text-[11px] font-extrabold uppercase tracking-[.1em] ${res === "won" ? "text-[#1A6B33]" : res === "lost" ? "text-jamink" : "text-fg3"}`}>
                        round {res} · {mine} vs {theirs}
                      </p>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug text-fg3">{EDGES[c].asks}</p>
                    <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-ink/10">
                      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-ink/25" initial={{ width: 0 }} whileInView={{ width: `${theirs * 10}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.1 }} />
                      <motion.div className={`absolute inset-y-0 left-0 rounded-full ${side === "a" ? "bg-ink" : "bg-jam"}`} initial={{ width: 0 }} whileInView={{ width: `${mine * 10}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.25 }} />
                    </div>
                  </div>
                </div>
                <dl className="mt-3 space-y-2 text-[13.5px] leading-relaxed">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[.12em] text-fg3">what we saw</dt>
                    <dd>{n.saw}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[.12em] text-fg3">why it scored {mine}</dt>
                    <dd className="text-fg2">{n.why}</dd>
                  </div>
                  <div className="rounded-xl bg-cream px-3 py-2">
                    <dt className="text-[11px] font-bold uppercase tracking-[.12em] text-jam">try this</dt>
                    <dd>{n.tip}</dd>
                  </div>
                </dl>
              </motion.div>
            );
          })}

          {/* fixes */}
          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} className="rounded-2xl border-2 border-dashed border-jam/40 bg-white p-5">
            <p className="font-display text-[26px] leading-none">3 fixes to steal the edge</p>
            <ol className="mt-3 space-y-2.5">
              {r.fixes.map((x, i) => (
                <motion.li key={x} initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12 }} className="flex gap-3 text-[14px] leading-snug">
                  <span className="font-display grid h-7 w-7 shrink-0 place-items-center rounded-full bg-jam text-[15px] text-white">{i + 1}</span>
                  <span>{x}</span>
                </motion.li>
              ))}
            </ol>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </motion.section>
  );
}

const ICON: Record<Social["platform"], string> = { instagram: "📸", x: "𝕏", linkedin: "in", youtube: "▶", facebook: "f", threads: "@", pinterest: "P", tiktok: "♪" };

function Socials({ domain, socials }: { domain: string; socials?: Social[] }) {
  return (
    <div className="mt-3 border-t border-line pt-3">
      <p className="text-[11px] font-bold uppercase tracking-[.12em] text-fg3">what we read</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-ink px-2.5 py-1 text-[12px] font-bold text-white">
          🌐 {domain}
        </a>
        {(socials || []).map((s) => (
          <a
            key={s.platform}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            title={s.read ? "profile read through the official api" : "account found, profile not read"}
            className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${s.read ? "border-ink bg-white" : "border-dashed border-line bg-white/60 text-fg2"}`}
          >
            <span className="mr-1 font-black">{ICON[s.platform]}</span>
            {s.handle}
            {s.read && s.stat && <span className="ml-1 font-normal text-fg3">· {s.stat}</span>}
          </a>
        ))}
      </div>
      {socials && socials.some((s) => !s.read && (s.platform === "instagram" || s.platform === "youtube" || s.platform === "x")) && (
        <p className="mt-1.5 text-[12px] text-fg3">dashed handles were found but not read. we only read profiles through each platform&apos;s official api.</p>
      )}
      {socials && socials.length === 0 && <p className="mt-1.5 text-[12px] text-fg3">no social accounts linked from the homepage or its public profile, which costs a little on branding.</p>}
    </div>
  );
}

function HowWeScore() {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between text-left" aria-expanded={open}>
        <span className="font-display text-[22px] leading-none">how we score the 5 edges</span>
        <motion.span animate={{ rotate: open ? 45 : 0 }} className="text-[22px] font-bold text-jam">+</motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.dl initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 pt-3">
              {CATEGORIES.map((c) => (
                <div key={c} className="flex gap-3">
                  <span className="font-display grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink text-[15px] text-white">{CODES[c]}</span>
                  <div className="min-w-0 text-[13px] leading-snug">
                    <dt className="font-bold">{EDGES[c].label}</dt>
                    <dd className="text-fg2">{EDGES[c].asks}</dd>
                    <dd className="mt-1 text-[12px]">
                      <span className="font-semibold text-[#1A6B33]">8-10:</span> {EDGES[c].high} · <span className="font-semibold text-jamink">1-3:</span> {EDGES[c].low}
                    </dd>
                  </div>
                </div>
              ))}
              <p className="text-[11.5px] text-fg3">scores come from the brand&apos;s homepage, the social handles it links to and, when connected, what people say on reddit. it&apos;s an opinion, not science.</p>
            </div>
          </motion.dl>
        )}
      </AnimatePresence>
    </div>
  );
}

function Dial({ value, tone }: { value: number; tone: "a" | "b" }) {
  const C = 2 * Math.PI * 26;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(13,15,18,.08)" strokeWidth="7" />
        <motion.circle cx="32" cy="32" r="26" fill="none" stroke={tone === "a" ? "#0D0F12" : "#D7192F"} strokeWidth="7" strokeLinecap="round" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - value / 100) }} transition={{ duration: 1, ease: "easeOut" }} />
      </svg>
      <div className="font-display absolute inset-0 grid place-items-center text-[22px]">{value}</div>
    </div>
  );
}
