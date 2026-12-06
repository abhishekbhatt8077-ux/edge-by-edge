"use client";

import { motion, useMotionValue, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/Badge";
import { enter } from "@/lib/curtain";
import { withRef } from "@/lib/referral";

/** who's behind the ring, said plainly */
export function Corner() {
  return (
    <section className="relative overflow-hidden bg-jam px-5 py-[14vh] text-ink sm:px-[6vw]">
      <div className="grid items-center gap-10 sm:grid-cols-[0.9fr_1.1fr]">
        <motion.div
          className="relative mx-auto w-[62vw] max-w-[380px] sm:w-full"
          whileHover={{ rotate: -6, scale: 1.04 }}
          whileTap={{ rotate: 8, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 300, damping: 14 }}
        >
          {/* jammie's red mark on a cream sticker, so it reads on the strawberry wall */}
          <div className="grid aspect-square w-full -rotate-6 place-items-center rounded-full bg-cream p-[14%] shadow-[0_14px_0_rgba(13,15,18,.28)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://design.jammie.ai/assets/logo/mark-lid.svg" alt="jammie" className="h-auto w-full" />
          </div>
        </motion.div>
        <div>
          <h2 className="font-display text-[19vw] leading-[.8] sm:text-[9vw]">in your corner: jammie</h2>
          <p className="mt-6 max-w-[42ch] text-[18px] leading-relaxed">
            jammie is an ai marketing teammate. edge by edge is its sparring ring: free, no sign-up, a little rude. it shows you exactly where your marketing loses the round.
          </p>
          <p className="mt-3 max-w-[42ch] text-[18px] leading-relaxed">jammie is the one you call for the rematch.</p>
          <a
            href="/go/waitlist?from=home"
            onClick={withRef}
            className="mt-8 inline-flex h-14 items-center rounded-full bg-ink px-7 text-[17px] font-bold text-cream shadow-[0_6px_0_rgba(13,15,18,.35)] transition-transform active:translate-y-[3px]"
          >
            join jammie&apos;s waitlist
          </a>
        </div>
      </div>
    </section>
  );
}

/** the last thing on the page: one magnetic button that slams you into the fight */
export function Finale() {
  const zone = useRef<HTMLElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 180, damping: 14 });
  const y = useSpring(my, { stiffness: 180, damping: 14 });
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(pointer: fine)");
    const on = () => setFine(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  return (
    <section
      ref={zone}
      onPointerMove={(e) => {
        if (!fine) return;
        const r = zone.current!.getBoundingClientRect();
        // the button leans toward you, up to a hand's width
        mx.set(((e.clientX - r.left) / r.width - 0.5) * 90);
        my.set(((e.clientY - r.top) / r.height - 0.5) * 60);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className="relative grid min-h-[86svh] place-items-center overflow-hidden bg-ink px-5 py-[12vh] text-cream"
    >
      <div className="flex flex-col items-center text-center">
        <p className="max-w-[30ch] text-[17px] font-semibold text-cream/70">two brands in. five rounds. one of them leaves with the belt.</p>
        <motion.button
          type="button"
          style={{ x, y }}
          whileHover={{ scale: 1.04, rotate: -2 }}
          whileTap={{ scale: 0.94, rotate: 0 }}
          onClick={() => enter("/fight")}
          className="font-display relative mt-10 bg-jam px-[7vw] py-[3vh] text-[13vw] leading-[.82] text-cream shadow-[0_14px_0_#7A0F1B] outline-offset-8 [clip-path:polygon(3%_0,97%_0,100%_18%,96%_36%,100%_54%,96%_72%,100%_90%,97%_100%,3%_100%,0_90%,4%_72%,0_54%,4%_36%,0_18%)] sm:text-[8.4vw]"
        >
          ENTER THE BRAND FIGHT
        </motion.button>
        <p className="mt-8 text-[14px] text-cream/55">no sign-up. about 20 seconds. free.</p>
      </div>

      <footer className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-5 text-[13px] text-cream/50 sm:p-7">
        <span>made by team 12 for the next bet × jammie: mishree, huzef, gurupreeti, abhishek and susheel.</span>
        <span className="flex gap-4">
          <a href="/stats" className="underline underline-offset-4 hover:text-cream">live counter</a>
          <a href="/go/waitlist?from=footer" onClick={withRef} className="underline underline-offset-4 hover:text-cream">jammie&apos;s waitlist</a>
        </span>
      </footer>
    </section>
  );
}

/** a quiet bar that appears once the hero is gone, so the fight is always one tap away */
export function StickyNav() {
  const { scrollY } = useScroll();
  const [show, setShow] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setShow(v > window.innerHeight * 0.85));
  return (
    <motion.header
      initial={false}
      animate={{ y: show ? 0 : -80, opacity: show ? 1 : 0 }}
      transition={{ type: "spring", stiffness: 400, damping: 34 }}
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-between bg-cream/90 px-4 py-2.5 backdrop-blur-sm sm:px-7"
      aria-hidden={!show}
      inert={!show}
    >
      <a href="#" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex items-center gap-2 text-ink">
        <Badge size={26} />
        <span className="font-display text-[22px] leading-none">edge by edge</span>
      </a>
      <button type="button" onClick={() => enter("/fight")} className="h-10 rounded-full bg-ink px-4 text-[14px] font-bold text-cream">
        the brand fight
      </button>
    </motion.header>
  );
}
