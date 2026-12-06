import { ImageResponse } from "next/og";
import { decodeBattle, headline as headlineOf, score as scoreOf } from "@/lib/codec";
import { headlineFor, kindFromParams, outcomeOf, personaOf } from "@/lib/personality";
import { CATEGORIES, type Fighter } from "@/lib/types";

export const runtime = "nodejs";

// jammie's fonts, fetched once per server instance (TTF from Google Fonts)
type FontDef = { name: string; data: ArrayBuffer; weight: 500 | 800 | 900; style: "normal" };
let fontCache: Promise<FontDef[]> | null = null;
function loadFonts(): Promise<FontDef[]> {
  if (!fontCache) {
    fontCache = (async () => {
      const css = await (await fetch("https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@500;800&family=Sofia+Sans+Extra+Condensed:wght@900")).text();
      const blocks = [...css.matchAll(/font-family: '([^']+)';[\s\S]*?font-weight: (\d+);[\s\S]*?src: url\(([^)]+)\)/g)];
      return Promise.all(
        blocks.map(async ([, name, weight, url]) => ({ name, weight: Number(weight) as FontDef["weight"], style: "normal" as const, data: await (await fetch(url)).arrayBuffer() })),
      );
    })().catch(() => {
      fontCache = null;
      return [];
    });
  }
  return fontCache;
}
const DISPLAY = "Sofia Sans Extra Condensed";

const INK = "#0D0F12";
const JAM = "#D7192F";
const CREAM = "#FFF4E2";
const MAR = "#F28C1B";

function Badge({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <path d="M100 30 A80 80 0 0 0 100 190 L88 166 L106 142 L88 118 L106 94 L88 70 L106 46 Z" fill={INK} />
      <path d="M100 30 A80 80 0 0 1 100 190 L88 166 L106 142 L88 118 L106 94 L88 70 L106 46 Z" fill={JAM} />
      <path d="M72 27 L80 8 L100 20 L120 8 L128 27 Z" fill={MAR} />
      <circle cx="60" cy="110" r="10" fill="#fff" />
      <circle cx="140" cy="110" r="10" fill="#fff" />
    </svg>
  );
}

function Card({ f, bg, won, w, scale }: { f: Fighter; bg: string; won: boolean; w: number; scale: number }) {
  const s = (n: number) => Math.round(n * scale);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: w, background: bg, borderRadius: s(28), padding: s(30), color: "#fff", position: "relative", border: won ? `${s(6)}px solid ${MAR}` : `${s(6)}px solid ${bg}` }}>
      {won ? (
        <div style={{ display: "flex", position: "absolute", top: s(-22), right: s(24), background: MAR, color: INK, fontSize: s(22), fontWeight: 700, padding: `${s(4)}px ${s(16)}px`, borderRadius: 999 }}>winner</div>
      ) : null}
      <div style={{ display: "flex", fontSize: s(64), fontFamily: DISPLAY, fontWeight: 900, lineHeight: 1 }}>{f.name}</div>
      <div style={{ display: "flex", fontSize: s(22), opacity: 0.8, marginTop: s(6) }}>{f.title}</div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: s(22), gap: s(10) }}>
        {CATEGORIES.map((c) => (
          <div key={c} style={{ display: "flex", alignItems: "center", gap: s(12) }}>
            <div style={{ display: "flex", width: s(128), fontSize: s(18), opacity: 0.85 }}>{c}</div>
            <div style={{ display: "flex", flex: 1, height: s(14), background: "rgba(255,255,255,.18)", borderRadius: 99 }}>
              <div style={{ display: "flex", width: `${f.stats[c] * 10}%`, height: "100%", background: MAR, borderRadius: 99 }} />
            </div>
            <div style={{ display: "flex", width: s(28), fontSize: s(18), fontWeight: 700, justifyContent: "flex-end" }}>{f.stats[c]}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: s(19), fontWeight: 700, marginTop: s(20) }}>special move: {f.move}</div>
      <div style={{ display: "flex", fontSize: s(17), opacity: 0.8, marginTop: s(4) }}>weakness: {f.weakness}</div>
    </div>
  );
}

