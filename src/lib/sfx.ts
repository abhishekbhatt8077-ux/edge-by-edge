// Fight sounds, synthesized with WebAudio so there are no audio files to load.
// Browsers only allow sound after a user gesture; the "let's jam" tap unlocks it.

let ctx: AudioContext | null = null;
let muted = false;

export function initMute() {
  try {
    muted = localStorage.getItem("ebe_mute") === "1";
  } catch {}
  return muted;
}
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("ebe_mute", m ? "1" : "0");
  } catch {}
}
export const isMuted = () => muted;

function ac(): AudioContext | null {
  if (typeof window === "undefined" || muted) return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}
export const unlock = () => void ac();

function noise(c: AudioContext, dur: number) {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  return s;
}

function env(c: AudioContext, peak: number, attack: number, decay: number) {
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(c.destination);
  return g;
}

/** boxing ring bell: two metallic partials with a long ring */
export function bell() {
  const c = ac();
  if (!c) return;
  [880, 1320, 2010].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    o.connect(env(c, 0.18 / (i + 1), 0.005, 1.1));
    o.start();
    o.stop(c.currentTime + 1.2);
  });
}

/** punch: low thump + a short slap of noise */
export function punch(heavy = false) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(heavy ? 150 : 190, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(40, c.currentTime + 0.18);
  o.connect(env(c, heavy ? 0.9 : 0.6, 0.004, 0.2));
  o.start();
  o.stop(c.currentTime + 0.25);
  const n = noise(c, 0.12);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = heavy ? 900 : 1400;
  n.connect(f);
  f.connect(env(c, heavy ? 0.5 : 0.35, 0.002, 0.09));
  n.start();
}

/** whoosh: filtered noise sweep */
export function whoosh() {
  const c = ac();
  if (!c) return;
  const n = noise(c, 0.45);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 2;
  f.frequency.setValueAtTime(300, c.currentTime);
  f.frequency.exponentialRampToValueAtTime(3000, c.currentTime + 0.35);
  n.connect(f);
  f.connect(env(c, 0.25, 0.08, 0.32));
  n.start();
}

/** block: dull knock */
export function block() {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(320, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(120, c.currentTime + 0.1);
  o.connect(env(c, 0.4, 0.003, 0.12));
  o.start();
  o.stop(c.currentTime + 0.15);
}

/** crowd cheer: swelling filtered noise */
export function cheer() {
  const c = ac();
  if (!c) return;
  const n = noise(c, 2.2);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1100;
  f.Q.value = 0.7;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.28, t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
  n.connect(f);
  f.connect(g);
  g.connect(c.destination);
  n.start();
}

/** knockout: falling tone + heavy hit */
export function ko() {
  const c = ac();
  if (!c) return;
  punch(true);
  const o = c.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(420, c.currentTime + 0.05);
  o.frequency.exponentialRampToValueAtTime(70, c.currentTime + 0.7);
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 1200;
  o.connect(f);
  f.connect(env(c, 0.18, 0.05, 0.7));
  o.start();
  o.stop(c.currentTime + 0.8);
}

/** small UI blip */
export function blip() {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  o.type = "square";
  o.frequency.setValueAtTime(660, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(990, c.currentTime + 0.06);
  o.connect(env(c, 0.06, 0.003, 0.07));
  o.start();
  o.stop(c.currentTime + 0.1);
}
