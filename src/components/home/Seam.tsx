"use client";

import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { enter } from "@/lib/curtain";

// The homepage hero. The screen is split along the badge's jagged edge: your brand (ink) on the
// left, your rival (strawberry) on the right. Your pointer pushes the edge. The giant type is drawn
// twice, once per side, so it flips colour exactly where the edge cuts through it.
// Drag the badge all the way right (or swipe on a phone) and let go: you push the rival out and enter the fight.

const TEETH = 10;

function polygon(x: number, amp: string) {
  // the rival's side: from the edge to the right of the screen, zigzagging down the edge
  const pts = [`${x}% 0%`, "100% 0%", "100% 100%"];
  for (let i = TEETH; i >= 0; i--) {
    const y = (i / TEETH) * 100;
    const off = i % 2 === 0 ? `- ${amp}` : `+ ${amp}`;
    pts.push(`calc(${x}% ${off}) ${y}%`);
  }
  return `polygon(${pts.join(", ")})`;
}

const LINES = {
  mid: "find your edge before your rival does.",
  brand: "your brand owns the frame. now prove it in the ring.",
  rival: "your rival is eating your space. push back.",
  enter: "let go to knock them out and enter the brand fight.",
};

export function Seam() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const target = useMotionValue(0.06); // first paint: the rival owns the frame
  const seam = useSpring(target, { stiffness: 140, damping: 22, mass: 0.6 });
  const clip = useTransform(seam, (v) => polygon(v * 100, "1.6vw"));
  const left = useTransform(seam, (v) => `${v * 100}%`);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const [mood, setMood] = useState<keyof typeof LINES>("mid");
  const dragging = useRef(false);
  const lastMove = useRef(0);

  useMotionValueEvent(seam, "change", (v) => {
    const m = dragging.current && v > 0.86 ? "enter" : v > 0.7 ? "brand" : v < 0.3 ? "rival" : "mid";
    setMood((cur) => (cur === m ? cur : m));
  });

  // the one entrance: the rival owns the whole frame for a beat, then gets shoved back to the middle
  useEffect(() => {
    if (reduce) {
      seam.jump(0.5);
      target.jump(0.5);
      return;
    }
    const t = setTimeout(() => target.set(0.5), 380);
    return () => clearTimeout(t);
  }, [reduce, seam, target]);

  // when nobody touches it, the edge breathes a little so it reads as alive
  useEffect(() => {
    if (reduce) return;
    let k = 0;
    const t = setInterval(() => {
      if (dragging.current || Date.now() - lastMove.current < 2600) return;
      k++;
      target.set(k % 2 ? 0.46 : 0.54);
    }, 1700);
    return () => clearInterval(t);
  }, [reduce, target]);

  const fromEvent = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, r };
  };

  const onMove = (e: React.PointerEvent) => {
    lastMove.current = Date.now();
    const { fx, r } = fromEvent(e);
    px.set(e.clientX - r.left);
    py.set(e.clientY - r.top);
    // hovering steers the edge; only a deliberate drag can push it far enough to enter
    if (dragging.current) target.set(Math.min(0.97, Math.max(0.03, fx)));
    else if (e.pointerType === "mouse") target.set(Math.min(0.86, Math.max(0.14, fx)));
  };

  const downX = useRef(0);
  const onDown = (e: React.PointerEvent) => {
    // grab the edge from anywhere in the hero (links keep working as links)
    if ((e.target as HTMLElement).closest("a, nav")) return;
    dragging.current = true;
    downX.current = e.clientX;
    ref.current?.setPointerCapture?.(e.pointerId);
  };

  const onUp = (e: React.PointerEvent) => {
    const wasDragging = dragging.current;
    // a very fast swipe can end before any move event arrives: take the final position from the release itself
    if (wasDragging) target.set(Math.min(0.97, Math.max(0.03, fromEvent(e).fx)));
    dragging.current = false;
    // judge by where the finger is, not where the springy edge has got to (a quick flick counts),
    // and only after a real push to the right, so a stray click never throws you into the fight
    if (wasDragging && target.get() > 0.86 && e.clientX - downX.current > 80) {
      target.set(1.05);
      enter("/fight");
    }
  };

  return (
    <section
      ref={ref}
      onPointerMove={onMove}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={() => (dragging.current = false)}
      className="relative h-[100svh] min-h-[560px] cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
      aria-label="edge by edge"
    >
      {/* your brand: the whole frame in ink */}
      <Layer tone="ink" mood={mood} />
      {/* your rival: the same frame in strawberry, cut along the jagged edge */}
      <motion.div className="absolute inset-0" style={{ clipPath: clip }} aria-hidden inert>
        <Layer tone="jam" mood={mood} />
      </motion.div>

      {/* the handle rides the edge */}
      <motion.div className="absolute top-[71%] z-10 -translate-x-1/2 -translate-y-1/2 sm:top-[74%]" style={{ left }}>
        <button
          data-handle
          type="button"
          aria-label="drag the edge to the right and let go to enter the brand fight"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") target.set(Math.min(0.97, seam.get() + 0.08));
            if (e.key === "ArrowLeft") target.set(Math.max(0.03, seam.get() - 0.08));
            if (e.key === "Enter" || e.key === " ") enter("/fight");
          }}
          className="group grid cursor-grab touch-none place-items-center rounded-full outline-offset-4 active:cursor-grabbing"
        >
          <motion.span className="block" whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }}>
            <EdgeFace px={px} py={py} anchor={left} />
          </motion.span>
          <span className="mt-2 flex items-center gap-2 whitespace-nowrap rounded-full bg-cream px-3 py-1 text-[12px] font-bold text-ink shadow-[0_3px_0_#0D0F12]">
            <span aria-hidden>‹</span> drag the edge <span aria-hidden>›</span>
          </span>
        </button>
      </motion.div>
    </section>
  );
}

