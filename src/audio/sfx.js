// Every one-shot sound on the block, by name. Each is a few notes and puffs (core.js), soft and short.
// Notes keep to a sweet pentatonic set so sounds that overlap still sit together.
import { tone, puff, level } from './core.js';

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note → Hz
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const jit = (x, k = 0.04) => x * (1 + (Math.random() - 0.5) * 2 * k); // a little different each time
const PENTA = [72, 74, 76, 79, 81]; // C D E G A, an octave above middle C

// ---------- the felt family, for building ----------
const CRAFT = {
  felt: 'felt', knit: 'felt', stitch: 'felt', paper: 'paper', cardboard: 'paper',
  wood: 'wood', cork: 'wood', painted: 'wood', clay: 'clay', clayTile: 'clay', glass: 'glass',
};
const LAND = {
  felt(g) { tone({ f: jit(240), f2: 120, type: 'sine', d: 0.11, g: 0.22 * g }); puff({ filter: 'lowpass', f: 900, f2: 300, d: 0.09, g: 0.08 * g }); },
  paper(g) { tone({ f: jit(300), f2: 160, d: 0.08, g: 0.16 * g }); puff({ f: 2200, f2: 900, q: 0.8, d: 0.07, g: 0.07 * g }); },
  wood(g) { tone({ f: jit(520), f2: 430, type: 'triangle', d: 0.09, g: 0.16 * g }); tone({ f: jit(1040), d: 0.04, g: 0.05 * g }); puff({ f: 1400, q: 2, d: 0.03, g: 0.06 * g }); },
  clay(g) { tone({ f: jit(150), f2: 78, d: 0.18, g: 0.26 * g }); puff({ filter: 'lowpass', f: 500, f2: 180, d: 0.12, g: 0.1 * g }); },
  glass(g) { const f = jit(NOTE(pick([93, 95, 98]))); tone({ f, d: 0.45, g: 0.07 * g }); tone({ f: f * 2.01, d: 0.25, g: 0.025 * g }); tone({ f: 220, f2: 140, d: 0.06, g: 0.08 * g }); },
};

const last = new Map();
/** Keeps one sound from piling up on itself (an undo of fifty pieces is one pop, not fifty). */
function gap(name, ms) {
  const now = performance.now();
  if (now - (last.get(name) || 0) < ms) return false;
  last.set(name, now);
  return true;
}

