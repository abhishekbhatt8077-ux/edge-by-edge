"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as sfx from "@/lib/sfx";

type Phase = "idle" | "closing" | "closed" | "opening";

// the same jagged edge as the badge and the game's VS screen
const LEFT = "M0 0 H56 L48 16 L58 33 L48 50 L58 67 L48 84 L54 100 H0 Z";
const RIGHT = "M100 0 H56 L48 16 L58 33 L48 50 L58 67 L48 84 L54 100 H100 Z";

/** Lives in the root layout so it stays on screen while the route changes underneath it. */
export function Curtain() {
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("idle");
  const [label, setLabel] = useState("");
  const target = useRef<string | null>(null);
  const fromPath = useRef("");
  const phaseRef = useRef<Phase>("idle");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // someone asked to go somewhere: close the curtain first
  useEffect(() => {
    const on = (e: Event) => {
      const href = (e as CustomEvent<{ href: string }>).detail?.href;
      if (!href || phaseRef.current !== "idle") return;
      target.current = href;
      fromPath.current = window.location.pathname;
      setLabel(href.startsWith("/fight") ? "the brand fight" : "edge by edge");
      sfx.unlock();
      sfx.whoosh();
      phaseRef.current = "closing";
      setPhase("closing");
    };
    window.addEventListener("ebe:curtain", on);
    return () => window.removeEventListener("ebe:curtain", on);
  }, []);

  // the new page is in place behind the curtain: split it open
  useEffect(() => {
    if (phase === "closed" && pathname !== fromPath.current) {
      const t = setTimeout(() => setPhase("opening"), 180);
      return () => clearTimeout(t);
    }
  }, [phase, pathname]);

  // never leave anyone stuck behind a closed curtain if navigation is slow or fails
  useEffect(() => {
    if (phase !== "closed") return;
    const t = setTimeout(() => setPhase("opening"), 4000);
    return () => clearTimeout(t);
  }, [phase]);

  const closed = phase === "closing" || phase === "closed";
  const spring = { type: "spring" as const, stiffness: 420, damping: 36 };

  return (
    <AnimatePresence>
      {phase !== "idle" && (
        <motion.div key="curtain" className={`fixed inset-0 z-[100] ${phase === "opening" ? "pointer-events-none" : "pointer-events-auto"}`} aria-hidden initial={false} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
          {reduce ? (
            <motion.div
              className="absolute inset-0 bg-ink"
              initial={{ opacity: 0 }}
              animate={{ opacity: closed ? 1 : 0 }}
              transition={{ duration: 0.2 }}
              onAnimationComplete={() => onDone()}
            />
          ) : (
            <>
              <motion.svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" initial={{ x: "-101%" }} animate={{ x: closed ? "0%" : "-101%" }} transition={spring} onAnimationComplete={() => onDone()}>
                <path d={LEFT} fill="#0D0F12" />
              </motion.svg>
              <motion.svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" initial={{ x: "101%" }} animate={{ x: closed ? "0%" : "101%" }} transition={spring}>
                <path d={RIGHT} fill="#D7192F" />
              </motion.svg>
              {/* the impact: a flash and the name of where you're going */}
              <motion.div className="absolute inset-0 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: phase === "closed" ? 1 : 0 }} transition={{ duration: 0.12 }}>
                <motion.p
                  className="font-display text-center text-[16vw] leading-[.8] text-cream sm:text-[11vw]"
                  initial={{ scale: 1.6, rotate: -6 }}
                  animate={{ scale: phase === "closed" ? 1 : 1.6, rotate: -4 }}
                  transition={{ type: "spring", stiffness: 500, damping: 18 }}
                >
                  {label}
                </motion.p>
              </motion.div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );

  function onDone() {
    if (phaseRef.current === "closing") {
      sfx.punch(true);
      phaseRef.current = "closed";
      setPhase("closed");
      if (target.current) router.push(target.current);
    } else if (phaseRef.current === "opening") {
      sfx.bell();
      phaseRef.current = "idle";
      setPhase("idle");
    }
  }
}