function Layer({ tone, mood }: { tone: "ink" | "jam"; mood: keyof typeof LINES }) {
  const ink = tone === "ink";
  const fg = ink ? "text-cream" : "text-ink";
  return (
    <div className={`absolute inset-0 ${ink ? "bg-ink" : "bg-jam"} ${fg}`}>
      {/* corners: the navigation lives in the artwork, so it flips with the edge too */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4 sm:p-7">
        <span className="font-display text-[22px] leading-none sm:text-[26px]">edge by edge</span>
        <nav className="flex gap-4 text-[13px] font-semibold sm:gap-6 sm:text-[14px]">
          <a href="#fighter" className="underline-offset-4 hover:underline">build a fighter</a>
          <a
            href="/fight"
            onClick={(e) => {
              e.preventDefault();
              enter("/fight");
            }}
            className="underline-offset-4 hover:underline"
          >
            the brand fight
          </a>
        </nav>
      </div>

      {/* the name, cut in two by the edge. stacked on phones, one line on wide screens */}
      <div className="absolute inset-x-0 top-[13%] px-3 sm:top-1/2 sm:-translate-y-[62%] sm:px-6">
        <h1 className="font-display select-none leading-[.78] tracking-[-0.01em]">
          <span className="block text-[44vw] sm:hidden">edge</span>
          <span className="block pl-[8vw] text-[22vw] sm:hidden">by</span>
          <span className="block text-right text-[44vw] sm:hidden">edge</span>
          <span className="hidden whitespace-nowrap text-center text-[19.6vw] sm:block">edge by edge</span>
        </h1>
      </div>

      {/* who's who, and a line that reacts to who's winning the frame */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-4 sm:p-7">
        <span className="text-[13px] font-bold sm:text-[15px]">your brand</span>
        <p className="hidden max-w-[34ch] text-center text-[15px] font-semibold sm:block" aria-live="polite">
          {LINES[mood]}
        </p>
        <span className="text-[13px] font-bold sm:text-[15px]">your rival</span>
      </div>
      <p className="absolute inset-x-0 bottom-12 px-6 text-center text-[14px] font-semibold sm:hidden">{LINES[mood]}</p>
    </div>
  );
}

/** the jammie badge as the edge's handle: split down the same zigzag, with eyes that follow you */
function EdgeFace({ px, py, anchor }: { px: MotionValue<number>; py: MotionValue<number>; anchor: MotionValue<string> }) {
  const self = useRef<SVGSVGElement>(null);
  const ex = useMotionValue(0);
  const ey = useMotionValue(0);
  const sx = useSpring(ex, { stiffness: 300, damping: 20 });
  const sy = useSpring(ey, { stiffness: 300, damping: 20 });
  const look = () => {
    const r = self.current?.getBoundingClientRect();
    const host = self.current?.closest("section")?.getBoundingClientRect();
    if (!r || !host) return;
    const dx = px.get() + host.left - (r.left + r.width / 2);
    const dy = py.get() + host.top - (r.top + r.height / 2);
    const d = Math.max(1, Math.hypot(dx, dy));
    ex.set((dx / d) * Math.min(7, d / 18));
    ey.set((dy / d) * Math.min(7, d / 18));
  };
  useMotionValueEvent(px, "change", look);
  useMotionValueEvent(py, "change", look);
  useMotionValueEvent(anchor, "change", look);
  return (
    <svg ref={self} viewBox="0 0 200 200" className="h-[84px] w-[84px] drop-shadow-[0_8px_0_rgba(13,15,18,.35)] sm:h-[104px] sm:w-[104px]" aria-hidden>
      <circle cx="100" cy="110" r="84" fill="#FFF4E2" />
      <circle cx="100" cy="110" r="78" fill="#D7192F" />
      <path d="M100 32 A78 78 0 0 0 100 188 L88 166 L106 142 L88 118 L106 94 L88 70 L106 46 Z" fill="#0D0F12" />
      <path d="M70 30 L80 10 L100 22 L120 10 L130 30 Z" fill="#F28C1B" stroke="#0D0F12" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="74" cy="104" r="15" fill="#fff" />
      <circle cx="126" cy="104" r="15" fill="#fff" />
      <motion.g style={{ x: sx, y: sy }}>
        <circle cx="74" cy="104" r="7" fill="#0D0F12" />
        <circle cx="126" cy="104" r="7" fill="#0D0F12" />
      </motion.g>
    </svg>
  );
}

