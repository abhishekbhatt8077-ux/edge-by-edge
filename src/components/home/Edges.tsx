"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { CATEGORIES, EDGES, type Category } from "@/lib/types";
import * as sfx from "@/lib/sfx";

// The five things every fight is scored on, as punch bags. Hit a word (hover or tap):
// its letters take the hit and the rubric the judge actually uses opens up.

// deterministic scatter so the same hit always looks the same
const kick = (i: number, n: number, k: number) => {
  const r = Math.sin((i + 1) * 12.9898 + n * 78.233 + k * 3.1) * 43758.5453;
  return (r - Math.floor(r)) * 2 - 1;
};

export function Edges() {
  const [active, setActive] = useState<Category>("branding");
  const [hits, setHits] = useState<Record<string, number>>({});

  function hit(c: Category, sound: boolean) {
    setActive(c);
    setHits((h) => ({ ...h, [c]: (h[c] || 0) + 1 }));
    if (sound) {
      sfx.unlock();
      sfx.punch(true);
    }
  }

  return (
    <section className="bg-cream px-5 py-[14vh] text-ink sm:px-[6vw]">
      <h2 className="max-w-[30ch] text-[17px] font-semibold leading-snug text-fg2">
        every fight is scored on five edges. hit one to see how the judge reads it.
      </h2>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
        <ul className="select-none">
          {CATEGORIES.map((c) => {
            const on = active === c;
            const n = hits[c] || 0;
            return (
              <li key={c} className="border-t-2 border-ink/90 last:border-b-2">
                <button
                  type="button"
                  aria-expanded={on}
                  onPointerEnter={(e) => e.pointerType === "mouse" && !on && hit(c, false)}
                  onClick={() => hit(c, true)}
                  className="font-display flex w-full items-baseline justify-between gap-4 py-1 text-left text-[18vw] leading-[.9] outline-offset-2 sm:text-[11vw] lg:text-[8.6vw]"
                >
                  <span className={`inline-flex ${on ? "text-jam" : ""}`}>
                    {c.split("").map((ch, i) => (
                      <motion.span
                        key={`${i}-${n}`}
                        className="inline-block"
                        initial={n ? { x: kick(i, n, 1) * 34, y: kick(i, n, 2) * -46, rotate: kick(i, n, 3) * 28 } : false}
                        animate={{ x: 0, y: 0, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 420, damping: 12, mass: 0.7, delay: i * 0.012 }}
                      >
                        {ch}
                      </motion.span>
                    ))}
                  </span>
                  <motion.span aria-hidden animate={{ rotate: on ? 45 : 0 }} className="text-[0.32em] text-fg3">
                    +
                  </motion.span>
                </button>
                {/* on phones the rubric opens right under the word you hit */}
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden lg:hidden">
                      <Rubric c={c} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
        {/* on wide screens it sits beside the list and follows your hits */}
        <div className="hidden lg:block">
          <div className="sticky top-24">
            <AnimatePresence mode="wait">
              <motion.div key={active} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.22 }}>
                <p className="font-display text-[64px] leading-none text-jam">{active}</p>
                <Rubric c={active} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

function Rubric({ c }: { c: Category }) {
  const e = EDGES[c];
  return (
    <div className="pb-5 pt-2 text-[16px] leading-relaxed lg:pt-4 lg:text-[18px]">
      <p className="max-w-[44ch]">{e.asks}</p>
      <dl className="mt-4 grid max-w-[44ch] gap-2 text-[15px]">
        <div className="flex gap-3">
          <dt className="font-display w-14 shrink-0 text-[24px] leading-none text-[#1A6B33]">8–10</dt>
          <dd className="text-fg2">{e.high}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="font-display w-14 shrink-0 text-[24px] leading-none text-jamink">1–3</dt>
          <dd className="text-fg2">{e.low}</dd>
        </div>
      </dl>
    </div>
  );
}
