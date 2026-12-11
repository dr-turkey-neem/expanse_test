// Sounds for found coins (src/places/coins.js) and the toys on the edges and paths (src/places/toys.js).
// Kept apart from sfx.js and added to the same SFX table, so `sound.play('boing')` works like any other.
// g: 0–1, how loud (usually sound.near(where), for something someone else did further off).
import { tone, puff } from './core.js';
import { SFX } from './sfx.js';

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const jit = (x, k = 0.04) => x * (1 + (Math.random() - 0.5) * 2 * k);
const last = new Map();
const gap = (name, ms) => {
  const now = performance.now();
  if (now - (last.get(name) || 0) < ms) return false;
  last.set(name, now);
  return true;
};

Object.assign(SFX, {
  /** A found coin lands: a soft felt thud and a little falling glimmer (a golden one rings brighter). */
  coinDrop(g = 1, gold = false) {
    if (g <= 0.02) return;
    tone({ f: jit(260), f2: 130, d: 0.1, g: 0.14 * g });
    puff({ filter: 'lowpass', f: 900, f2: 300, d: 0.08, g: 0.05 * g });
    (gold ? [100, 96, 91, 96, 103] : [96, 91, 88]).forEach((n, i) => tone({ f: NOTE(n), d: 0.4, g: 0.03 * g, t: 0.05 + i * 0.07 }));
  },
  /** Someone picks up a coin: a pop (the coin's own tinkle comes from the wallet for you); golden: a chime run. */
  found(g = 1, gold = false) {
    if (g <= 0.02) return;
    tone({ f: 480, f2: 1100, a: 0.003, d: 0.09, g: 0.12 * g });
    puff({ filter: 'lowpass', f: 1400, d: 0.05, g: 0.05 * g });
    if (gold) [84, 88, 91, 96, 100, 103].forEach((n, i) => tone({ f: NOTE(n), type: 'triangle', d: 0.6, g: 0.045 * g, t: 0.08 + i * 0.07 }));
    else if (g < 1) [96, 100].forEach((n, i) => tone({ f: NOTE(n), d: 0.3, g: 0.035 * g, t: 0.06 + i * 0.07 }));
  },
  /** A bouncy mushroom springs: a soft rubbery boing. */
  boing(g = 1) {
    if (g <= 0.02 || !gap('boing', 90)) return;
    const f = jit(150, 0.08);
    tone({ f, f2: f * 2.6, glide: 0.16, type: 'triangle', a: 0.004, d: 0.32, g: 0.12 * g });
    tone({ f: f * 2, f2: f * 4.2, glide: 0.14, d: 0.2, g: 0.03 * g });
    puff({ filter: 'lowpass', f: 500, f2: 200, d: 0.07, g: 0.07 * g });
  },
  /** Landing back down after a boing. */
  plopSoft(g = 1) { if (g > 0.02) { tone({ f: 200, f2: 110, d: 0.09, g: 0.07 * g }); puff({ filter: 'lowpass', f: 600, d: 0.06, g: 0.04 * g }); } },
  /** A musical stepping stone: one soft bell note of the pentatonic row (i: 0 = lowest). */
  stone(i = 0, g = 1) {
    if (g <= 0.02) return;
    const f = NOTE([67, 69, 72, 74, 76, 79, 81][i % 7]);
    tone({ f, type: 'sine', a: 0.004, d: 0.9, g: 0.09 * g });
    tone({ f: f * 2, d: 0.35, g: 0.025 * g });
    tone({ f: f * 3.01, d: 0.12, g: 0.01 * g });
    puff({ filter: 'lowpass', f: 700, d: 0.04, g: 0.03 * g });
  },
  /** Leaves scatter: a dry felt rustle. */
  rustle(g = 1) {
    if (g <= 0.02 || !gap('rustle', 160)) return;
    puff({ f: 2600, f2: 1200, q: 0.7, a: 0.02, d: 0.35, g: 0.07 * g });
    puff({ filter: 'highpass', f: 3500, a: 0.01, d: 0.18, g: 0.03 * g, t: 0.08 });
  },
  /** A pinwheel catches the air: a short whirr. */
  whirr(g = 1) {
    if (g <= 0.02 || !gap('whirr', 220)) return;
    puff({ f: 900, f2: 1900, q: 3, a: 0.05, d: 0.4, g: 0.05 * g });
  },
});
