"use client";

import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useId, useState, type RefObject } from "react";
import { spring } from "@/lib/motion";
import { brandProblem, shortName } from "@/lib/brandInput";

// "Your brand vs your rival", in the homepage's look: a solid ink corner and a solid strawberry
// corner meeting at the jagged seam, with a marmalade VS disc on the seam.
// Visual only. The parent owns the values, validation messages and submitting.

/* ------------------------------- tokens -------------------------------- */

export const CORNER = {
  a: { bg: "#0D0F12", fg: "#FFF4E2", accent: "#F28C1B", accentFg: "#0D0F12", tag: "your brand", dir: -1 },
  b: { bg: "#D7192F", fg: "#FFF4E2", accent: "#FFF4E2", accentFg: "#D7192F", tag: "your rival", dir: 1 },
} as const;
export type Side = keyof typeof CORNER;

const TOOTH = 20; // depth of the jagged seam, px
const GAP = 3; // cream showing between the two corners, px

/** the jagged edge where the corners meet: right/left edges side by side, bottom/top edges stacked */
function seam(side: Side, wide: boolean) {
  const n = wide ? 6 : 8;
  const pts: string[] = [];
  const at = (k: number) => `${(k / n) * 100}%`;
  if (wide) {
    if (side === "a") {
      pts.push("0 0");
      for (let k = 0; k <= n; k++) pts.push(`${k % 2 ? `calc(100% - ${TOOTH}px)` : "100%"} ${at(k)}`);
      pts.push("0 100%");
    } else {
      pts.push(`${TOOTH}px 0`, "100% 0", "100% 100%");
      for (let k = n; k >= 0; k--) pts.push(`${k % 2 ? "0px" : `${TOOTH}px`} ${at(k)}`);
    }
  } else if (side === "a") {
    pts.push("0 0", "100% 0");
    for (let k = n; k >= 0; k--) pts.push(`${at(k)} ${k % 2 ? `calc(100% - ${TOOTH}px)` : "100%"}`);
  } else {
    for (let k = 0; k <= n; k++) pts.push(`${at(k)} ${k % 2 ? "0px" : `${TOOTH}px`}`);
    pts.push("100% 100%", "0 100%");
  }
  return `polygon(${pts.join(", ")})`;
}

/** true at tablet width and up, where the corners sit side by side */
export function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return wide;
}

const valid = (v: string) => !!v.trim() && !brandProblem(v);

/** long names step the type down so the whole name stays readable in its corner */
const fit = (v: string) => {
  const n = v.trim().length;
  return n <= 9 ? "text-[40px] md:text-[48px]" : n <= 14 ? "text-[32px] md:text-[36px]" : "text-[24px] md:text-[28px]";
};

/* -------------------------------- stage -------------------------------- */

