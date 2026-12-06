"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { copyText } from "@/lib/clipboard";
import { track } from "@/lib/referral";
import { spring } from "@/lib/motion";

// The share control: one round button that fans out into whatsapp, linkedin, copy and save-card.
// Every action is the real thing; feedback only says "done" when it actually happened.

type Status = "idle" | "busy" | "ok" | "fail";

export function ShareButton({ text, url, onDownload }: { text: string; url: string; onDownload: () => Promise<boolean> }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [ripple, setRipple] = useState(0);
  const [copy, setCopy] = useState<Status>("idle");
  const [save, setSave] = useState<Status>("idle");
  const wrap = useRef<HTMLDivElement>(null);

  // close on escape or a tap outside
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const click = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", click);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", click);
    };
  }, [open]);

  const flash = (set: (s: Status) => void, s: Status) => {
    set(s);
    setTimeout(() => set("idle"), 1800);
  };

  const actions: { key: string; label: string; icon: ReactNode; bg: string; fg: string; href?: string; onClick?: () => void }[] = [
    { key: "wa", label: "whatsapp", icon: <IconWA />, bg: "#25D366", fg: "#0D0F12", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, onClick: () => track("share_whatsapp") },
    { key: "li", label: "linkedin", icon: <IconLI />, bg: "#0A66C2", fg: "#FFFFFF", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, onClick: () => track("share_linkedin") },
    {
      key: "copy",
      label: copy === "ok" ? "link copied" : copy === "fail" ? "copy blocked" : "copy link",
      icon: <IconCopy done={copy === "ok"} />,
      bg: copy === "ok" ? "#1A6B33" : "#FFF4E2",
      fg: copy === "ok" ? "#FFFFFF" : "#0D0F12",
      onClick: async () => {
        track("share_copy");
        flash(setCopy, (await copyText(`${text} ${url}`)) ? "ok" : "fail");
      },
    },
    {
      key: "save",
      label: save === "busy" ? "making card…" : save === "ok" ? "card saved" : save === "fail" ? "retry" : "save card",
      icon: save === "busy" ? <Spinner /> : <IconDown />,
      bg: "#F28C1B",
      fg: "#0D0F12",
      onClick: async () => {
        setSave("busy");
        flash(setSave, (await onDownload()) ? "ok" : "fail");
      },
    },
  ];

  // positions on an arc above the button (degrees, 0 = right)
  const angles = [200, 243, 297, 340];
  const R = 104;

  return (
    <div ref={wrap} className="relative mx-auto grid h-[190px] w-full max-w-[340px] place-items-end justify-center pb-2">
      <AnimatePresence>
        {open &&
          actions.map((a, i) => {
            const rad = (angles[i] * Math.PI) / 180;
            const x = Math.cos(rad) * R;
            const y = Math.sin(rad) * R * 0.95;
            const common = {
              initial: reduce ? { opacity: 0 } : { x: 0, y: 0, scale: 0.3, opacity: 0 },
              animate: { x, y, scale: 1, opacity: 1 },
              exit: reduce ? { opacity: 0 } : { x: 0, y: 0, scale: 0.3, opacity: 0 },
              transition: { ...spring.snap, delay: open ? i * 0.04 : 0 },
              className: "absolute bottom-[14px] left-1/2 -ml-[26px] flex w-[52px] flex-col items-center",
            };
            const body = (
              <>
                <motion.span whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} className="grid h-[52px] w-[52px] place-items-center rounded-full shadow-[0_6px_0_rgba(0,0,0,.35)]" style={{ background: a.bg, color: a.fg }}>
                  {a.icon}
                </motion.span>
                <span className="mt-1 whitespace-nowrap text-[11px] font-bold text-cream" aria-live="polite">
                  {a.label}
                </span>
              </>
            );
            return a.href ? (
              <motion.a key={a.key} {...common} href={a.href} target="_blank" rel="noopener noreferrer" onClick={a.onClick} aria-label={`share on ${a.label}`}>
                {body}
              </motion.a>
            ) : (
              <motion.button key={a.key} {...common} type="button" onClick={a.onClick} disabled={a.key === "save" && save === "busy"} aria-label={a.label}>
                {body}
              </motion.button>
            );
          })}
      </AnimatePresence>

      {/* the main share button */}
      <div className="relative">
        {!open && !reduce && (
          <motion.span aria-hidden className="absolute inset-0 rounded-full border-2 border-mar" animate={{ scale: [1, 1.5], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1 }} />
        )}
        <AnimatePresence>
          {ripple > 0 && (
            <motion.span key={ripple} aria-hidden className="absolute inset-0 rounded-full bg-mar" initial={{ scale: 1, opacity: 0.5 }} animate={{ scale: 2.6, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} />
          )}
        </AnimatePresence>
        <motion.button
          type="button"
          aria-expanded={open}
          aria-label={open ? "close share options" : "share your result"}
          onClick={() => {
            setOpen((o) => !o);
            setRipple((r) => r + 1);
          }}
          whileHover={{ scale: 1.06, rotate: -12 }}
          whileTap={{ scale: 0.9 }}
          animate={{ rotate: open ? 45 : 0, backgroundColor: open ? "#FFF4E2" : "#F28C1B" }}
          transition={spring.snap}
          className="relative grid h-[68px] w-[68px] place-items-center rounded-full text-ink shadow-[0_8px_0_#9A5200]"
        >
          {open ? <IconClose /> : <IconShare burst={ripple} />}
        </motion.button>
      </div>
    </div>
  );
}

/* ------------------------------ icons ------------------------------ */

function IconShare({ burst }: { burst: number }) {
  // three connected nodes; they pop in sequence on every press
  const nodes = [
    { cx: 18, cy: 6 },
    { cx: 6, cy: 12 },
    { cx: 18, cy: 18 },
  ];
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <motion.path key={`l${burst}`} d="M8.6 10.7 15.4 7.3M8.6 13.3l6.8 3.4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35 }} />
      {nodes.map((n, i) => (
        <motion.circle key={`${i}-${burst}`} cx={n.cx} cy={n.cy} r="3" fill="currentColor" initial={{ scale: burst ? 0.2 : 1 }} animate={{ scale: 1 }} transition={{ ...spring.slam, delay: i * 0.06 }} style={{ transformOrigin: `${n.cx}px ${n.cy}px` }} />
      ))}
    </svg>
  );
}
function IconClose() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden style={{ transform: "rotate(-45deg)" }}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
function IconCopy({ done }: { done: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.path key="check" d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
        ) : (
          <motion.g key="copy" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a1 1 0 0 1 1-1h9" />
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  );
}
function IconDown() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" />
    </svg>
  );
}
function IconWA() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.7 14.9L2 22l5.3-1.3A10 10 0 1 0 12 2Zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.6-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z" />
    </svg>
  );
}
function IconLI() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1v5.46h-4v-4.84c0-1.16-.02-2.64-1.61-2.64-1.61 0-1.86 1.26-1.86 2.56v4.92h-4v-11Z" />
    </svg>
  );
}
function Spinner() {
  return <motion.span className="block h-5 w-5 rounded-full border-[3px] border-ink border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }} aria-hidden />;
}
