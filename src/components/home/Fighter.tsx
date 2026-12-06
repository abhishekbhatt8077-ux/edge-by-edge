"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Brawler, type Pose } from "@/components/Brawler";
import { enter } from "@/lib/curtain";
import * as sfx from "@/lib/sfx";

// Type a brand and its fighter appears on the spot: the letter on its belly, gear rolled from the
// name, and every keystroke throws a jab. Then you walk it straight into the brand fight.
export function Fighter() {
  const [name, setName] = useState("");
  const [pose, setPose] = useState<Pose>("idle");
  const jab = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSound = useRef(0);
  const clean = name.trim();
  // a smaller fighter on phones so it fits above the field
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 640px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  function onType(v: string) {
    setName(v.slice(0, 24));
    setPose("punch");
    if (Date.now() - lastSound.current > 140) {
      sfx.unlock();
      sfx.punch(false);
      lastSound.current = Date.now();
    }
    if (jab.current) clearTimeout(jab.current);
    jab.current = setTimeout(() => setPose("idle"), 320);
  }

  function go() {
    if (!clean) return;
    setPose("win");
    enter(`/fight?a=${encodeURIComponent(clean)}`);
  }

  return (
    <section id="fighter" className="relative overflow-hidden bg-ink px-5 py-[14vh] text-cream sm:px-[6vw]">
      {/* the name, huge and hollow, behind the fighter */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[6%] select-none overflow-hidden whitespace-nowrap text-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={clean || "?"}
            initial={{ y: "30%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "-30%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            className="font-display inline-block text-[34vw] leading-none text-transparent [-webkit-text-stroke:2px_rgba(255,244,226,.12)] sm:text-[24vw]"
          >
            {clean || "your brand"}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="relative grid items-center gap-10 sm:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="font-display text-[17vw] leading-[.82] sm:text-[8vw]">build your fighter</h2>
          <p className="mt-4 max-w-[38ch] text-[16px] leading-relaxed text-cream/75">
            type your brand. it gets a body, a belly letter and gear rolled from its name. every keystroke is a jab.
          </p>
          <form
            className="mt-8"
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <label htmlFor="fighter-name" className="sr-only">your brand name</label>
            <input
              id="fighter-name"
              value={name}
              onChange={(e) => onType(e.target.value)}
              placeholder="type your brand"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="font-display w-full border-b-[3px] border-cream/25 bg-transparent pb-2 text-[16vw] leading-none text-cream outline-none placeholder:text-cream/25 focus:border-mar sm:text-[6.4vw]"
            />
            <motion.button
              type="submit"
              disabled={!clean}
              whileTap={{ scale: 0.95 }}
              className="mt-6 h-14 rounded-full bg-mar px-7 text-[17px] font-bold text-ink shadow-[0_6px_0_#9A5200] transition-[transform,box-shadow,opacity] active:translate-y-[3px] active:shadow-[0_3px_0_#9A5200] disabled:opacity-30"
            >
              {clean ? `walk ${clean} into the ring` : "name it first"}
            </motion.button>
          </form>
        </div>

        {/* the fighter */}
        {/* on phones it stands above the field, so you watch it react while you type */}
        <div className="relative order-first mx-auto flex w-full max-w-[380px] items-end justify-center pb-2 sm:order-none sm:h-[420px]">
          <div className="absolute bottom-2 left-1/2 h-10 w-[78%] -translate-x-1/2 rounded-[50%] bg-jam/30 blur-[2px]" aria-hidden />
          <motion.div className="relative" animate={{ rotate: pose === "punch" ? -3 : 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
            {/* the red fighter faces left, toward the name you're typing */}
            <Brawler name={clean || "?"} side="b" pose={pose} size={wide ? 260 : 180} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