export const SFX = {
  // ---------- your wisp ----------
  walk() {
    if (!gap('walk', 70)) return;
    const n = NOTE(pick(PENTA) + 12);
    tone({ f: n, type: 'sine', a: 0.006, d: 0.38, g: 0.07 });
    tone({ f: n * 2, d: 0.16, g: 0.015 });
  },
  jog() {
    if (!gap('walk', 70)) return;
    const i = Math.floor(Math.random() * 3);
    tone({ f: NOTE(PENTA[i] + 12), d: 0.22, g: 0.06 });
    tone({ f: NOTE(PENTA[i + 2] + 12), d: 0.4, g: 0.065, t: 0.07 });
  },
  emote(k) {
    if (!gap('emote', 150)) return;
    puff({ f: 380, f2: 1600, q: 1.4, a: 0.08, d: 0.32, g: 0.09 }); // the whoosh
    if (k === 'bounce') { tone({ f: 260, f2: 520, d: 0.16, g: 0.05, t: 0.05 }); tone({ f: 330, f2: 620, d: 0.16, g: 0.04, t: 0.28 }); }
    else if (k === 'spin') puff({ f: 1800, f2: 500, q: 1.4, a: 0.1, d: 0.35, g: 0.06, t: 0.18 });
    else if (k === 'wave') { tone({ f: NOTE(79), d: 0.3, g: 0.04, t: 0.08 }); tone({ f: NOTE(84), d: 0.4, g: 0.04, t: 0.2 }); }
    else if (k === 'brighten') [84, 88, 91, 96].forEach((n, i) => tone({ f: NOTE(n), d: 0.5, g: 0.03, t: 0.06 + i * 0.06 }));
  },

  // ---------- building ----------
  /** A piece lands. `craft` is its family (src/world/craft.js); g: 0–1 for someone else's, further off. */
  land(craft, g = 1) {
    if (!gap('land', 45)) return;
    (LAND[CRAFT[craft] || 'felt'])(g);
  },
  /** A piece is taken away: a soft poof (a little tear for felt). */
  remove(craft, g = 1) {
    if (!gap('remove', 60)) return;
    if ((CRAFT[craft] || 'felt') === 'felt') puff({ filter: 'highpass', f: 1800, f2: 3200, a: 0.01, d: 0.1, g: 0.05 * g });
    puff({ f: 1400, f2: 260, q: 0.9, a: 0.015, d: 0.28, g: 0.13 * g });
  },
  /** A piece moved somewhere else: a lighter landing. */
  move(craft) { if (gap('land', 45)) (LAND[CRAFT[craft] || 'felt'])(0.55); },
  /** Turn: a ratchet's two little clicks. */
  turn() {
    if (!gap('turn', 50)) return;
    for (let i = 0; i < 2; i++) {
      puff({ filter: 'highpass', f: 3000, a: 0.001, d: 0.018, g: 0.09, t: i * 0.045 });
      tone({ f: 1900 - i * 200, type: 'triangle', a: 0.001, d: 0.02, g: 0.03, t: i * 0.045 });
    }
  },
  /** A tier bought: the land unrolls to a small fanfare. */
  fanfare() {
    [72, 76, 79, 84].forEach((n, i) => tone({ f: NOTE(n), type: 'triangle', a: 0.01, d: i === 3 ? 0.9 : 0.3, g: 0.07, t: i * 0.11 }));
    [72, 76, 79].forEach((n) => tone({ f: NOTE(n - 12), a: 0.06, d: 1.1, g: 0.035, t: 0.33 }));
    [96, 100, 103].forEach((n, i) => tone({ f: NOTE(n), d: 0.3, g: 0.018, t: 0.5 + i * 0.07 }));
    puff({ filter: 'lowpass', f: 600, f2: 200, a: 0.2, d: 0.9, g: 0.05 }); // the felt rolling out
  },

  // ---------- places ----------
  /** A tarot card turns over. */
  flip(g = 1) {
    if (!gap('flip', 40)) return;
    puff({ f: 2400, f2: 1300, q: 1.2, a: 0.004, d: 0.05, g: 0.12 * g });
    puff({ f: 1900, f2: 900, q: 1.2, a: 0.004, d: 0.07, g: 0.09 * g, t: 0.06 });
    tone({ f: jit(NOTE(pick([79, 81, 84]))), d: 0.5, g: 0.03 * g, t: 0.5 });
  },
  /** The reading appears: a warm, slow chord with a glimmer on top. */
  reading() {
    [53, 57, 60, 64, 69].forEach((n, i) => {
      tone({ f: NOTE(n), a: 0.35 + i * 0.05, d: 2.6, g: 0.035, t: i * 0.05 });
      tone({ f: NOTE(n), type: 'triangle', a: 0.4, d: 2.2, g: 0.012, detune: 7, t: i * 0.05 });
    });
    [88, 91, 93].forEach((n, i) => tone({ f: NOTE(n), d: 0.6, g: 0.015, t: 0.5 + i * 0.12 }));
  },
  /** "+2": coins tinkle. */
  coin() {
    if (!gap('coin', 200)) return;
    [[96, 0], [100, 0.07], [103, 0.15]].forEach(([n, t]) => {
      tone({ f: jit(NOTE(n), 0.005), d: 0.35, g: 0.05, t });
      tone({ f: NOTE(n) * 2.4, d: 0.12, g: 0.01, t });
    });
  },
  /** A card or sheet pops open in The Catalog. */
  pop(low = false) {
    if (!gap('pop', 80)) return;
    tone({ f: low ? 320 : 420, f2: low ? 640 : 900, a: 0.003, d: 0.08, g: 0.11 });
    puff({ filter: 'lowpass', f: 1200, d: 0.04, g: 0.04 });
  },

  // ---------- Quiet Pond ----------
  cast() { puff({ f: 1600, f2: 700, q: 1.5, a: 0.05, d: 0.18, g: 0.06 }); },
  plop() { tone({ f: jit(720), f2: 220, a: 0.002, d: 0.1, g: 0.12 }); puff({ filter: 'lowpass', f: 1500, f2: 500, d: 0.12, g: 0.05 }); },
  nibble() { tone({ f: jit(1100), f2: 800, a: 0.002, d: 0.05, g: 0.05 }); },
  bite() { tone({ f: 420, f2: 150, a: 0.002, d: 0.16, g: 0.13 }); puff({ filter: 'lowpass', f: 1800, f2: 500, d: 0.2, g: 0.07 }); },
  splash(big = false) {
    puff({ filter: 'lowpass', f: 2600, f2: 600, a: 0.01, d: 0.42, g: 0.11 });
    puff({ f: 3200, f2: 1600, q: 1, a: 0.005, d: 0.2, g: 0.04, t: 0.05 });
    tone({ f: NOTE(big ? 84 : 79), d: 0.35, g: 0.05, t: 0.15 });
    tone({ f: NOTE(big ? 88 : 84), d: 0.5, g: 0.05, t: 0.25 });
  },
  aww() { tone({ f: NOTE(67), d: 0.2, g: 0.04 }); tone({ f: NOTE(64), d: 0.35, g: 0.04, t: 0.12 }); },

  // ---------- Felt Stack ----------
  /** A slab lands. n: how tall the stack is (it climbs in pitch); perfect: a streak, or 0. */
  tap(n = 0, perfect = 0) {
    const f = NOTE(PENTA[n % 5] + 12 * Math.min(1, Math.floor(n / 5) % 2));
    tone({ f: jit(260), f2: 140, d: 0.08, g: 0.14 });
    puff({ filter: 'lowpass', f: 900, d: 0.05, g: 0.05 });
    if (perfect) { tone({ f: f * 2, d: 0.4, g: 0.05 }); if (perfect >= 3) tone({ f: f * 3, d: 0.4, g: 0.03, t: 0.06 }); }
  },
  snip() {
    puff({ filter: 'highpass', f: 2600, a: 0.002, d: 0.035, g: 0.12 });
    puff({ filter: 'highpass', f: 3400, a: 0.002, d: 0.05, g: 0.1, t: 0.07 });
  },
  tumble() { tone({ f: 200, f2: 70, a: 0.01, d: 0.45, g: 0.12 }); puff({ filter: 'lowpass', f: 700, f2: 200, a: 0.02, d: 0.4, g: 0.06 }); },

  // ---------- people ----------
  /** Someone joins your block: a soft bell. here: "is here!" (your friend from an invite), two bells. */
  bell(here = false) {
    if (!gap('bell', 600)) return;
    const ring = (n, t, g) => { tone({ f: NOTE(n), d: 1.6, g, t }); tone({ f: NOTE(n) * 2.0, d: 0.7, g: g * 0.25, t }); tone({ f: NOTE(n) * 3.0, d: 0.3, g: g * 0.08, t }); };
    if (here) { ring(79, 0, 0.07); ring(84, 0.16, 0.07); }
    else ring(84, 0, 0.055);
  },
  /** Felt Market wind chimes, now and then: two soft high notes. g: by distance. */
  chime(g = 1) {
    if (!gap('chime', 1500)) return;
    const a = NOTE(pick(PENTA) + 12), b = NOTE(pick(PENTA) + 12);
    tone({ f: a, d: 1.4, g: 0.03 * g }); tone({ f: a * 2.76, d: 0.5, g: 0.008 * g });
    tone({ f: b, d: 1.2, g: 0.022 * g, t: 0.22 });
  },
  /** A Felt Market piece unlocked: a rising sparkle. */
  unlock() {
    [72, 76, 79, 84, 88].forEach((n, i) => { tone({ f: NOTE(n), d: 0.5, g: 0.05, t: i * 0.07 }); tone({ f: NOTE(n) * 2, d: 0.25, g: 0.015, t: i * 0.07 }); });
  },
  /** A neighbor's speech bubble, near you: a tiny "bip-bup". g: by distance. */
  say(g = 1) {
    if (g <= 0.02 || !gap('say', 300)) return;
    const n = NOTE(pick([76, 79, 81]));
    tone({ f: n, d: 0.07, g: 0.05 * g });
    tone({ f: n * 1.25, d: 0.1, g: 0.045 * g, t: 0.08 });
  },
};

export { level };