export async function GET(req: Request, ctx: RouteContext<"/api/og/[code]">) {
  const { code } = await ctx.params;
  const battle = decodeBattle(code);
  const url = new URL(req.url);
  const format = url.searchParams.get("format");
  const story = format === "story";
  const scores = url.searchParams.get("scores") !== "0"; // the player decides whether their numbers go on the card
  const host = (process.env.NEXT_PUBLIC_SITE_URL || "edge-by-edge.vercel.app").replace(/^https?:\/\//, "");
  const W = story ? 1080 : 1200;
  const H = story ? 1350 : 630;

  if (!battle) {
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", background: CREAM, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 24, fontFamily: "Hanken Grotesk" }}>
          <Badge size={220} />
          <div style={{ display: "flex", fontSize: 96, fontFamily: DISPLAY, fontWeight: 900, color: INK }}>edge by edge</div>
          <div style={{ display: "flex", fontSize: 32, color: "#474C55" }}>your brand vs your rival. who&apos;s got the edge?</div>
        </div>
      ),
      { width: W, height: H, fonts: await loadFonts() },
    );
  }

  const headline = headlineOf(battle);

  if (story) {
    // the player's own card (they're fighter a). colour = their brand personality, headline = their outcome.
    const me = battle.a;
    const them = battle.b;
    const { persona, why } = personaOf(me);
    const outcome = outcomeOf(battle);
    const kind = kindFromParams(url.searchParams);
    const hk = headlineFor(battle, kind);
    const stampBg = persona.bg === JAM ? INK : JAM; // never red on red
    const { wa, wb } = scoreOf(battle);
    const fg = persona.fg;
    const soft = fg === CREAM ? "rgba(255,244,226,.14)" : "rgba(13,15,18,.1)";
    return new ImageResponse(
      (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: persona.bg, padding: 64, fontFamily: "Hanken Grotesk", color: fg, position: "relative" }}>
          {/* the jagged edge, the game's signature, cutting down the right side */}
          <svg width="1080" height="1350" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0 }}>
            {kind.type === "rematch" ? (
              // a rematch: a second edge behind the first, round two
              <path d="M100 0 H83 L79 12 L85 25 L79 38 L85 51 L79 64 L85 77 L79 90 L82 100 H100 Z" fill={MAR} opacity="0.85" />
            ) : null}
            <path d="M100 0 H86 L82 12 L88 25 L82 38 L88 51 L82 64 L88 77 L82 90 L85 100 H100 Z" fill={persona.bg === JAM || (outcome === "lost" && persona.bg !== INK) ? INK : JAM} opacity="0.9" />
          </svg>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ display: "flex", background: CREAM, borderRadius: 999, padding: 6 }}>
              <Badge size={58} />
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 44, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 1 }}>the brand fight</div>
              <div style={{ display: "flex", fontSize: 22, fontWeight: 800, opacity: 0.7 }}>by edge by edge</div>
            </div>
          </div>
          {hk.stamp ? (
            <div style={{ display: "flex", marginTop: 40 }}>
              <div style={{ display: "flex", fontSize: 26, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", padding: "8px 18px", border: `4px solid ${kind.type === "rematch" ? MAR : stampBg}`, background: kind.type === "challenge" ? stampBg : "transparent", color: kind.type === "challenge" ? CREAM : kind.type === "rematch" ? MAR : fg, transform: "rotate(-4deg)" }}>
                {hk.stamp}
              </div>
            </div>
          ) : null}
          <div style={{ display: "flex", marginTop: hk.stamp ? 22 : 56, fontSize: hk.head.length > 28 ? 88 : 104, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 0.86, maxWidth: 820 }}>{hk.head}</div>
          <div style={{ display: "flex", marginTop: 54, fontSize: 30, fontWeight: 800, opacity: 0.8 }}>{me.name} is</div>
          <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 4 }}>
            <div style={{ display: "flex", fontSize: persona.name.length > 14 ? 128 : 168, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 0.85, maxWidth: 760 }}>{persona.name}</div>
          </div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 36, fontWeight: 800, maxWidth: 800 }}>{persona.line}</div>
          <div style={{ display: "flex", marginTop: 10, fontSize: 26, opacity: 0.75 }}>why: {why}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 44, background: soft, borderRadius: 26, padding: "22px 28px", maxWidth: 800 }}>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800 }}>{me.name}</div>
            <div style={{ display: "flex", fontSize: 64, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 1 }}>{scores ? `${wa} – ${wb}` : "vs"}</div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800 }}>{them.name}</div>
          </div>
          {scores ? (
            <div style={{ display: "flex", gap: 10, marginTop: 16, maxWidth: 800 }}>
              {battle.rounds.map((r) => (
                <div key={r.category} style={{ display: "flex", flexDirection: "column", flex: 1, alignItems: "center", background: r.winner === "a" ? fg : soft, color: r.winner === "a" ? persona.bg : fg, borderRadius: 18, padding: "12px 4px" }}>
                  <div style={{ display: "flex", fontSize: 34, fontFamily: DISPLAY, fontWeight: 900 }}>{r.category.slice(0, 3)}</div>
                  <div style={{ display: "flex", fontSize: 18, fontWeight: 800 }}>{r.winner === "a" ? "won" : r.winner === "b" ? "lost" : "even"}</div>
                </div>
              ))}
            </div>
          ) : null}
          <div style={{ display: "flex", marginTop: "auto", alignItems: "flex-end", justifyContent: "space-between", maxWidth: 820 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 26, fontWeight: 800 }}>{outcome === "won" ? "think you'd beat me? your move:" : "your brand next. 30 seconds:"}</div>
              <div style={{ display: "flex", fontSize: 40, fontFamily: DISPLAY, fontWeight: 900 }}>{host}</div>
            </div>
            <div style={{ display: "flex", fontSize: 20, opacity: 0.7 }}>made with jammie · a game, not science</div>
          </div>
        </div>
      ),
      { width: W, height: H, fonts: await loadFonts() },
    );
  }

  if (format === "challenge") {
    // link preview for a challenge link: someone threw down the gauntlet
    const me = battle.a;
    const { persona } = personaOf(me);
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", fontFamily: "Hanken Grotesk", background: INK }}>
          <svg width="1200" height="630" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0 }}>
            <path d="M100 0 H58 L52 16 L60 33 L52 50 L60 67 L52 84 L57 100 H100 Z" fill={JAM} />
          </svg>
          <div style={{ display: "flex", flexDirection: "column", width: 640, padding: "48px 56px", color: CREAM }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", background: CREAM, borderRadius: 999, padding: 4 }}>
                <Badge size={44} />
              </div>
              <div style={{ display: "flex", fontSize: 34, fontFamily: DISPLAY, fontWeight: 900 }}>the brand fight</div>
            </div>
            <div style={{ display: "flex", marginTop: 46, fontSize: me.name.length > 12 ? 92 : 124, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 0.84 }}>{me.name}</div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: MAR, marginTop: 10 }}>{persona.name}</div>
            <div style={{ display: "flex", marginTop: "auto", fontSize: 26, opacity: 0.8 }}>30 seconds. no sign-up. a game by jammie.</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, alignItems: "flex-end", justifyContent: "center", padding: "48px 56px", color: INK, textAlign: "right" }}>
            <div style={{ display: "flex", fontSize: 150, fontFamily: DISPLAY, fontWeight: 900, lineHeight: 0.8 }}>you?</div>
            <div style={{ display: "flex", fontSize: 38, fontWeight: 800, marginTop: 16, maxWidth: 420, justifyContent: "flex-end" }}>{me.name} wants a fight. bring your brand.</div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, fonts: await loadFonts() },
    );
  }

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: CREAM, padding: "30px 44px", flexDirection: "column", fontFamily: "Hanken Grotesk" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Badge size={56} />
            <div style={{ display: "flex", fontSize: 40, fontFamily: DISPLAY, fontWeight: 900, color: INK }}>edge by edge</div>
          </div>
          <div style={{ display: "flex", fontSize: 58, fontFamily: DISPLAY, fontWeight: 900, color: INK }}>{headline}</div>
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 18, alignItems: "center", justifyContent: "center" }}>
          <Card f={battle.a} bg={INK} won={battle.winner === "a"} w={500} scale={0.84} />
          <div style={{ display: "flex", fontSize: 70, fontFamily: DISPLAY, fontWeight: 900, color: JAM }}>vs</div>
          <Card f={battle.b} bg={JAM} won={battle.winner === "b"} w={500} scale={0.84} />
        </div>
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 20, color: "#474C55" }}>
          <div style={{ display: "flex" }}>jammie&apos;s hot take · opinion, not science</div>
          <div style={{ display: "flex", color: JAM, fontWeight: 700 }}>tag your rival. fight back →</div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}