export function BrandStage({
  a,
  b,
  onA,
  onB,
  errors,
  shake,
  busy,
  autoFocus,
  refA,
  refB,
  placeholders,
}: {
  a: string;
  b: string;
  onA: (v: string) => void;
  onB: (v: string) => void;
  errors: { a: string | null; b: string | null };
  shake: number; // bumps each time a submit is refused, so the bad side shakes again
  busy: boolean; // the fight is being judged: corners lock and close in
  autoFocus: Side | null;
  refA: RefObject<HTMLInputElement | null>;
  refB: RefObject<HTMLInputElement | null>;
  placeholders: { a: string; b: string };
}) {
  const wide = useWide();
  const armed = valid(a) && valid(b);
  // while judging, the corners shove into each other at the seam
  const pull = (s: Side) => (busy ? (wide ? { x: -CORNER[s].dir * 4, y: 0 } : { x: 0, y: -CORNER[s].dir * 6 }) : { x: 0, y: 0 });
  return (
    <div className="relative">
      <div className="relative grid grid-cols-1 overflow-hidden rounded-[26px] shadow-[0_10px_0_rgba(13,15,18,.14)] md:grid-cols-2">
        <motion.div className="relative" initial={{ opacity: 0, x: -48 }} animate={{ opacity: 1, ...pull("a") }} transition={{ ...spring.card, delay: busy ? 0 : 0.05 }}>
          <Corner side="a" wide={wide} value={a} onChange={onA} error={errors.a} shake={shake} locked={busy} autoFocus={autoFocus === "a"} inputRef={refA} placeholder={placeholders.a} next={refB} />
        </motion.div>
        <motion.div
          className="relative"
          style={wide ? { marginLeft: -(TOOTH - GAP) } : { marginTop: -(TOOTH - GAP) }}
          initial={{ opacity: 0, x: 48 }}
          animate={{ opacity: 1, ...pull("b") }}
          transition={{ ...spring.card, delay: busy ? 0 : 0.17 }}
        >
          <Corner side="b" wide={wide} value={b} onChange={onB} error={errors.b} shake={shake} locked={busy} autoFocus={autoFocus === "b"} inputRef={refB} placeholder={placeholders.b} />
        </motion.div>
      </div>

      {/* the VS disc sits right on the seam */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        <VsEmblem armed={armed} clash={busy} />
      </div>
    </div>
  );
}

/* -------------------------------- corner ------------------------------- */

type Status = "empty" | "focus" | "typing" | "good" | "ready" | "invalid" | "ring";
const PILL: Record<Status, string> = {
  empty: "waiting",
  focus: "type a name",
  typing: "typing",
  good: "looks good",
  ready: "locked in",
  invalid: "check this",
  ring: "in the ring",
};

function Corner({
  side,
  wide,
  value,
  onChange,
  error,
  shake,
  locked,
  autoFocus,
  inputRef,
  placeholder,
  next,
}: {
  side: Side;
  wide: boolean;
  value: string;
  onChange: (v: string) => void;
  error: string | null;
  shake: number;
  locked: boolean;
  autoFocus: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  placeholder: string;
  next?: RefObject<HTMLInputElement | null>; // enter on your brand jumps to the rival when it's empty
}) {
  const c = CORNER[side];
  const reduce = useReducedMotion();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  // a refused submit shakes the corner that has the problem (without remounting the input)
  useEffect(() => {
    if (error && shake && !reduce && scope.current) animate(scope.current, { x: [0, -10, 10, -6, 6, 0] }, { duration: 0.42 });
  }, [shake, error, reduce, animate, scope]);

  const ok = valid(value);
  const status: Status = locked ? "ring" : error ? "invalid" : focused ? (value.trim() ? (ok ? "good" : "typing") : "focus") : ok ? "ready" : value.trim() ? "typing" : "empty";
  const lit = status === "ready" || status === "ring";
  const initial = (shortName(value)[0] || "").toUpperCase();
  const right = side === "b";
  // keep text clear of the VS disc that sits on the seam
  const pad = right ? "pt-16 pb-5 md:pt-6 md:pb-6 md:pl-20" : "pb-16 pt-5 md:pt-6 md:pb-6 md:pr-20";

  return (
    <div ref={scope} className="h-full">
      <label htmlFor={id} className={`relative block h-full cursor-text overflow-hidden px-5 ${pad}`} style={{ clipPath: seam(side, wide), background: c.bg, color: c.fg }}>
        {/* the brand's first letter as corner art; slams in when the name locks */}
        <AnimatePresence>
          {initial && (
            <motion.span
              key={initial}
              aria-hidden
              className={`font-display pointer-events-none absolute -bottom-10 select-none text-[170px] leading-none md:text-[210px] ${right ? "right-3" : "left-3"}`}
              style={{ color: c.fg }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.8, rotate: right ? 14 : -14 }}
              animate={{ opacity: lit ? 0.14 : 0.06, scale: 1, rotate: 0 }}
              exit={{ opacity: 0 }}
              transition={spring.slam}
            >
              {initial}
            </motion.span>
          )}
        </AnimatePresence>

        {/* top row: who this corner is + live status */}
        <div className="relative flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold opacity-80">{c.tag}</span>
          <motion.span
            key={status}
            initial={reduce ? false : { scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={spring.snap}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold"
            style={lit ? { background: c.accent, color: c.accentFg } : status === "invalid" ? { background: "#FFF4E2", color: "#0D0F12" } : { boxShadow: "inset 0 0 0 1.5px rgba(255,244,226,.35)", color: "rgba(255,244,226,.85)" }}
          >
            {lit ? <Check /> : status === "invalid" ? <span aria-hidden>!</span> : <Dot active={focused} />}
            {PILL[status]}
          </motion.span>
        </div>

        {/* the name itself: a big type field, or a locked plate while the fight is judged */}
        <div className="relative mt-2 h-[56px] md:h-[64px]">
          <AnimatePresence initial={false} mode="popLayout">
            {locked ? (
              <motion.p key="plate" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`font-display truncate leading-[56px] md:leading-[64px] ${fit(shortName(value))}`}>
                {shortName(value)}
              </motion.p>
            ) : (
              <motion.input
                key="input"
                ref={inputRef}
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && next?.current && !next.current.value.trim()) {
                    e.preventDefault();
                    next.current.focus();
                  }
                }}
                placeholder={placeholder}
                aria-label={c.tag}
                aria-invalid={!!error}
                aria-describedby={`${id}-msg`}
                autoFocus={autoFocus}
                maxLength={200}
                enterKeyHint={next ? "next" : "go"}
                inputMode="text"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                className={`vs-input font-display block h-full w-full bg-transparent leading-none text-cream outline-none transition-[font-size] duration-200 placeholder:text-cream/30 ${fit(value)}`}
                style={{ caretColor: c.accent }}
              />
            )}
          </AnimatePresence>
        </div>

        {/* underline, as on the homepage: fills with the accent on focus and stays full once locked */}
        <div className="relative h-[3px] w-full bg-cream/25">
          <motion.div
            className="absolute inset-y-0 left-0 w-full origin-left"
            style={{ background: c.accent }}
            initial={false}
            animate={{ scaleX: focused || lit ? 1 : value.trim() ? 0.35 : 0 }}
            transition={spring.card}
          />
        </div>

        {/* helper or error, always the same height so nothing jumps */}
        <p id={`${id}-msg`} role={error ? "alert" : undefined} className={`relative mt-2 min-h-[18px] text-[13px] ${error ? "font-bold text-cream" : "font-medium text-cream/65"}`}>
          {error ? `⚠ ${error}` : locked ? "reading their site and socials" : side === "a" ? "name or website, either works" : "a brand you actually compete with"}
        </p>
      </label>
    </div>
  );
}

