"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Battle } from "@/lib/types";
import type { Rewrite } from "@/lib/rewrite";
import * as sfx from "@/lib/sfx";
import { postJson } from "@/lib/http";
import { copyText } from "@/lib/clipboard";

type Status = "idle" | "loading" | "done" | "error";

/** "jammie rewrites it": gen AI rewrites a brand's homepage headline in 3 angles, before → after. */
export function RewriteCard({ battle, code, onWaitlist }: { battle: Battle; code: string; onWaitlist: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const loserSide: "a" | "b" = battle.winner === "a" ? "b" : "a";
  const [side, setSide] = useState<"a" | "b">(loserSide);
  const [status, setStatus] = useState<Status>("idle");
  const [data, setData] = useState<Rewrite | null>(null);
  const [err, setErr] = useState("");
  const f = battle[side];
  const other = side === "a" ? "b" : "a";

  async function run(s: "a" | "b" = side) {
    sfx.unlock();
    sfx.whoosh();
    setSide(s);
    setStatus("loading");
    setErr("");
    setData(null);
    try {
      const r = await postJson<{ rewrite: Rewrite }>("/api/rewrite", { code, side: s });
      if (!r.ok) throw new Error(r.error === "the toaster jammed. try again." ? "the ai writer is busy. try again in a minute." : r.error);
      setData(r.data.rewrite);
      setStatus("done");
      sfx.cheer();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "the ai writer is busy. try again in a minute.");
      setStatus("error");
    }
  }

  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-clip rounded-2xl bg-white p-[2px] shadow-sm">
      {/* moving gradient border */}
      <motion.div
        aria-hidden
        className="absolute left-1/2 top-1/2 aspect-square w-[2000px] bg-[conic-gradient(from_0deg,#D7192F,#F28C1B,#FFF4E2,#0D0F12,#D7192F)]"
        style={{ x: "-50%", y: "-50%" }}
        animate={{ rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
      />
      <div className="relative rounded-[14px] bg-white p-4">
        <div className="flex items-center gap-2">
          <motion.span animate={{ rotate: [0, 15, -10, 0], scale: [1, 1.2, 1] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1 }} className="text-[20px]">
            ✨
          </motion.span>
          <p className="text-[12px] font-bold uppercase tracking-[.14em] text-jam">jammie rewrites it</p>
          <span className="ml-auto rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">gen ai</span>
        </div>
        <p className="font-display mt-1 text-[26px] leading-none">
          {status === "done" ? `${f.name}'s new headline, 3 ways` : `fix ${f.name}'s headline in 10 seconds`}
        </p>

        <AnimatePresence mode="wait">
          {status === "idle" && (
            <motion.div key="idle" exit={{ opacity: 0 }}>
              <p className="mt-2 text-[14px] text-fg2">
                ai reads {f.domain}&apos;s real homepage and rewrites its hero to fix &ldquo;{f.weakness}&rdquo;. only facts already on the page, nothing made up.
              </p>
              <motion.button whileTap={{ scale: 0.96 }} onClick={() => run(side)} className="relative mt-3 h-12 w-full overflow-hidden rounded-full bg-ink text-[16px] font-bold text-white">
                <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-white/25" animate={{ x: ["0%", "450%"] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1, ease: "easeInOut" }} />
                <span className="relative">✨ rewrite {f.name}&apos;s headline</span>
              </motion.button>
              <button onClick={() => run(other)} className="mt-2 w-full text-[12px] font-semibold text-fg3 underline underline-offset-4">
                or rewrite {battle[other].name} instead
              </button>
            </motion.div>
          )}

          {status === "loading" && (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 space-y-2">
              <p className="text-[13px] font-semibold text-fg2">reading {f.domain} and writing 3 angles…</p>
              {[0, 1, 2].map((i) => (
                <motion.div key={i} className="h-16 rounded-xl bg-gradient-to-r from-cream via-white to-cream bg-[length:200%_100%]" animate={{ backgroundPositionX: ["0%", "200%"] }} transition={{ duration: 1.2, repeat: Infinity, ease: "linear", delay: i * 0.15 }} />
              ))}
            </motion.div>
          )}

          {status === "error" && (
            <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-2">
              <p role="alert" className="text-[13px] font-semibold text-jamink">{err}</p>
              <button onClick={() => run(side)} className="press mt-2 h-11 w-full rounded-full bg-ink font-bold text-white">try again</button>
            </motion.div>
          )}

          {status === "done" && data && (
            <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 space-y-2.5">
              {/* before */}
              <div className="rounded-xl bg-ink/5 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[.14em] text-fg3">on {data.domain} now</p>
                <p className="relative mt-1 inline text-[15px] font-semibold text-fg2">
                  {data.current.headline || "(no clear headline)"}
                  <motion.span aria-hidden className="absolute left-0 top-1/2 h-[2px] bg-jam" initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ delay: 0.4, duration: 0.5 }} />
                </p>
                {data.current.subline && <p className="mt-1 line-clamp-2 text-[12px] text-fg3">{data.current.subline}</p>}
              </div>
              <motion.div className="text-center text-[18px]" initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.7 }}>
                ↓
              </motion.div>
              {/* after */}
              {data.options.map((o, i) => (
                <Option key={o.headline} o={o} i={i} />
              ))}
              <p className="text-center text-[11px] text-fg3">ai-written from {data.domain}&apos;s own words · check facts before you publish</p>
              <a href="/go/waitlist?from=rewrite" onClick={onWaitlist} className="press mt-1 flex h-12 items-center justify-center rounded-full bg-jam text-[15px] font-bold text-white">
                jammie writes like this for every page →
              </a>
              <button onClick={() => run(other)} className="w-full text-[12px] font-semibold text-fg3 underline underline-offset-4">
                now rewrite {battle[other].name}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

function Option({ o, i }: { o: Rewrite["options"][number]; i: number }) {
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const typed = useTyped(o.headline, 0.9 + i * 0.9);
  return (
    <motion.div initial={{ opacity: 0, x: 24, rotate: 1.5 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ delay: 0.8 + i * 0.9, type: "spring", stiffness: 260, damping: 22 }} className="rounded-xl border border-ink/10 bg-cream p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.12em] text-jam">{i + 1} · {o.angle}</span>
        <button
          onClick={async () => {
            setCopied((await copyText(`${o.headline}\n${o.subline}`)) ? "ok" : "fail");
            setTimeout(() => setCopied(null), 1600);
          }}
          className="press text-[11px] font-bold text-fg2 underline underline-offset-2"
          aria-live="polite"
        >
          {copied === "ok" ? "copied ✓" : copied === "fail" ? "copy blocked" : "copy"}
        </button>
      </div>
      <p className="font-display mt-1.5 min-h-[28px] text-[24px] leading-[1.05]">
        {typed}
        {typed.length < o.headline.length && <motion.span animate={{ opacity: [1, 0] }} transition={{ duration: 0.5, repeat: Infinity }}>|</motion.span>}
      </p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: typed.length === o.headline.length ? 1 : 0 }} className="mt-1 text-[13.5px] leading-snug">
        {o.subline}
      </motion.p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: typed.length === o.headline.length ? 1 : 0 }} transition={{ delay: 0.2 }} className="mt-1.5 text-[12px] italic text-fg2">
        why: {o.why}
      </motion.p>
    </motion.div>
  );
}

/** reveals text letter by letter after a delay (seconds) */
function useTyped(text: string, delay: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        i += 1;
        setN(i);
        if (i >= text.length && timer) clearInterval(timer);
      }, 28);
    }, delay * 1000);
    return () => {
      clearTimeout(start);
      if (timer) clearInterval(timer);
    };
  }, [text, delay]);
  return text.slice(0, n);
}
