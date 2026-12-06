"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { spring } from "@/lib/motion";
import { useEffect, useState } from "react";
import type { Battle } from "@/lib/types";
import { OUTCOME_COPY, headlineFor, outcomeOf, personaOf, type ResultKind } from "@/lib/personality";
import { rid, track } from "@/lib/referral";
import { copyText } from "@/lib/clipboard";
import * as sfx from "@/lib/sfx";

/** The player's own result: their outcome first, then the brand personality their scores earned. */
export function OutcomeHero({ battle, kind = { type: "first" } }: { battle: Battle; kind?: ResultKind }) {
  const outcome = outcomeOf(battle);
  const copy = headlineFor(battle, kind);
  const { persona, why } = personaOf(battle.a);
  const won = outcome === "won";
  useEffect(() => {
    if (won) sfx.cheer();
  }, [won]);
  return (
    <section className="space-y-3" aria-live="polite">
      <motion.div initial={{ y: 30, opacity: 0, rotate: won ? -3 : 3 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 18 }} className="text-center">
        {copy.stamp && (
          // a stamp says what kind of fight this was: a rematch or an accepted challenge
          <motion.span
            initial={{ scale: 2.4, opacity: 0, rotate: -14 }}
            animate={{ scale: 1, opacity: 1, rotate: -5 }}
            transition={spring.slam}
            className={`mb-3 inline-block border-[3px] px-3 py-1 text-[13px] font-extrabold uppercase tracking-[.14em] ${kind.type === "rematch" ? "border-mar text-mar" : "border-jam bg-jam text-cream"}`}
          >
            {copy.stamp}
          </motion.span>
        )}
        <h2 className="font-display text-[48px] leading-[.86] sm:text-[64px]">
          {outcome === "lost" ? (
            // the comeback: the line climbs back up after the hit
            <motion.span className="inline-block" initial={{ y: 26, rotate: 4 }} animate={{ y: [26, 8, 0], rotate: [4, -2, 0] }} transition={{ duration: 0.9, delay: 0.2 }}>
              {copy.head}
            </motion.span>
          ) : (
            copy.head
          )}
        </h2>
        <p className="mt-2 text-[15px] text-fg2">{copy.sub}</p>
      </motion.div>

      {/* personality card: tilt it, it's yours */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: -1.5 }}
        whileHover={{ rotate: 1.5, scale: 1.02 }}
        whileTap={{ rotate: -3, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.25 }}
        className="relative overflow-hidden rounded-[22px] p-5 shadow-[0_10px_0_rgba(13,15,18,.18)]"
        style={{ background: persona.bg, color: persona.fg }}
      >
        <div className="pointer-events-none absolute -right-4 -top-6 select-none text-[150px] leading-none opacity-15" aria-hidden>
          {persona.glyph}
        </div>
        <p className="text-[13px] font-bold opacity-80">{battle.a.name} is</p>
        <p className="font-display text-[56px] leading-[.85]">{persona.name}</p>
        <p className="mt-2 max-w-[34ch] text-[16px] font-semibold leading-snug">{persona.line}</p>
        <p className="mt-2 text-[12.5px] opacity-75">why: {why} worked out from your five scores, not a personality test.</p>
        {won && (
          <motion.span initial={{ y: -40, rotate: -30, opacity: 0 }} animate={{ y: 0, rotate: 12, opacity: 1 }} transition={{ delay: 0.6, type: "spring", stiffness: 400, damping: 12 }} className="absolute right-4 top-3 text-[34px]" aria-hidden>
            👑
          </motion.span>
        )}
      </motion.div>
    </section>
  );
}