function Check() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
    </svg>
  );
}

function Dot({ active }: { active: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className="block h-1.5 w-1.5 rounded-full bg-cream"
      animate={active && !reduce ? { opacity: [1, 0.25, 1] } : { opacity: active ? 1 : 0.5 }}
      transition={active ? { duration: 0.9, repeat: Infinity } : undefined}
    />
  );
}

/* --------------------------------- VS ---------------------------------- */

/** the VS disc: slams onto the seam, pops when both names are in, spins up while the fight is judged */
export function VsEmblem({ armed, clash }: { armed: boolean; clash: boolean }) {
  const reduce = useReducedMotion();
  const spin = reduce ? 0 : clash ? 1.4 : armed ? 6 : 0;
  return (
    <div className="relative grid h-[84px] w-[84px] place-items-center md:h-[112px] md:w-[112px]">
      {/* shockwaves while the fight is judged */}
      {clash &&
        !reduce &&
        [0, 0.45].map((d) => (
          <motion.span
            key={d}
            aria-hidden
            className="absolute inset-0 rounded-full border-[3px] border-mar"
            initial={{ scale: 1, opacity: 0.8 }}
            animate={{ scale: 2, opacity: 0 }}
            transition={{ duration: 0.9, delay: d, repeat: Infinity, ease: "easeOut" }}
          />
        ))}

      <motion.div
        className="relative grid h-full w-full place-items-center"
        initial={reduce ? { opacity: 0 } : { scale: 2.6, opacity: 0, rotate: -25 }}
        animate={{ scale: clash && !reduce ? 1.08 : armed && !reduce ? 1.04 : 1, opacity: 1, rotate: 0 }}
        transition={{ ...spring.slam, delay: 0.32 }}
      >
        {/* impact ring the moment it lands */}
        {!reduce && (
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full border-[3px] border-ink"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: [0.6, 1.8], opacity: [0.8, 0] }}
            transition={{ duration: 0.55, delay: 0.42, ease: "easeOut" }}
          />
        )}

        {/* the disc: marmalade with the homepage's hard shadow */}
        <div className="absolute inset-0 rounded-full border-[4px] border-cream bg-mar shadow-[0_6px_0_#9A5200]" />

        {/* tick ring on the disc, still until both names are in */}
        <motion.svg
          viewBox="0 0 100 100"
          className="absolute inset-[9%] h-[82%] w-[82%]"
          aria-hidden
          animate={spin ? { rotate: 360 } : { rotate: 0 }}
          transition={spin ? { duration: spin, repeat: Infinity, ease: "linear" } : undefined}
        >
          <circle cx="50" cy="50" r="46" fill="none" stroke="#0D0F12" strokeOpacity={armed || clash ? 0.55 : 0.2} strokeWidth="3" strokeDasharray="3 6" />
        </motion.svg>

        <span className="font-display relative text-[40px] leading-none text-ink md:text-[54px]">vs</span>
      </motion.div>
      <span className="sr-only" aria-live="polite">
        {clash ? "the fight is being judged" : armed ? "both brands are in. ready to fight." : ""}
      </span>
    </div>
  );
}
