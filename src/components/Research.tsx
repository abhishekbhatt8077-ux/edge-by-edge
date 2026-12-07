"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { BrandProfile, BrandResearch, Evidence, SourceStep, StepStatus } from "@/lib/types";
import { spring } from "@/lib/motion";

// How the research behind a fight is shown: live per-source progress while it runs,
// a sources list on the result, the brand file, and the "add what we couldn't find" panel.
// Every label says how a fact was obtained; nothing here claims more than the server reported.

export type SideStep = SourceStep & { side: "a" | "b" | "both" };

/* ----------------------------- live progress ----------------------------- */

const ICON: Record<StepStatus, { glyph: string; cls: string; say: string }> = {
  running: { glyph: "", cls: "", say: "working" },
  ok: { glyph: "✓", cls: "bg-[#1A6B33] text-white", say: "done" },
  empty: { glyph: "○", cls: "bg-ink/10 text-fg2", say: "nothing found" },
  skipped: { glyph: "–", cls: "bg-ink/10 text-fg3", say: "skipped" },
  failed: { glyph: "✕", cls: "bg-jam text-white", say: "failed" },
};

function StepIcon({ status }: { status: StepStatus }) {
  const reduce = useReducedMotion();
  if (status === "running")
    return (
      <motion.span
        aria-hidden
        className="block h-4 w-4 rounded-full border-2 border-jam border-t-transparent"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
      />
    );
  const i = ICON[status];
  return (
    <span aria-hidden className={`grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold ${i.cls}`}>
      {i.glyph}
    </span>
  );
}

function StepRow({ s }: { s: SourceStep }) {
  return (
    <motion.li layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={spring.card} className="flex items-start gap-2.5 py-1">
      <span className="mt-[3px] shrink-0">
        <StepIcon status={s.status} />
      </span>
      <span className="min-w-0 text-[13px] leading-snug">
        <span className="font-semibold">{s.label}</span>
        <span className="sr-only"> {ICON[s.status].say}</span>
        {s.note && <span className="block text-[12px] text-fg3">{s.note}</span>}
      </span>
    </motion.li>
  );
}

