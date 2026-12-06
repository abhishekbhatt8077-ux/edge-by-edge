"use client";

import { motion, type TargetAndTransition, type Transition } from "motion/react";

export type Pose = "idle" | "punch" | "hurt" | "win" | "ko" | "block";

// A small original cartoon boxer. Each brand gets its own colours, the brand's
// first letter on its belly, and a piece of gear picked from its name.

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const GEAR = ["headband", "cap", "mohawk", "shades"] as const;

export function Brawler({ name, side, pose, size = 150 }: { name: string; side: "a" | "b"; pose: Pose; size?: number }) {
  const gear = GEAR[hash(name) % GEAR.length];
  const body = side === "a" ? "#0D0F12" : "#D7192F";
  const glove = side === "a" ? "#F28C1B" : "#FFF4E2";
  const gloveLine = side === "a" ? "#9A5200" : "#0D0F12";
  const accent = side === "a" ? "#D7192F" : "#0D0F12";
  const letter = (name.trim()[0] || "?").toUpperCase();
  const flip = side === "b";
  const dead = pose === "ko" || pose === "hurt";

  const whole: Record<Pose, TargetAndTransition> = {
    idle: { y: [0, -5, 0], x: 0, rotate: 0, scaleY: [1, 0.97, 1] },
    punch: { x: [0, 26, 0], y: 0, rotate: [0, 6, 0], scaleY: 1 },
    hurt: { x: [0, -18, -6], rotate: [0, -14, -6], y: 0, scaleY: [1, 0.88, 1] },
    win: { y: [0, -26, 0], x: 0, rotate: [0, -4, 4, 0], scaleY: 1 },
    // falls forward, toward the middle of the ring, so the knockout stays in frame
    ko: { rotate: 76, y: -38, x: -14, scaleY: 1 }, // lifted so the fallen body lies on the floor, not under it
    block: { x: [0, -6, 0], rotate: 0, y: 0, scaleY: 1 },
  };
  const wholeT: Record<Pose, Transition> = {
    idle: { duration: 0.9, repeat: Infinity, ease: "easeInOut" },
    punch: { duration: 0.35, ease: "easeOut" },
    hurt: { duration: 0.35 },
    win: { duration: 0.6, repeat: Infinity, ease: "easeOut" },
    ko: { type: "spring", stiffness: 120, damping: 12 },
    block: { duration: 0.3 },
  };
  const front: Record<Pose, TargetAndTransition> = {
    idle: { x: [0, 3, 0], y: [0, -3, 0] },
    punch: { x: [0, 56, 0], y: [0, -6, 0] },
    hurt: { x: -6, y: 8 },
    win: { x: -4, y: -46 },
    ko: { x: 0, y: 10 },
    block: { x: 8, y: -22 },
  };
  const back: Record<Pose, TargetAndTransition> = {
    idle: { x: [0, -2, 0], y: [0, 2, 0] },
    punch: { x: -6, y: 4 },
    hurt: { x: -4, y: 10 },
    win: { x: 10, y: -50 },
    ko: { x: 0, y: 12 },
    block: { x: 28, y: -18 },
  };
  const gloveT: Transition = pose === "idle" ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" } : pose === "punch" ? { duration: 0.32, ease: "easeOut" } : { type: "spring", stiffness: 300, damping: 15 };

  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 140 154" aria-hidden className="overflow-visible">
      {/* floor shadow */}
      <motion.ellipse cx="70" cy="146" rx="38" ry="7" fill="rgba(13,15,18,.18)" animate={{ rx: pose === "win" ? 26 : 38 }} />
      <g transform={flip ? "translate(140 0) scale(-1 1)" : undefined}>
        <motion.g style={{ originX: "70px", originY: "140px" }} animate={whole[pose]} transition={wholeT[pose]}>
          {/* back glove */}
          <motion.g animate={back[pose]} transition={gloveT}>
            <circle cx="40" cy="92" r="14" fill={glove} stroke={gloveLine} strokeWidth="3" />
          </motion.g>
          {/* legs */}
          <rect x="50" y="118" width="12" height="22" rx="5" fill={body} />
          <rect x="76" y="118" width="12" height="22" rx="5" fill={body} />
          <rect x="46" y="134" width="20" height="8" rx="4" fill={accent} />
          <rect x="72" y="134" width="20" height="8" rx="4" fill={accent} />
          {/* mohawk sits behind the head */}
          {gear === "mohawk" && <path d="M58 30 L64 8 L70 26 L76 6 L82 28 L88 12 L90 34 Z" fill="#F28C1B" stroke={gloveLine} strokeWidth="2" />}
          {/* body */}
          <circle cx="70" cy="78" r="44" fill={body} />
          <ellipse cx="60" cy="62" rx="16" ry="10" fill="rgba(255,255,255,.14)" />
          {/* belly letter */}
          <circle cx="72" cy="100" r="13" fill="rgba(255,255,255,.14)" />
          <text x="72" y="105.5" textAnchor="middle" fontSize="16" fontWeight="900" fill="#fff" fontFamily="Arial, sans-serif" transform={flip ? "translate(144 0) scale(-1 1)" : undefined}>
            {letter}
          </text>
          {/* gear on head */}
          {gear === "headband" && (
            <g>
              <rect x="30" y="44" width="80" height="10" rx="5" fill={accent} />
              <motion.path d="M32 48 Q 16 44 8 52 M32 50 Q 18 56 10 62" stroke={accent} strokeWidth="6" strokeLinecap="round" fill="none" animate={{ rotate: [0, 8, 0] }} style={{ originX: "32px", originY: "49px" }} transition={{ duration: 0.6, repeat: Infinity }} />
            </g>
          )}
          {gear === "cap" && (
            <g>
              <path d="M34 50 Q 70 14 106 50 Z" fill={accent} />
              <rect x="88" y="44" width="34" height="8" rx="4" fill={accent} />
            </g>
          )}
          {/* eyes */}
          {dead ? (
            <g stroke="#fff" strokeWidth="4" strokeLinecap="round">
              <path d="M70 62 l10 10 M80 62 l-10 10" />
              <path d="M90 62 l10 10 M100 62 l-10 10" />
            </g>
          ) : (
            <g>
              <ellipse cx="76" cy="68" rx="8" ry="9" fill="#fff" />
              <ellipse cx="96" cy="68" rx="8" ry="9" fill="#fff" />
              <motion.g animate={{ x: pose === "win" ? 0 : 3 }}>
                <circle cx="78" cy="69" r="4" fill="#0D0F12" />
                <circle cx="98" cy="69" r="4" fill="#0D0F12" />
              </motion.g>
              {/* brows: angry when fighting, raised when winning */}
              <path d={pose === "win" ? "M68 54 Q 76 50 84 54 M88 54 Q 96 50 104 54" : "M68 54 L84 59 M104 54 L88 59"} stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
            </g>
          )}
          {gear === "shades" && !dead && <path d="M64 62 H108 V70 Q 106 78 98 78 Q 90 78 88 70 H84 Q 82 78 74 78 Q 66 78 64 70 Z" fill="#0D0F12" stroke="#fff" strokeWidth="2" />}
          {/* mouth */}
          <path
            d={pose === "win" ? "M78 84 Q 88 96 100 84 Z" : dead ? "M80 90 Q 88 84 96 90" : pose === "punch" ? "M80 86 H98" : "M80 88 Q 88 92 96 88"}
            stroke="#fff"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill={pose === "win" ? "#fff" : "none"}
          />
          {/* front glove */}
          <motion.g animate={front[pose]} transition={gloveT}>
            <circle cx="108" cy="88" r="17" fill={glove} stroke={gloveLine} strokeWidth="3" />
            <path d="M100 82 Q 108 78 116 82" stroke={gloveLine} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </motion.g>
        </motion.g>
      </g>
    </svg>
  );
}
