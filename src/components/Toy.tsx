"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge, JammieBadge } from "./Badge";
import { FighterCard } from "./FighterCard";
import { ReportView } from "./ReportView";
import { RewriteCard } from "./Rewrite";
import { Brawler, type Pose } from "./Brawler";
import { Tilt } from "./Tilt";
import * as sfx from "@/lib/sfx";
import type { Battle, BrandResearch } from "@/lib/types";
import { headline, loserName, score, winnerName } from "@/lib/codec";
import { postStream } from "@/lib/http";
import { enter } from "@/lib/curtain";
import { acceptReferral, rid, track, trackOpen, via, withRef } from "@/lib/referral";
import { NextMove, OutcomeHero, WinnerReveal } from "./ResultHero";
import { kindQuery, outcomeOf, type ResultKind } from "@/lib/personality";
import { ShareButton } from "./ShareButton";
import { BrandStage } from "./BrandVs";
import { AddInfo, ProgressBoard, SourcesView, type SideStep } from "./Research";
import { pairProblem, shortName } from "@/lib/brandInput";
import { spring } from "@/lib/motion";

type Phase = "input" | "loading" | "fight" | "result";

const EXAMPLES: [string, string][] = [
  ["apple.com", "samsung.com"],
  ["boat-lifestyle.com", "gonoise.com"],
  ["mamaearth.in", "plumgoodness.com"],
  ["notion.so", "coda.io"],
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// new screens (loading, fight, replay) start at the top, even if you tapped from far down the page
const toTop = () => {
  try {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch {}
};


type Challenge = { name: string; domain: string; persona: string } | null;

export default function Toy({ initial, initialCode, refFrom, initialA = "", challenge = null }: { initial?: Battle | null; initialCode?: string; refFrom?: string | null; initialA?: string; challenge?: Challenge }) {
  const [phase, setPhase] = useState<Phase>(initial ? "fight" : "input");
  const [a, setA] = useState(initialA); // a fighter named on the homepage walks in already named
  const [b, setB] = useState(challenge?.domain ?? ""); // a challenge puts the challenger in the rival corner
  const [kind, setKind] = useState<ResultKind>({ type: "first" }); // first fight, rematch or accepted challenge
  const [err, setErr] = useState<string | null>(null);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [steps, setSteps] = useState<SideStep[]>([]); // real progress from the server, per brand and per source
  const [research, setResearch] = useState<{ a: BrandResearch; b: BrandResearch } | null>(null);
  const [needs, setNeeds] = useState<{ side: "a" | "b"; brand: string; message: string; missing: string[] } | null>(null);
  const notes = useRef<{ a?: string; b?: string }>({}); // what the user pasted when a brand couldn't be researched
  const [battle, setBattle] = useState<Battle | null>(initial ?? null);
  const [code, setCode] = useState<string | null>(initialCode ?? null);
  const [shared, setShared] = useState(!!initial); // true only while showing a fight someone shared
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const m = sfx.initMute();
    if (m) queueMicrotask(() => setMuted(true));
  }, []);

  // fight timeline
  const [step, setStep] = useState(-1); // -1 intro, 0..4 rounds, 5 ko
  const [hit, setHit] = useState<"a" | "b" | "tie" | null>(null);
  const runId = useRef(0);
  const battleRef = useRef<Battle | null>(battle);
  useEffect(() => {
    battleRef.current = battle;
  }, [battle]);


  useEffect(() => {
    trackOpen();
    acceptReferral(refFrom ?? null, challenge ? "challenge_open" : "referral_open");
  }, [refFrom, challenge]);

  const playFight = useCallback(async () => {
    const id = ++runId.current;
    await sleep(0);
    if (runId.current !== id) return;
    setHit(null);
    setStep(-1);
    sfx.whoosh();
    await sleep(520);
    if (runId.current !== id) return;
    sfx.punch(true);
    await sleep(1180);
    for (let i = 0; i < 5; i++) {
      if (runId.current !== id) return;
      setStep(i);
      setHit(null);
      sfx.bell();
      await sleep(700);
      if (runId.current !== id) return;
      const w = battleRef.current?.rounds[i].winner ?? null;
      setHit(w);
      if (w === "tie") sfx.block();
      else sfx.punch(i === 4);
      await sleep(1000);
    }
    if (runId.current !== id) return;
    setHit(null);
    setStep(5);
    const b = battleRef.current;
    if (b && b.winner !== "tie" && !b.onPoints) sfx.ko();
    else sfx.bell();
    setTimeout(() => sfx.cheer(), 250);
    await sleep(2000);
    if (runId.current !== id) return;
    setPhase("result");
  }, []);

  useEffect(() => {
    if (phase === "fight") playFight();
  }, [phase, playFight]);

  const skip = () => {
    runId.current++;
    setStep(5);
    setHit(null);
    setPhase("result");
  };

  const busy = useRef(false); // one fight at a time, however many times the button is pressed
  const inflight = useRef<AbortController | null>(null);

  async function start(x = a, y = b, fresh = false) {
    if (busy.current) return;
    sfx.unlock();
    sfx.blip();
    setErr(null);
    setSuggest([]);
    const problem = pairProblem(x, y);
    if (problem) {
      setErr(problem.msg);
      return;
    }
    busy.current = true;
    setNeeds(null);
    setSteps([]);
    track("game_start");
    // a rematch sets its own kind; otherwise fighting the challenger counts as taking the challenge
    if (!fresh) setKind(challenge && y.trim() === challenge.domain ? { type: "challenge", by: challenge.name } : { type: "first" });
    setShared(false);
    setPhase("loading");
    toTop();
    const ctl = new AbortController();
    inflight.current = ctl;
    const t0 = performance.now();
    try {
      // no minimum wait: the fight starts the moment the real result is back
      const onEvent = (e: Record<string, unknown>) => {
        if (e.t !== "step" || ctl.signal.aborted) return;
        const st = e as unknown as SideStep;
        setSteps((prev) => {
          const i = prev.findIndex((p) => p.side === st.side && p.id === st.id);
          if (i < 0) return [...prev, st];
          const next = prev.slice();
          next[i] = st;
          return next;
        });
      };
      const r = await postStream<{ battle: Battle; code: string; research?: { a: BrandResearch; b: BrandResearch } }>(
        "/api/battle",
        { a: x, b: y, ref: via(), visitor: rid(), fresh, notes: notes.current },
        onEvent,
        ctl.signal,
      );
      if (ctl.signal.aborted) return; // cancelled: cancel() already put the screen back
      if (!r.ok) {
        if (Array.isArray(r.data.suggest)) setSuggest((r.data.suggest as string[]).slice(0, 3));
        // a brand we couldn't research: ask the user for what's missing instead of failing the whole fight
        if (r.data.needs === "a" || r.data.needs === "b") {
          setNeeds({ side: r.data.needs, brand: String(r.data.brand || (r.data.needs === "a" ? x : y)), message: r.error, missing: Array.isArray(r.data.missing) ? (r.data.missing as string[]) : [] });
          setPhase("input");
          return;
        }
        throw new Error(r.error);
      }
      const data = r.data;
      setResearch(data.research ?? null);
      setBattle(data.battle);
      setCode(data.code);
      setElapsed(Math.round((performance.now() - t0) / 100) / 10);
      try {
        history.replaceState(null, "", `/b/${data.code}`);
        document.title = `${headline(data.battle)} · edge by edge`; // keep the tab title in step with the url
      } catch {}
      setPhase("fight");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "the toaster jammed. try again.");
      setPhase("input");
    } finally {
      if (inflight.current === ctl) {
        inflight.current = null;
        busy.current = false;
      }
    }
  }

  function cancel() {
    inflight.current?.abort();
    inflight.current = null;
    busy.current = false;
    setPhase("input");
  }

  function fightBack() {
    if (!battle) return;
    track("fight_back", `${battle.a.domain} vs ${battle.b.domain}`);
    const loserIsA = battle.winner === "a" ? false : true;
    const mine = loserIsA ? battle.a.domain : battle.b.domain;
    const theirs = loserIsA ? battle.b.domain : battle.a.domain;
    setA(mine);
    setB(theirs);
    start(mine, theirs);
  }

  // same two brands, judged again from scratch
  function rematch() {
    if (!battle) return;
    track("rematch", `${battle.a.domain} vs ${battle.b.domain}`);
    setKind({ type: "rematch", prev: outcomeOf(battle) });
    setA(battle.a.domain);
    setB(battle.b.domain);
    start(battle.a.domain, battle.b.domain, true);
  }

  // keep your brand, pick someone new to fight
  function newRival() {
    if (!battle) return;
    const mine = battle.a.domain;
    newFight();
    setA(mine);
  }

  function newFight() {
    runId.current++;
    notes.current = {};
    setNeeds(null);
    setResearch(null);
    setErr(null);
    setSuggest([]);
    setShared(false);
    toTop();
    setBattle(null);
    setCode(null);
    setA("");
    setB("");
    setPhase("input");
    try {
      history.replaceState(null, "", "/fight");
      document.title = "the brand fight · edge by edge";
    } catch {}
  }

  // picking the brands happens in daylight, like the homepage; the bell turns the page into the night arena
  const night = phase === "fight" || phase === "result";
  // the page root goes dark with the arena (body backgrounds paint over negative-z layers otherwise)
  useEffect(() => {
    document.documentElement.classList.toggle("night", night);
    return () => document.documentElement.classList.remove("night");
  }, [night]);
  return (
    // people who switched on "reduce motion" on their device get the same screens without the big movement
    <MotionConfig reducedMotion="user">
    <main className={`relative mx-auto flex min-h-dvh w-full max-w-[860px] flex-col px-4 pb-10 pt-4 transition-colors duration-500 sm:px-6 ${night ? "arena-dark" : ""}`}>
      {/* the bell rings: the page itself turns into the night arena */}
      <motion.div aria-hidden className="hud-grid pointer-events-none fixed inset-0 -z-10" initial={false} animate={{ opacity: night ? 1 : 0 }} transition={{ duration: 0.6 }} />
      <header className="flex items-center justify-between">
        <button onClick={() => enter("/")} className="press flex items-center gap-2" aria-label="edge by edge home">
          <Badge size={30} />
          <span className="font-display text-[24px] leading-none">
            edge <span className="text-[14px] text-jam">by</span> edge
          </span>
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const m = !muted;
              sfx.setMuted(m);
              setMuted(m);
              if (!m) sfx.blip();
            }}
            aria-label={muted ? "turn sound on" : "turn sound off"}
            className="press grid h-9 w-9 place-items-center rounded-full border border-ink/10 bg-white text-[16px] shadow-sm"
          >
            {muted ? "🔇" : "🔊"}
          </button>
          <JammieBadge href="/go/waitlist?from=badge" onClick={withRef} />
        </div>
      </header>

      <AnimatePresence mode="wait">
        {(phase === "input" || phase === "loading") && (
          <Lobby
            key="lobby"
            a={a}
            b={b}
            setA={(v) => {
              setA(v);
              notes.current.a = undefined; // notes belong to the brand they were written for
            }}
            setB={(v) => {
              setB(v);
              notes.current.b = undefined;
            }}
            err={err}
            suggest={suggest}
            challenge={challenge}
            busy={phase === "loading"}
            steps={steps}
            needs={needs}
            onAddInfo={(side, text) => {
              notes.current[side] = text;
              setNeeds(null);
              start();
            }}
            onDismissNeeds={() => setNeeds(null)}
            onStart={() => start()}
            onCancel={cancel}
            onExample={(x, y) => {
              notes.current = {};
              setA(x);
              setB(y);
              start(x, y);
            }}
          />
        )}
        {(phase === "fight" || phase === "result") && battle && (
          <motion.section key="arena" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Arena battle={battle} step={phase === "result" ? 5 : step} hit={hit} done={phase === "result"} onSkip={skip} />
            {phase === "result" && code && (
              <ResultView battle={battle} code={code} research={shared ? null : research} shared={shared} elapsed={elapsed} refFrom={refFrom} onFightBack={fightBack} onNew={newFight} onRematch={rematch} onNewRival={newRival} kind={kind} onReplay={() => { runId.current++; setStep(-1); setHit(null); toTop(); setPhase("fight"); }} />
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </main>
    </MotionConfig>
  );
}

/* ---------------------------------- lobby --------------------------------- */
// the "your brand vs your rival" screen. It stays on screen while the fight is judged,
// so the two corners can close in on the VS emblem instead of jumping to a new page.

const CYCLE = ["your brand", "mamaearth", "boat", "notion", "apple.com"];
const CYCLE_B = ["your rival", "plum goodness", "noise", "coda", "samsung.com"];

function useTypewriter(items: string[], active: boolean) {
  const [text, setText] = useState(items[0]);
  useEffect(() => {
    if (!active) return;
    let i = 0;
    let n = items[0].length;
    let dir = -1;
    let hold = 18;
    const t = setInterval(() => {
      if (hold > 0) {
        hold--;
        return;
      }
      n += dir;
      if (n <= 0) {
        dir = 1;
        i = (i + 1) % items.length;
      }
      if (n >= items[i].length) {
        dir = -1;
        hold = 22;
      }
      setText(items[i].slice(0, Math.max(0, n)));
    }, 70);
    return () => clearInterval(t);
  }, [items, active]);
  return text;
}

/** whole seconds since `active` turned on (a real clock, not a fake progress bar) */
function useElapsed(active: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t0 = Date.now();
    queueMicrotask(() => setS(0));
    const t = setInterval(() => setS(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(t);
  }, [active]);
  return s;
}

function Lobby({
  a,
  b,
  setA,
  setB,
  err,
  suggest,
  busy,
  steps,
  needs,
  onAddInfo,
  onDismissNeeds,
  onStart,
  onExample,
  onCancel,
  challenge,
}: {
  a: string;
  b: string;
  setA: (s: string) => void;
  setB: (s: string) => void;
  err: string | null;
  suggest: string[];
  busy: boolean;
  steps: SideStep[];
  needs: { side: "a" | "b"; brand: string; message: string; missing: string[] } | null;
  onAddInfo: (side: "a" | "b", text: string) => void;
  onDismissNeeds: () => void;
  onStart: () => void;
  onExample: (a: string, b: string) => void;
  onCancel: () => void;
  challenge?: Challenge;
}) {
  const refA = useRef<HTMLInputElement>(null);
  const refB = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<{ a: string | null; b: string | null }>({ a: null, b: null });
  const [shake, setShake] = useState(0);
  const phA = useTypewriter(CYCLE, !a);
  const phB = useTypewriter(CYCLE_B, !b);
  const armed = !pairProblem(a, b);

  // editing a corner clears its error straight away
  const edit = (side: "a" | "b", v: string) => {
    (side === "a" ? setA : setB)(v);
    if (errors[side]) setErrors((e) => ({ ...e, [side]: null }));
  };

  // example and suggestion chips fill both names themselves, so old field errors go too
  const pick = (x: string, y: string) => {
    setErrors({ a: null, b: null });
    onExample(x, y);
  };

  const submit = () => {
    if (busy) return; // one fight at a time
    const p = pairProblem(a, b);
    if (p) {
      setErrors({ a: p.side === "a" ? p.msg : null, b: p.side === "b" ? p.msg : null });
      setShake((n) => n + 1);
      (p.side === "b" ? refB : refA).current?.focus();
      return;
    }
    setErrors({ a: null, b: null });
    onStart();
  };

  return (
    <motion.section key="lobby" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.25 } }} className="flex flex-1 flex-col items-center pt-5 sm:pt-8">
      {challenge && !busy && (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring.card} className="mb-5 w-full max-w-[520px] rounded-[20px] bg-ink p-4 text-left text-cream shadow-[0_8px_0_#D7192F]">
          <p className="text-[12px] font-bold text-mar">you&apos;ve been challenged</p>
          <p className="font-display mt-1 text-[32px] leading-[.9]">{challenge.name} wants a fight.</p>
          <p className="mt-1 text-[14px] text-cream/75">they&apos;re {challenge.persona}. type your brand and see who takes it. 30 seconds, no sign-up.</p>
        </motion.div>
      )}

      <div className="text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1 key={busy ? "on" : "pick"} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={spring.card} className="font-display text-[48px] leading-[.88] sm:text-[64px]">
            {busy ? "fight's on." : "pick your fight."}
          </motion.h1>
        </AnimatePresence>
        <p className="mx-auto mt-2 max-w-[440px] text-[15px] text-fg2">
          {busy ? `${shortName(a)} vs ${shortName(b)}, five rounds. the judges are reading both brands now.` : "two brands, five rounds: branding, positioning, tagline, audience and creativity. jammie reads each one's homepage and socials, then scores the fight."}
        </p>
      </div>

      <form
        noValidate
        className="mt-6 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <BrandStage a={a} b={b} onA={(v) => edit("a", v)} onB={(v) => edit("b", v)} errors={busy ? { a: null, b: null } : errors} shake={shake} busy={busy} autoFocus={challenge && !a ? "a" : a && !b ? "b" : null} refA={refA} refB={refB} placeholders={{ a: phA, b: phB }} />

        <AnimatePresence mode="wait" initial={false}>
          {busy ? (
            <Judging key="judging" onCancel={onCancel} steps={steps} names={{ a: shortName(a), b: shortName(b) }} />
          ) : needs ? (
            <motion.div key="needs" className="mx-auto mt-6 w-full max-w-[520px]">
              <AddInfo
                brand={needs.brand}
                message={needs.message}
                missing={needs.missing}
                onSubmit={(text) => onAddInfo(needs.side, text)}
                onDismiss={() => {
                  onDismissNeeds();
                  (needs.side === "b" ? refB : refA).current?.focus();
                }}
              />
            </motion.div>
          ) : (
            <motion.div key="controls" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ ...spring.card, delay: 0.1 }} className="mx-auto mt-6 w-full max-w-[440px] space-y-3 text-center">
              <AnimatePresence>
                {err && (
                  <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl border border-jam/25 bg-white px-3 py-2 text-[14px] font-semibold text-jamink shadow-sm">
                    <p>{err}</p>
                    {armed && (
                      <button type="button" onClick={submit} className="mt-1 text-[13px] font-bold text-ink underline underline-offset-2">
                        try again
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              {err && suggest.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-[12px] font-semibold text-fg3">try a real rival:</span>
                  {suggest.map((s, i) => (
                    <motion.button
                      key={s}
                      type="button"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ ...spring.snap, delay: 0.1 + i * 0.07 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => pick(a, s)}
                      className="rounded-full border border-jam/30 bg-white px-3 py-1.5 text-[13px] font-bold text-jam shadow-sm"
                    >
                      vs {s}
                    </motion.button>
                  ))}
                </div>
              )}
              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                className={`relative h-[58px] w-full overflow-hidden rounded-full bg-mar text-[19px] font-bold text-ink shadow-[0_6px_0_#9A5200] transition-[transform,box-shadow,opacity] duration-200 active:translate-y-[3px] active:shadow-[0_3px_0_#9A5200] ${armed ? "" : "opacity-60"}`}
              >
                {armed && <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-white/35" animate={{ x: ["0%", "450%"] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.2, ease: "easeInOut" }} />}
                <span className="relative">{armed ? `start ${shortName(a)} vs ${shortName(b)}` : "start the fight"}</span>
              </motion.button>
              <p className="text-[12px] text-fg3">no sign-up. about 20 seconds for a new pair. free.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {!busy && (
        <div className="mt-7 w-full max-w-[520px] text-center">
          <p className="text-[12px] font-semibold text-fg3">or watch a classic</p>
          <motion.div className="mt-2 flex flex-wrap justify-center gap-2" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { delayChildren: 0.7, staggerChildren: 0.06 } } }}>
            {EXAMPLES.map(([x, y]) => (
              <motion.button
                key={x}
                type="button"
                variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => pick(x, y)}
                className="rounded-full border border-ink/15 bg-white px-3 py-1.5 text-[13px] font-semibold shadow-sm"
              >
                {x.split(".")[0]} <span className="text-jam">vs</span> {y.split(".")[0]}
              </motion.button>
            ))}
          </motion.div>
        </div>
      )}
    </motion.section>
  );
}