/** what the server is actually doing for each brand, as it happens */
export function ProgressBoard({ steps, names }: { steps: SideStep[]; names: { a: string; b: string } }) {
  const col = (side: "a" | "b") => steps.filter((s) => s.side === side);
  const both = steps.filter((s) => s.side === "both");
  return (
    <div className="mt-5 text-left">
      <div className="grid gap-3 sm:grid-cols-2">
        {(["a", "b"] as const).map((side) => (
          <div key={side} className="rounded-2xl bg-white p-3.5 shadow-sm">
            <p className="flex items-center gap-2 text-[12px] font-bold">
              <span className={`h-2.5 w-2.5 rounded-full ${side === "a" ? "bg-ink" : "bg-jam"}`} aria-hidden />
              <span className="truncate">{names[side]}</span>
            </p>
            <ul className="mt-1.5" aria-label={`research for ${names[side]}`}>
              {col(side).length ? (
                col(side).map((s) => <StepRow key={s.id} s={s} />)
              ) : (
                // skeleton until the first real event arrives
                <li className="space-y-2 py-1" aria-hidden>
                  <div className="h-3 w-3/4 animate-pulse rounded-full bg-ink/10" />
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-ink/10" />
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
      {both.length > 0 && (
        <ul className="mt-3 rounded-2xl bg-white px-3.5 py-2 shadow-sm" aria-label="the fight">
          {both.map((s) => (
            <StepRow key={s.id} s={s} />
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------- the user fills the gap ------------------------- */

export function AddInfo({ brand, message, missing, onSubmit, onDismiss }: { brand: string; message: string; missing: string[]; onSubmit: (text: string) => void; onDismiss: () => void }) {
  const [text, setText] = useState("");
  const [fileErr, setFileErr] = useState<string | null>(null);
  const enough = text.trim().split(/\s+/).filter(Boolean).length >= 12;
  const box = useRef<HTMLDivElement>(null);
  // on phones the panel opens below the fold: bring it into view
  useEffect(() => {
    box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <motion.div ref={box} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={spring.card} className="rounded-[20px] bg-white p-4 text-left shadow-[0_8px_0_rgba(13,15,18,.08)] ring-1 ring-ink/10">
      <p className="font-display text-[26px] leading-none">help us read {brand}</p>
      <p className="mt-2 text-[14px] text-fg2" role="alert">
        {message}
      </p>
      <p className="mt-2 text-[13px] font-semibold">what would help:</p>
      <ul className="mt-1 list-disc pl-5 text-[13px] text-fg2">
        {missing.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <label htmlFor="add-info" className="mt-3 block text-[13px] font-bold">
        paste their about text, a public article, or describe the brand in your own words
      </label>
      <textarea
        id="add-info"
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 2000))}
        rows={5}
        maxLength={2000}
        placeholder={`e.g. ${brand} sells … to … . it stands out because … . its tagline is "…"`}
        className="mt-1.5 w-full resize-y rounded-xl border border-line bg-cream/40 p-3 text-[15px] outline-none focus:border-ink"
      />
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-fg3">
        <label className="cursor-pointer font-semibold text-ink underline underline-offset-2">
          or load a .txt file
          <input
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="sr-only"
            onChange={async (e) => {
              setFileErr(null);
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 200_000) return setFileErr("that file is over 200 kb. paste the important part instead.");
              if (!/^text\/|\.(txt|md)$/i.test(f.type || f.name)) return setFileErr("only plain text files work here. for a pdf, copy and paste its text.");
              setText((await f.text()).slice(0, 2000));
            }}
          />
        </label>
        <span className="tabular-nums">{text.length}/2000</span>
      </div>
      {fileErr && <p className="mt-1 text-[12.5px] font-semibold text-jamink">{fileErr}</p>}
      <p className="mt-2 text-[12px] text-fg3">we&apos;ll label this as supplied by you, not verified, everywhere it&apos;s used.</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={!enough}
          onClick={() => onSubmit(text.trim())}
          className="press h-12 flex-1 rounded-full bg-mar font-bold text-ink shadow-[0_5px_0_#9A5200] disabled:opacity-40"
        >
          {enough ? "fight with this info" : "a sentence or two, please"}
        </button>
        <button type="button" onClick={onDismiss} className="press h-12 rounded-full border-2 border-ink/15 px-5 font-bold">
          change brand
        </button>
      </div>
    </motion.div>
  );
}

/* ------------------------------ sources view ------------------------------ */

const KIND: Record<Evidence["kind"], { label: string; cls: string }> = {
  homepage: { label: "homepage · read directly", cls: "bg-[#1A6B33]/12 text-[#1A6B33]" },
  "homepage-google": { label: "homepage · read by google's fetcher", cls: "bg-[#1A6B33]/12 text-[#1A6B33]" },
  profile: { label: "public profile", cls: "bg-[#1D3B8B]/10 text-[#1D3B8B]" },
  "search-summary": { label: "summary of search results", cls: "bg-mar/15 text-[#8A4A00]" },
  snippet: { label: "search snippet · full page not read", cls: "bg-mar/15 text-[#8A4A00]" },
  social: { label: "brand's own social profile · official api", cls: "bg-[#6B2FA3]/10 text-[#5A2690]" },
  user: { label: "from you · not verified", cls: "bg-ink/8 text-fg2" },
};

const CONF: Record<BrandResearch["confidence"], { label: string; why: string; cls: string }> = {
  high: { label: "high confidence", why: "homepage read and a matching public profile", cls: "bg-[#1A6B33] text-white" },
  medium: { label: "medium confidence", why: "one strong source, or homepage unread but public sources agree", cls: "bg-mar text-ink" },
  low: { label: "low confidence", why: "homepage unread; judged on limited public or user-supplied info", cls: "bg-jam text-white" },
};

const safeHref = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);
const when = (iso: string) => {
  try {
    return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
};

function EvidenceItem({ e }: { e: Evidence }) {
  const k = KIND[e.kind];
  const label = e.kind === "profile" ? `${k.label} · ${e.verified ? "official site matches" : "name match only"}` : k.label;
  const href = safeHref(e.url);
  return (
    <li className="border-b border-line py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${k.cls}`}>{label}</span>
        <span className="text-[11px] text-fg3">retrieved {when(e.retrieved)}</span>
      </div>
      <p className="mt-1 text-[14px] font-semibold">
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
            {e.title}
          </a>
        ) : (
          e.title
        )}
        <span className="ml-1.5 text-[12px] font-normal text-fg3">{e.source}</span>
      </p>
      <details className="group mt-1">
        <summary className="cursor-pointer list-none text-[13px] text-fg2">
          <span className="line-clamp-2 group-open:line-clamp-none">{e.text}</span>
          <span className="mt-0.5 block text-[12px] font-semibold text-ink underline underline-offset-2 group-open:hidden">show all</span>
        </summary>
      </details>
      {e.links && e.links.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {e.links.map((l) =>
            safeHref(l.url) ? (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block max-w-[220px] truncate rounded-full border border-line px-2 py-0.5 text-[11.5px] font-semibold">
                  {l.title}
                </a>
              </li>
            ) : null,
          )}
        </ul>
      )}
    </li>
  );
}

/** where every fact in the result came from, per brand */
export function SourcesView({ research }: { research: { a: BrandResearch; b: BrandResearch } }) {
  const [side, setSide] = useState<"a" | "b">("a");
  const r = research[side];
  const c = CONF[r.confidence];
  const unused = r.steps.filter((s) => s.status === "failed" || s.status === "skipped" || s.status === "empty");
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm" aria-labelledby="sources-h">
      <p id="sources-h" className="font-display text-[28px] leading-none">
        where this came from
      </p>
      <p className="mt-1 text-[13px] text-fg3">the facts come from these sources. the scores are jammie&apos;s opinion, using the rubric above.</p>
      <div className="mt-3 grid grid-cols-2 rounded-full bg-cream p-1">
        {(["a", "b"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSide(s)} aria-pressed={side === s} className={`h-10 truncate rounded-full px-3 text-[13px] font-bold transition-colors ${side === s ? (s === "a" ? "bg-ink text-white" : "bg-jam text-white") : "text-fg2"}`}>
            {research[s].name}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={side} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${c.cls}`}>{c.label}</span>
            <span className="text-[12px] text-fg3">{c.why}</span>
          </div>
          <p className="mt-1 text-[12px] text-fg3">researched {when(r.at)}</p>
          <ul className="mt-1">
            {r.evidence.map((e, i) => (
              <EvidenceItem key={`${e.kind}-${i}`} e={e} />
            ))}
          </ul>
          {unused.length > 0 && (
            <p className="mt-2 text-[12px] text-fg3">
              not used: {unused.map((s) => `${s.label} (${s.note || s.status})`).join("; ")}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

/* ------------------------------- brand file ------------------------------- */

const FIELDS: [keyof BrandProfile, string][] = [
  ["overview", "overview"],
  ["category", "category"],
  ["offer", "products and services"],
  ["audience", "audience"],
  ["model", "business model"],
  ["voice", "voice"],
  ["competitors", "competitors"],
  ["differentiation", "what sets it apart"],
  ["recent", "recent"],
];

export function BrandFile({ profile }: { profile: BrandProfile }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <p className="text-[13px] font-bold">brand file</p>
      <p className="text-[12px] text-fg3">built only from the sources below. gaps are left as gaps.</p>
      <dl className="mt-2 grid gap-x-4 sm:grid-cols-[150px_1fr]">
        {FIELDS.map(([k, label]) => {
          const v = profile[k];
          const missing = !v || /^not found/i.test(v);
          return (
            <div key={k} className="contents">
              <dt className="pt-2 text-[12px] font-bold text-fg3 sm:border-t sm:border-line">{label}</dt>
              <dd className={`pb-1 text-[14px] sm:border-t sm:border-line sm:pt-2 ${missing ? "italic text-fg3" : ""}`}>{missing ? "not found in the sources" : v}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
