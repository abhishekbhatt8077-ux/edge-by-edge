"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { ReactNode } from "react";

// 3D tilt that follows the finger or mouse, with a moving glare, plus a slow idle sway.
export function Tilt({ children, max = 14 }: { children: ReactNode; max?: number }) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const sx = useSpring(x, { stiffness: 200, damping: 18 });
  const sy = useSpring(y, { stiffness: 200, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-max, max]);
  const rotateX = useTransform(sy, [0, 1], [max, -max]);
  const glareX = useTransform(sx, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(sy, [0, 1], ["0%", "100%"]);

  const move = (cx: number, cy: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    x.set((cx - r.left) / r.width);
    y.set((cy - r.top) / r.height);
  };
  const reset = () => {
    x.set(0.5);
    y.set(0.5);
  };

  return (
    <motion.div style={{ perspective: 800 }} animate={{ y: [0, -4, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
      <motion.div
        onPointerMove={(e) => move(e.clientX, e.clientY, e.currentTarget)}
        onPointerLeave={reset}
        onPointerUp={reset}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="relative touch-pan-y"
      >
        {children}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 mix-blend-overlay"
          style={{ background: useTransform([glareX, glareY], ([gx, gy]) => `radial-gradient(circle at ${gx} ${gy}, rgba(255,255,255,.45), transparent 55%)`) }}
        />
      </motion.div>
    </motion.div>
  );
}
