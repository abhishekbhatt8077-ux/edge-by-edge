"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

// One scroll-linked moment: the manifesto lights up word by word as you read down.
const TEXT = "every brand thinks it has an edge. most can't say it in one line. so we stopped asking politely and put them in a ring.";

export function Manifesto() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.55"] });
  const words = TEXT.split(" ");
  return (
    <section ref={ref} className="bg-cream px-5 py-[18vh] sm:px-[6vw]">
      <p className="font-display max-w-[14ch] text-[15vw] leading-[.86] text-ink sm:max-w-[16ch] sm:text-[8.4vw]">
        {words.map((w, i) => (
          <Word key={i} p={scrollYProgress} from={i / words.length} to={(i + 1.6) / words.length}>
            {w}
          </Word>
        ))}
      </p>
    </section>
  );
}

function Word({ p, from, to, children }: { p: MotionValue<number>; from: number; to: number; children: string }) {
  const opacity = useTransform(p, [from, Math.min(1, to)], [0.12, 1]);
  return (
    <motion.span style={{ opacity }} className="mr-[0.18em] inline-block">
      {children}
    </motion.span>
  );
}