/** "your next move?": challenge another founder with a real, attributed link, or run it back. */
export function NextMove({ battle, code, onRematch, onNewRival }: { battle: Battle; code: string; onRematch: () => void; onNewRival: () => void }) {
  const outcome = outcomeOf(battle);
  const copy = OUTCOME_COPY[outcome];
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const [status, setStatus] = useState<{ opened: number; played: number } | null>(null);

  useEffect(() => {
    // the challenge carries your fighter and your anonymous id, nothing personal
    queueMicrotask(() => setLink(`${location.origin}/c/${code}?ref=${rid()}`));
  }, [code]);

  // did anyone take your challenge? (counts only, for your own id)
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/mine?v=${rid()}`, { cache: "no-store" });
        const j = await r.json();
        if (alive && j.available) setStatus({ opened: j.opened || 0, played: j.played || 0 });
      } catch {}
    };
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const msg =
    outcome === "won"
      ? `${battle.a.name} just won the brand fight. think your brand can take the crown? 30 seconds:`
      : `${battle.a.name} is ${personaOf(battle.a).persona.name} on the brand fight. your brand vs mine? 30 seconds:`;

  return (
    <section className="rounded-[22px] bg-ink p-5 text-cream ring-1 ring-cream/15">
      <p className="font-display text-[40px] leading-[.85]">your next move?</p>
      <p className="mt-1 text-[15px] text-cream/75">challenge another founder. they land straight in the ring against {battle.a.name}, and you can see when they play.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <a
          href={link ? `https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}` : undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("challenge_created", "whatsapp")}
          className="press flex h-12 items-center justify-center rounded-full bg-[#25D366] font-bold text-ink"
        >
          whatsapp
        </a>
        <a
          href={link ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}` : undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("challenge_created", "linkedin")}
          className="press flex h-12 items-center justify-center rounded-full bg-[#0A66C2] font-bold text-white"
        >
          linkedin
        </a>
        <button
          onClick={async () => {
            track("challenge_created", "copy");
            const ok = await copyText(`${msg} ${link}`);
            setCopied(ok ? "ok" : "fail");
            setTimeout(() => setCopied(null), 1800);
          }}
          className="press col-span-2 h-12 rounded-full bg-mar font-bold text-ink"
          aria-live="polite"
        >
          {copied === "ok" ? "challenge link copied ✓" : copied === "fail" ? "copy blocked here, long-press the link below" : "copy challenge link"}
        </button>
      </div>
      {link && <p className="mt-2 truncate text-[11px] text-cream/45">{link}</p>}
      {status && (
        <p className="mt-3 text-[13px] font-semibold text-cream/80">
          your links so far: {status.opened} opened, {status.played} played
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={onRematch} className="press h-12 rounded-full bg-cream font-bold text-ink">
          {copy.again}
        </button>
        <button onClick={onNewRival} className="press h-12 rounded-full border-2 border-cream/30 font-bold">
          fight a new rival
        </button>
      </div>
    </section>
  );
}

/** "and the winner is…": a short anticipation beat before the result. tap to skip; skipped with reduced motion. */
export function WinnerReveal({ battle, onDone }: { battle: Battle; onDone: () => void }) {
  const reduce = useReducedMotion();
  const [beat, setBeat] = useState<0 | 1>(0);
  const name = battle.winner === "tie" ? "nobody. it's a draw." : battle[battle.winner].name;
  useEffect(() => {
    if (reduce) {
      onDone();
      return;
    }
    const t1 = setTimeout(() => {
      setBeat(1);
      sfx.punch(true);
    }, 1050);
    const t2 = setTimeout(onDone, 2300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [reduce, onDone]);
  if (reduce) return null;
  const words = "and the winner is".split(" ");
  return (
    <motion.div
      role="status"
      aria-live="assertive"
      onClick={onDone}
      className="fixed inset-0 z-[60] grid cursor-pointer place-items-center bg-ink/92 px-6 text-center text-cream"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
    >
      <div>
        <p className="font-display text-[11vw] leading-[.9] sm:text-[72px]">
          {words.map((w, i) => (
            <motion.span key={w + i} className="mr-[0.2em] inline-block" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: beat ? 0.35 : 1 }} transition={{ delay: i * 0.12, ...spring.card }}>
              {w}
            </motion.span>
          ))}
          <motion.span className="inline-block" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 0.6, repeat: beat ? 0 : Infinity }}>
            …
          </motion.span>
        </p>
        <AnimatePresence>
          {beat === 1 && (
            <motion.p
              key="name"
              className="font-display mt-4 text-[18vw] leading-[.82] text-mar [text-shadow:0_6px_0_#D7192F] sm:text-[140px]"
              initial={{ scale: 3, opacity: 0, rotate: -12 }}
              animate={{ scale: 1, opacity: 1, rotate: -3 }}
              transition={spring.slam}
            >
              {name}
            </motion.p>
          )}
        </AnimatePresence>
        {beat === 1 && <Burst />}
        <p className="mt-8 text-[12px] text-cream/50">tap to skip</p>
      </div>
    </motion.div>
  );
}

function Burst() {
  const bits = Array.from({ length: 22 }, (_, i) => ({ a: (i / 22) * Math.PI * 2, d: 120 + ((i * 37) % 90), c: ["#F28C1B", "#D7192F", "#FFF4E2"][i % 3] }));
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute h-2.5 w-1.5 rounded-[2px]"
          style={{ background: b.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: Math.cos(b.a) * b.d * 1.6, y: Math.sin(b.a) * b.d, opacity: 0, rotate: 360 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}