/** what's happening while the fight is judged: honest status, a real clock, and a way out */
function Judging({ onCancel, steps, names }: { onCancel: () => void; steps: SideStep[]; names: { a: string; b: string } }) {
  const s = useElapsed(true);
  return (
    <motion.div key="judging" role="status" aria-live="polite" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.card} className="mx-auto mt-7 w-full max-w-[420px] text-center">
      <p className="font-display text-[30px] leading-none">the judges are scoring it</p>
      <p className="mt-2 text-[13.5px] text-fg2">each source below reports in as it finishes. if a homepage turns us away, we check public sources instead.</p>
      <div className="relative mx-auto mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <motion.span className="absolute inset-y-0 w-1/3 rounded-full" style={{ background: "linear-gradient(90deg, #F28C1B, #D7192F)" }} animate={{ x: ["-100%", "300%"] }} transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }} />
      </div>
      <p className="mt-2 text-[12px] tabular-nums text-fg3">{s}s</p>
      <ProgressBoard steps={steps} names={names} />
      {s >= 30 && <p className="mt-1 text-[12.5px] text-fg2">taking longer than usual. some sites are slow to read.</p>}
      <button type="button" onClick={onCancel} className="mt-3 rounded-full px-3 py-1.5 text-[13px] font-semibold text-fg3 underline underline-offset-4 hover:text-ink">
        cancel
      </button>
    </motion.div>
  );
}

