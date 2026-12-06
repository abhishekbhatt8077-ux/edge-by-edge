"use client";

import { AnimatePresence, motion } from "motion/react";
import { CATEGORIES, type Category, type Fighter } from "@/lib/types";
import { personaOf } from "@/lib/personality";
import { spring } from "@/lib/motion";

// A collectible fighter card: glowing border in the corner's colour, OVR badge, the brand's
// personality, five stat chips that light up as each round is fought, and an ability box.
export const CODES: Record<Category, string> = {
  branding: "BRA",
  positioning: "POS",
  tagline: "TAG",
  audience: "AUD",
  creativity: "CRE",
};

export const overall = (f: Fighter) => Math.round((CATEGORIES.reduce((t, c) => t + f.stats[c], 0) / CATEGORIES.length) * 10);

export type CardState = "idle" | "selected" | "inactive";

const SIDE = {
  a: { glow: "#F28C1B", chip: "#F28C1B", label: "your brand" },
  b: { glow: "#D7192F", chip: "#FF4D5E", label: "your rival" },
};

export function FighterCard({
  f,
  side,
  revealed,
  active,
  won,
  state = "idle",
}: {
  f: Fighter;
  side: "a" | "b";
  revealed: number; // how many stats are revealed (0-5)
  active?: Category | null;
  won?: boolean;
  state?: CardState; // selected = took this round, inactive = lost it
}) {
  const s = SIDE[side];
  const shown = revealed >= 5;
  const persona = personaOf(f).persona;
  const lit = state === "selected" || won;
  return (
    <motion.div
      className="relative"
      animate={{ scale: state === "selected" ? 1.04 : state === "inactive" ? 0.96 : 1, opacity: state === "inactive" ? 0.55 : 1, y: state === "selected" ? -6 : 0 }}
      transition={spring.snap}
    >
      <AnimatePresence>
        {won && (
          <motion.div
            initial={{ y: -50, opacity: 0, rotate: -25, scale: 1.6 }}
            animate={{ y: 0, opacity: 1, rotate: -8, scale: 1 }}
            transition={spring.slam}
            className="absolute -top-5 left-1/2 z-20 -translate-x-1/2 text-[32px] drop-shadow"
            aria-hidden
          >
            👑
          </motion.div>
        )}
      </AnimatePresence>

      {/* the glowing frame */}
      <motion.div
        className="rounded-[18px] p-[2px]"
        style={{ background: `linear-gradient(150deg, ${s.glow}, ${s.glow}55 40%, ${s.glow}22 60%, ${s.glow})` }}
        animate={{ boxShadow: lit ? `0 0 0 1px ${s.glow}, 0 0 28px ${s.glow}88` : `0 0 0 0 ${s.glow}00, 0 10px 24px rgba(0,0,0,.35)` }}
        transition={{ duration: 0.3 }}
      >
        <div className="relative overflow-hidden rounded-[16px] bg-[#14171C] px-3 pb-3 pt-3 text-cream sm:px-4 sm:pb-4">
          {/* the brand's letter as card art, plus a sweep of light on hover */}
          <div aria-hidden className="font-display pointer-events-none absolute -bottom-6 -right-2 select-none text-[150px] leading-none sm:text-[200px]" style={{ color: `${s.glow}1f` }}>
            {(f.name.trim()[0] || "?").toUpperCase()}
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_30%,rgba(255,255,255,.07)_45%,transparent_60%)]" />

          {/* top: name + OVR badge */}
          <div className="relative flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-[.16em] opacity-60 sm:text-[10px]">{s.label}</div>
              <div className="font-display truncate text-[24px] leading-[.95] sm:text-[34px]">{f.name}</div>
            </div>
            <motion.div
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold text-ink sm:text-[12px]"
              style={{ background: s.glow }}
              animate={{ opacity: shown ? 1 : 0.35 }}
            >
              OVR {shown ? overall(f) : "··"}
            </motion.div>
          </div>
          <div className="relative mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border px-2 py-[1px] text-[10px] font-bold sm:text-[11px]" style={{ borderColor: `${s.glow}88`, color: s.chip }}>
              {persona.name}
            </span>
            <span className="truncate text-[10.5px] italic opacity-70 sm:text-[12px]">{f.title}</span>
          </div>

          {/* stat chips: each lights up when its round is fought */}
          <div className="relative mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {CATEGORIES.map((c, i) => {
              const show = i < revealed;
              const on = active === c;
              return (
                <motion.div
                  key={c}
                  className="flex flex-col items-center rounded-lg border py-1"
                  animate={{
                    backgroundColor: on ? s.glow : "rgba(255,244,226,0.04)",
                    borderColor: on ? s.glow : "rgba(255,244,226,0.12)",
                    color: on ? "#0D0F12" : "#FFF4E2",
                    scale: on ? 1.08 : 1,
                  }}
                  transition={spring.snap}
                >
                  <span className="text-[9px] font-bold tracking-[.08em] opacity-70">{CODES[c]}</span>
                  <motion.span key={show ? "on" : "off"} initial={show ? { scale: 1.8, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} className="font-display text-[20px] leading-none tabular-nums sm:text-[24px]">
                    {show ? f.stats[c] : "·"}
                  </motion.span>
                </motion.div>
              );
            })}
          </div>

          {/* ability box */}
          <motion.div animate={{ opacity: shown ? 1 : 0.25 }} className="relative mt-3 rounded-lg border border-cream/12 bg-black/25 px-2.5 py-2 text-[10.5px] leading-snug sm:text-[12px]">
            <span aria-hidden className="absolute -left-px -top-px h-2 w-2 border-l-2 border-t-2" style={{ borderColor: s.glow }} />
            <span aria-hidden className="absolute -bottom-px -right-px h-2 w-2 border-b-2 border-r-2" style={{ borderColor: s.glow }} />
            <div className="font-bold" style={{ color: s.chip }}>⚡ {shown ? f.move : "special move loading"}</div>
            <div className="mt-0.5 opacity-75">weak spot: {shown ? f.weakness : "hidden until the bell"}</div>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}
