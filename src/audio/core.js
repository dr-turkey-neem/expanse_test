// The sound engine's plumbing: one AudioContext, made on the first tap (browsers only let sound start
// from a gesture), a master volume kept low, a soft limiter so nothing can get harsh, a sound on/off
// that's remembered, and silence while the tab is hidden (the context is suspended, so it costs nothing).
// Everything is made in code: oscillators and one shared buffer of noise. No files are loaded.
//
//   live()            → the AudioContext if a sound may play right now, else null
//   bus.sfx, bus.amb  → where one-shot sounds and the ambience go
//   tone(o), puff(o)  → the two building blocks every sound is made of (see below)
//   level(at)         → 0–1, how loud something at a world position is from where you are
//   setListener(p)    → where you are (src/audio/index.js calls it every frame)
//   isOn(), setOn(b), onToggle(f)

const KEY = 'expanse.sound';
export const VOLUME = 0.42; // the master volume: low, so it sits under conversation in a demo

let ctx = null, master = null, noise = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
export const bus = { sfx: null, amb: null };
const togglers = new Set();
const listener = { x: 0, z: 0 };

function make() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  const limit = ctx.createDynamicsCompressor(); // a gentle safety net: peaks get rounded, never clipped
  limit.threshold.value = -18;
  limit.knee.value = 12;
  limit.ratio.value = 6;
  limit.attack.value = 0.003;
  limit.release.value = 0.25;
  master = ctx.createGain();
  master.gain.value = on ? VOLUME : 0;
  master.connect(limit).connect(ctx.destination);
  bus.sfx = ctx.createGain();
  bus.amb = ctx.createGain();
  bus.sfx.connect(master);
  bus.amb.connect(master);
  // one second and a half of soft white noise, shared by every breath, poof and trickle
  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (import.meta.env.DEV) { // for checking levels by hand: window.__sound.peak() after a sound
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    limit.connect(an);
    const buf = new Float32Array(an.fftSize);
    let peak = 0;
    setInterval(() => { an.getFloatTimeDomainData(buf); for (const x of buf) peak = Math.max(peak, Math.abs(x)); }, 20);
    Object.assign(window.__sound ||= {}, { ctx, peak: () => { const p = peak; peak = 0; return p; } });
  }
  for (const f of readyFns) f(ctx);
  return ctx;
}
const readyFns = [];
/** f(ctx) once the context exists (after the first tap). */
export function whenReady(f) { if (ctx) f(ctx); else readyFns.push(f); }

// the first tap, click or key starts sound; iOS also wants a resume from inside a gesture
function unlock() {
  if (!ctx && !make()) return;
  if (on && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
  else if (!on && ctx.state === 'running') ctx.suspend().catch(() => {}); // muted: asleep until you turn it on
}
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });

// nothing plays while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (on) ctx.resume().catch(() => {});
});

export function live() {
  return ctx && on && !document.hidden && ctx.state === 'running' ? ctx : null;
}
export const isOn = () => on;
export function onToggle(f) { togglers.add(f); }
export function setOn(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
  if (ctx) {
    master.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, 0.05);
    if (on && !document.hidden) ctx.resume().catch(() => {});
    else if (!on) setTimeout(() => { if (!on) ctx.suspend().catch(() => {}); }, 300); // muted: let it fade, then sleep
  }
  for (const f of togglers) f(on);
}

export function setListener(p) { listener.x = p.x; listener.z = p.z; }
/** How loud something at `at` ({x, z}) is from where you are: whole within `near` m, gone by `far`. */
export function level(at, near = 5, far = 22) {
  if (!at) return 1;
  const d = Math.hypot(at.x - listener.x, at.z - listener.z);
  const k = Math.min(1, Math.max(0, (far - d) / (far - near)));
  return k * k;
}

function panned(c, node, pan) {
  if (!pan || !c.createStereoPanner) return node;
  const p = c.createStereoPanner();
  p.pan.value = pan;
  node.connect(p);
  return p;
}

/**
 * A pitched note with a soft envelope.
 * f → f2: pitch (glides when f2 is given, over `glide` s, default the whole note); type: oscillator wave;
 * a: attack s; d: decay s (exponential, to silence); g: peak gain; t: start delay s; pan: −1…1.
 */
export function tone({ f, f2, glide, type = 'sine', a = 0.004, d = 0.2, g = 0.1, t = 0, pan = 0, dest = bus.sfx, detune = 0 }) {
  const c = live();
  if (!c || g <= 0.0005) return;
  const t0 = c.currentTime + t;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (detune) o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + (glide ?? a + d));
  const v = c.createGain();
  v.gain.setValueAtTime(0, t0);
  v.gain.linearRampToValueAtTime(g, t0 + a);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  o.connect(v);
  panned(c, v, pan).connect(dest);
  o.start(t0);
  o.stop(t0 + a + d + 0.05);
}

/**
 * A breath of filtered noise: a poof, a whoosh, a splash, a click.
 * filter: 'bandpass' | 'lowpass' | 'highpass'; f → f2: the filter sweeps; q: its sharpness.
 */
export function puff({ f = 1000, f2, q = 1, filter = 'bandpass', a = 0.005, d = 0.2, g = 0.1, t = 0, pan = 0, dest = bus.sfx }) {
  const c = live();
  if (!c || g <= 0.0005) return;
  const t0 = c.currentTime + t;
  const s = c.createBufferSource();
  s.buffer = noise;
  const bq = c.createBiquadFilter();
  bq.type = filter;
  bq.Q.value = q;
  bq.frequency.setValueAtTime(f, t0);
  if (f2) bq.frequency.exponentialRampToValueAtTime(f2, t0 + a + d);
  const v = c.createGain();
  v.gain.setValueAtTime(0, t0);
  v.gain.linearRampToValueAtTime(g, t0 + a);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  s.connect(bq).connect(v);
  panned(c, v, pan).connect(dest);
  s.start(t0, Math.random() * 1.2);
  s.stop(t0 + a + d + 0.05);
}

/** A looping noise source for the ambience (the caller filters and gains it). */
export function noiseLoop(c) {
  const s = c.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  s.start(0, Math.random() * 1.2);
  return s;
}