/* ---------------------------------- arena --------------------------------- */

// fighting-game health: each lost round costs more the bigger the stat gap
function hpAfter(battle: Battle, upto: number) {
  let a = 100;
  let b = 100;
  battle.rounds.slice(0, upto).forEach((r) => {
    const gap = Math.abs(battle.a.stats[r.category] - battle.b.stats[r.category]);
    const dmg = 14 + gap * 5;
    if (r.winner === "a") b -= dmg;
    else if (r.winner === "b") a -= dmg;
    else {
      a -= 4;
      b -= 4;
    }
  });
  return { a: Math.max(4, a), b: Math.max(4, b) };
}

function Arena({ battle, step, hit, done, onSkip }: { battle: Battle; step: number; hit: "a" | "b" | "tie" | null; done: boolean; onSkip: () => void }) {
  const over = step === 5 || done;
  const revealed = Math.max(0, Math.min(5, over ? 5 : step + 1));
  const counted = over ? 5 : step < 0 ? 0 : hit ? step + 1 : step;
  const hp = hpAfter(battle, counted);
  const knockout = over && battle.winner !== "tie" && !battle.onPoints;
  if (knockout) hp[battle.winner === "a" ? "b" : "a"] = 0;
  const round = step >= 0 && step < 5 ? battle.rounds[step] : null;

  const pose = (side: "a" | "b"): Pose => {
    if (over) {
      if (battle.winner === "tie") return "block";
      if (battle.winner === side) return "win";
      return knockout ? "ko" : "hurt";
    }
    if (!hit) return "idle";
    if (hit === "tie") return "block";
    return hit === side ? "punch" : "hurt";
  };

  return (
    <div className="relative">
      {/* health bars */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <HpBar name={battle.a.name} hp={hp.a} side="a" />
        <div className="font-display grid h-10 w-10 place-items-center rounded-full bg-ink text-[18px] text-mar shadow-md">{over ? (knockout ? "ko" : "end") : step < 0 ? "vs" : step + 1}</div>
        <HpBar name={battle.b.name} hp={hp.b} side="b" />
      </div>

      {step === -1 && !done ? (
        <VersusScreen a={battle.a.name} b={battle.b.name} />
      ) : (
        <>
          {/* the stage */}
          <div className="relative mt-3 h-[230px] overflow-hidden rounded-[26px] bg-[linear-gradient(180deg,#1B1E22_0%,#0D0F12_70%)] [perspective:600px] sm:h-[270px]">
            {/* crowd lights */}
            {[12, 30, 50, 70, 88].map((x, k) => (
              <motion.span key={x} className="absolute top-3 h-2 w-2 rounded-full bg-mar" style={{ left: `${x}%` }} animate={{ opacity: [0.2, 1, 0.2], scale: [1, 1.6, 1] }} transition={{ duration: 1.4, repeat: Infinity, delay: k * 0.22 }} />
            ))}
            <div className="absolute inset-x-0 top-6 h-24 bg-[radial-gradient(ellipse_at_top,rgba(242,140,27,.28),transparent_70%)]" />
            {/* ropes */}
            {[64, 84, 104].map((y) => (
              <div key={y} className="absolute inset-x-0 h-[3px] bg-jam/70" style={{ top: y }} />
            ))}
            {/* 3d floor */}
            <div className="absolute inset-x-[-20%] bottom-[-40px] h-[120px] origin-bottom bg-[repeating-linear-gradient(90deg,#2A2E34_0_2px,transparent_2px_48px),linear-gradient(#202328,#16181B)] [transform:rotateX(62deg)]" />
            {/* round banner */}
            <div className="absolute inset-x-0 top-2 z-20 text-center">
              <AnimatePresence mode="wait">
                {round && (
                  <motion.div key={round.category} initial={{ y: -20, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 10, opacity: 0 }} transition={{ type: "spring", stiffness: 400, damping: 22 }}>
                    <div className="text-[10px] font-bold uppercase tracking-[.22em] text-white/60">round {step + 1}</div>
                    <div className="font-display text-[30px] leading-none text-white">{round.category}</div>
                  </motion.div>
                )}
                {over && (
                  <motion.div key="ko" initial={{ scale: 3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} transition={{ type: "spring", stiffness: 420, damping: 14 }}>
                    <div className="font-display text-[44px] leading-none text-mar [text-shadow:0_4px_0_#0D0F12]">{knockout ? "k.o." : battle.winner === "tie" ? "draw" : "decision"}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {/* fighters */}
            <div className="absolute inset-x-0 bottom-3 flex items-end justify-between px-1 sm:px-10">
              <motion.div initial={{ x: -160 }} animate={{ x: hit === "a" ? 30 : 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
                <Brawler name={battle.a.name} side="a" pose={pose("a")} size={138} />
              </motion.div>
              <motion.div initial={{ x: 160 }} animate={{ x: hit === "b" ? -30 : 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
                <Brawler name={battle.b.name} side="b" pose={pose("b")} size={138} />
              </motion.div>
            </div>
            {/* impact */}
            <AnimatePresence>
              {hit && (
                <motion.div key={`hit-${step}`} initial={{ scale: 0.2, opacity: 0, rotate: -25 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} exit={{ scale: 1.8, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 13 }} className="pointer-events-none absolute left-1/2 top-[44%] z-20 -translate-x-1/2">
                  <div className={`font-display rounded-xl px-3 py-0.5 text-[36px] shadow-lg ${hit === "tie" ? "bg-white text-ink" : "bg-mar text-ink"}`}>{hit === "tie" ? "block" : ["pow", "bam", "wham", "kapow", "boom"][step % 5]}</div>
                </motion.div>
              )}
            </AnimatePresence>
            {/* white hit flash */}
            <AnimatePresence>
              {hit && hit !== "tie" && <motion.div key={`flash-${step}`} initial={{ opacity: 0.55 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }} className="pointer-events-none absolute inset-0 z-10 bg-white" />}
            </AnimatePresence>
            {over && <Confetti />}
          </div>

          {/* commentary */}
          <div className="mt-2 h-[22px] text-center" aria-live="polite">
            <AnimatePresence mode="wait">
              {round && hit && (
                <motion.p key={`c-${step}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[14px] font-semibold italic text-fg2">
                  “{round.line || (round.winner === "tie" ? "dead even" : `${battle[round.winner].name} takes it`)}”
                </motion.p>
              )}
              {over && (
                <motion.p key="head" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="font-display text-[22px] leading-none">
                  {headline(battle)}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {/* the fighter cards, with 3d tilt */}
          <div className="relative mt-3 grid grid-cols-2 gap-2.5 sm:gap-5">
            {(["a", "b"] as const).map((side, k) => (
              <motion.div key={side} initial={{ rotateY: side === "a" ? -100 : 100, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.15 + k * 0.12, type: "spring", stiffness: 160, damping: 16 }} style={{ transformPerspective: 900 }} className={hit && hit !== "tie" && hit !== side ? "shake" : ""}>
                <Tilt>
                  <FighterCard
                    f={battle[side]}
                    side={side}
                    revealed={revealed}
                    active={round?.category ?? null}
                    won={over && battle.winner === side}
                    // the card that takes the round steps forward, the other steps back
                    state={over ? (battle.winner === "tie" ? "idle" : battle.winner === side ? "selected" : "inactive") : hit && hit !== "tie" ? (hit === side ? "selected" : "inactive") : "idle"}
                  />
                </Tilt>
              </motion.div>
            ))}
          </div>
        </>
      )}

      {!done && (
        <div className="mt-3 text-center">
          <button onClick={onSkip} className="press text-[12px] font-semibold text-fg3 underline underline-offset-4">
            skip to the result
          </button>
        </div>
      )}
    </div>
  );
}

function HpBar({ name, hp, side }: { name: string; hp: number; side: "a" | "b" }) {
  const low = hp <= 30;
  return (
    <div className={side === "b" ? "text-right" : ""}>
      <div className={`font-display truncate text-[18px] leading-none ${side === "b" ? "text-jam" : ""}`}>{name}</div>
      <div className={`mt-1 h-3.5 overflow-hidden rounded-full border-2 border-ink bg-ink/80 ${side === "b" ? "rotate-180" : ""}`}>
        <motion.div className={`h-full ${low ? "bg-jam" : "bg-[linear-gradient(90deg,#F28C1B,#FFD166)]"}`} initial={{ width: "100%" }} animate={{ width: `${hp}%` }} transition={{ type: "spring", stiffness: 120, damping: 18 }} />
      </div>
    </div>
  );
}

function VersusScreen({ a, b }: { a: string; b: string }) {
  return (
    <div className="relative mt-2 h-[420px] overflow-hidden rounded-[28px] sm:h-[460px]">
      {/* two halves split by the badge's jagged edge */}
      <motion.svg initial={{ x: "-100%" }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }} className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 0 H56 L48 16 L58 33 L48 50 L58 67 L48 84 L54 100 H0 Z" fill="#0D0F12" />
      </motion.svg>
      <motion.svg initial={{ x: "100%" }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }} className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M100 0 H56 L48 16 L58 33 L48 50 L58 67 L48 84 L54 100 H100 Z" fill="#D7192F" />
      </motion.svg>
      {/* speed lines */}
      <div className="absolute inset-0 opacity-20 [background:repeating-linear-gradient(115deg,transparent_0_18px,rgba(255,255,255,.5)_18px_20px)]" />
      {/* names */}
      <motion.div initial={{ x: -120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.15, type: "spring", stiffness: 300, damping: 20 }} className="absolute left-4 top-8 max-w-[46%] text-left text-white sm:left-8">
        <div className="text-[10px] font-bold uppercase tracking-[.2em] opacity-70">your brand</div>
        <div className="font-display break-words text-[44px] leading-[.85] sm:text-[64px]">{a}</div>
      </motion.div>
      <motion.div initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.25, type: "spring", stiffness: 300, damping: 20 }} className="absolute bottom-10 right-4 max-w-[46%] text-right text-white sm:right-8">
        <div className="text-[10px] font-bold uppercase tracking-[.2em] opacity-70">your rival</div>
        <div className="font-display break-words text-[44px] leading-[.85] sm:text-[64px]">{b}</div>
      </motion.div>
      {/* fighters charge in */}
      <motion.div initial={{ x: -200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.1, type: "spring", stiffness: 220, damping: 18 }} className="absolute bottom-2 left-0">
        <Brawler name={a} side="a" pose="idle" size={150} />
      </motion.div>
      <motion.div initial={{ x: 200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2, type: "spring", stiffness: 220, damping: 18 }} className="absolute right-0 top-28">
        <Brawler name={b} side="b" pose="idle" size={150} />
      </motion.div>
      {/* the slam */}
      <motion.div initial={{ scale: 4, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ delay: 0.45, type: "spring", stiffness: 520, damping: 14 }} className="absolute inset-0 grid place-items-center">
        <div className="font-display text-[120px] leading-none text-mar [text-shadow:0_6px_0_#0D0F12] sm:text-[160px]">vs</div>
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 0.85, 0] }} transition={{ duration: 0.95, times: [0, 0.52, 0.6, 1] }} className="pointer-events-none absolute inset-0 bg-white" />
    </div>
  );
}

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: (i * 37) % 100,
        d: 0.8 + ((i * 13) % 10) / 10,
        r: (i * 47) % 360,
        c: ["#F28C1B", "#D7192F", "#0D0F12", "#FFB3C4"][i % 4],
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 -top-10 z-20 h-[120%] overflow-hidden">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute h-2.5 w-1.5 rounded-[2px]"
          style={{ left: `${b.x}%`, background: b.c }}
          initial={{ y: -20, rotate: b.r, opacity: 1 }}
          animate={{ y: 520, rotate: b.r + 360, opacity: 0 }}
          transition={{ duration: 1.6 * b.d, ease: "easeIn", delay: (i % 6) * 0.05 }}
        />
      ))}
    </div>
  );
}

/* --------------------------------- result --------------------------------- */

function ResultView({ battle, code, research, shared, elapsed, onFightBack, onNew, onReplay, onRematch, onNewRival, kind }: { battle: Battle; kind: ResultKind; code: string; research: { a: BrandResearch; b: BrandResearch } | null; shared: boolean; elapsed: number | null; refFrom?: string | null; onFightBack: () => void; onNew: () => void; onReplay: () => void; onRematch: () => void; onNewRival: () => void }) {
  const [showScores, setShowScores] = useState(true); // the player decides whether their numbers go on the card
  const [ready, setReady] = useState(shared);
  const finishReveal = useCallback(() => setReady(true), []);
  const win = winnerName(battle);
  const lose = loserName(battle);
  const { wa, wb } = score(battle);
  const url = typeof window !== "undefined" ? `${location.origin}/b/${code}?ref=${rid()}` : "";
  const text = win
    ? `${win} just beat ${lose}${battle.onPoints ? " on points" : ` ${Math.max(wa, wb)}–${Math.min(wa, wb)}`} on edge by edge 🥊 think your brand can do better? fight back:`
    : `${battle.a.name} vs ${battle.b.name} ended in a dead heat on edge by edge 🥊 settle it:`;
  const loserFighter = battle.winner === "a" ? battle.b : battle.a;
  const weak = battle.winner === "tie" ? battle.a.weakness : loserFighter.weakness;
  const waitlistHref = "/go/waitlist?from=result";

  // saves the static result card (rendered on the server, no css animation needed). true only when it really worked
  async function download(): Promise<boolean> {
    track("share_download");
    try {
      const res = await fetch(`/api/og/${code}?format=story${showScores ? "" : "&scores=0"}${kindQuery(kind)}`);
      if (!res.ok) throw new Error(`card ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], `edge-by-edge-${battle.a.name}-vs-${battle.b.name}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text} ${url}` });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000); // revoking right away can cancel the download in some browsers
      }
      return true;
    } catch {
      return false;
    }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-4 space-y-3">
      {/* anticipation first, then the result settles in and the share actions arrive */}
      <AnimatePresence>{!shared && !ready && <WinnerReveal battle={battle} onDone={finishReveal} />}</AnimatePresence>
      {!shared && ready && <OutcomeHero battle={battle} kind={kind} />}
      {!shared && ready && (
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, type: "spring", stiffness: 260, damping: 24 }}>
          <NextMove battle={battle} code={code} onRematch={onRematch} onNewRival={onNewRival} />
        </motion.div>
      )}
      <div className="rounded-2xl bg-white p-4 text-center shadow-sm">
        <p className="text-[16px] font-semibold italic">“{battle.roast}”</p>
        <p className="mt-1 text-[11px] text-fg3">
          jammie&apos;s hot take · opinion, not science{battle.judge === "quick" ? " · quick read of the homepage copy" : ""}
          {elapsed ? ` · ${elapsed}s` : ""}
        </p>
        <p className="mt-0.5 text-[11px] text-fg3">
          {research ? (
            <>
              {(["a", "b"] as const).map((s, i) => (
                <span key={s}>
                  {i > 0 && " · "}
                  {research[s].name}: {research[s].via === "direct" || research[s].via === "google" ? "homepage" : research[s].via === "user" ? "your notes" : "public sources"}, {research[s].confidence} confidence
                </span>
              ))}{" "}
              · <a href="#sources-h" className="font-semibold underline underline-offset-2">see sources</a>
            </>
          ) : (
            <>
              read from{" "}
              <a href={`https://${battle.a.domain}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">{battle.a.domain}</a>
              {" & "}
              <a href={`https://${battle.b.domain}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">{battle.b.domain}</a>
            </>
          )}
        </p>
      </div>

      {shared && (
        <button onClick={onFightBack} className="press h-[54px] w-full rounded-full bg-ink text-[17px] font-bold text-white">
          🥊 fight back as {loserFighter.name}
        </button>
      )}

      <div className="rounded-2xl bg-ink p-4 text-white ring-1 ring-cream/15">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] font-bold uppercase tracking-[.14em] text-mar">share your result card</p>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-cream/80">
            <input type="checkbox" checked={showScores} onChange={(e) => setShowScores(e.target.checked)} className="h-4 w-4 accent-[#F28C1B]" />
            show scores
          </label>
        </div>
        <ShareButton text={text} url={url} onDownload={download} />
      </div>

      <RewriteCard key={code} battle={battle} code={code} onWaitlist={withRef} />

      <div className="pt-2">
        <p className="font-display text-[30px] leading-none">the full breakdown</p>
        <p className="text-[13px] text-fg3">edge by edge, what we saw on each homepage and what to fix</p>
      </div>
      {battle.report ? (
        <>
          <ReportView battle={battle} />
          {research && <SourcesView research={research} />}
        </>
      ) : (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-sm">
          <div className="space-y-2 blur-[3px]" aria-hidden>
            {[90, 75, 82, 60].map((w, i) => (
              <div key={i} className="h-3 rounded-full bg-ink/10" style={{ width: `${w}%` }} />
            ))}
          </div>
          <div className="absolute inset-0 grid place-items-center bg-white/60 p-4 text-center">
            <p className="text-[14px] font-bold">the full report is for fighters. start a fight to get yours.</p>
          </div>
        </motion.div>
      )}

      <a href={waitlistHref} onClick={withRef} className="press block rounded-2xl border-2 border-jam bg-white p-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://design.jammie.ai/assets/logo/mark-lid.svg" alt="jammie" width={40} height={40} className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold text-jam">{battle.winner === "tie" ? "weak spot spotted" : `${loserFighter.name}'s weak spot`}</p>
            <p className="font-display text-[22px] leading-tight">{weak}</p>
            <p className="text-[13px] text-fg2">{battle.fix}</p>
          </div>
        </div>
        <p className="mt-3 text-[14px] font-semibold">building a brand is chaos. jammie is an ai marketing teammate that helps you fix exactly this kind of thing.</p>
        <div className="mt-3 flex h-11 items-center justify-center rounded-full bg-jam font-bold text-white">meet jammie: join the waitlist →</div>
      </a>

      <div className="flex justify-center gap-4 pt-1 text-[13px] font-semibold">
        <button onClick={onReplay} className="press text-fg2 underline underline-offset-4">replay the fight</button>
        <button onClick={onNew} className="press text-jam underline underline-offset-4">start your own fight</button>
      </div>
    </motion.div>
  );
}
