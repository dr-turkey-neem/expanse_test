// The block's soft background, following the time of day (src/look.js TIMES):
//   morning, afternoon → a light breeze, and a bird now and then
//   evening (dusk)     → crickets and a warm low hum, the breeze nearly still
//   always             → the fountain's trickle, louder as you come near it (it's at the plaza's middle)
// Very quiet on purpose. A handful of nodes run all the time (two noise loops, two filters, two
// hums); birds, crickets and fountain plinks are short notes scheduled from update().
import { bus, live, tone, noiseLoop, whenReady } from './core.js';

const FOUNTAIN = { x: 0, z: 0 }; // src/world/block.js puts the fountain at the plaza's middle
const MIX = {
  morning: { breeze: 1, birds: 1, crickets: 0, hum: 0 },
  afternoon: { breeze: 0.8, birds: 0.6, crickets: 0, hum: 0 },
  evening: { breeze: 0.3, birds: 0, crickets: 1, hum: 1 },
};
const LEVELS = { breeze: 0.018, hum: 0.022, fountain: 0.035 }; // the breeze was a constant rush: now a faint air with rare soft gusts // under the master volume (core.js)

let nodes = null;
whenReady((c) => {
  const breezeF = c.createBiquadFilter();
  breezeF.type = 'lowpass';
  breezeF.frequency.value = 260;
  breezeF.Q.value = 0.3;
  const breeze = c.createGain();
  breeze.gain.value = 0;
  noiseLoop(c).connect(breezeF).connect(breeze).connect(bus.amb);

  // a gentle stream, not rushing air: low, soft noise (no hiss above ~800 Hz), with a slow babble
  // on its level (updateAmbience) and small bubbles on top
  const fountLo = c.createBiquadFilter();
  fountLo.type = 'lowpass';
  fountLo.frequency.value = 780;
  fountLo.Q.value = 0.4;
  const fountHi = c.createBiquadFilter();
  fountHi.type = 'highpass';
  fountHi.frequency.value = 180;
  const fountain = c.createGain();
  fountain.gain.value = 0;
  noiseLoop(c).connect(fountLo).connect(fountHi).connect(fountain).connect(bus.amb);

  const hum = c.createGain();
  hum.gain.value = 0;
  const humF = c.createBiquadFilter();
  humF.type = 'lowpass';
  humF.frequency.value = 300;
  humF.connect(hum).connect(bus.amb);
  for (const [f, g] of [[110, 1], [164.8, 0.6], [220.5, 0.25]]) {
    const o = c.createOscillator();
    o.frequency.value = f;
    const v = c.createGain();
    v.gain.value = g;
    o.connect(v).connect(humF);
    o.start();
  }
  nodes = { breeze, breezeF, fountain, hum };
});

const st = { mix: { ...MIX.morning }, wind: 0.5, windGoal: 0.5, windT: 0, bird: 3, cricket: 1, plink: 0, near: 0, slow: 0, babble: 1, babbleGoal: 1 };
const ease = (a, b, k) => a + (b - a) * k;

/** Once a frame: `time` is the time of day's key, `me` where you are ({x, z}). */
export function updateAmbience(dt, time, me) {
  const c = live();
  if (!c || !nodes) return;
  const goal = MIX[time] || MIX.morning;
  const k = 1 - Math.exp(-dt * 0.8); // a couple of seconds to cross-fade when the time changes
  for (const key in goal) st.mix[key] = ease(st.mix[key], goal[key], k);
  const d = Math.hypot(me.x - FOUNTAIN.x, me.z - FOUNTAIN.z);
  st.near = Math.max(0.02, 1 / (1 + (d / 6) ** 2)); // barely there across the block, a soft stream beside it
  if (Math.random() < dt * 2) st.babbleGoal = 0.65 + Math.random() * 0.5; // the water's level wanders a little
  st.babble = ease(st.babble, st.babbleGoal, 1 - Math.exp(-dt * 1.5));

  // the wind wanders: a new gust goal every few seconds, eased toward
  st.windT -= dt;
  if (st.windT <= 0) { st.windT = 4 + Math.random() * 7; st.windGoal = Math.random() < 0.2 ? 0.6 + Math.random() * 0.4 : 0.05 + Math.random() * 0.25; } // mostly still, a gentle gust now and then
  st.wind = ease(st.wind, st.windGoal, 1 - Math.exp(-dt * 0.4));

  // set the steady layers a few times a second, not every frame
  st.slow -= dt;
  if (st.slow <= 0) {
    st.slow = 0.25;
    const now = c.currentTime;
    nodes.breeze.gain.setTargetAtTime(LEVELS.breeze * st.mix.breeze * st.wind, now, 0.4);
    nodes.breezeF.frequency.setTargetAtTime(180 + st.wind * 200, now, 0.8);
    nodes.fountain.gain.setTargetAtTime(LEVELS.fountain * st.near * st.babble, now, 0.35);
    nodes.hum.gain.setTargetAtTime(LEVELS.hum * st.mix.hum, now, 0.6);
  }

  // a bird, now and then: two to five quick chirps from one side
  st.bird -= dt;
  if (st.bird <= 0) {
    st.bird = 5 + Math.random() * 9;
    if (st.mix.birds > 0.1) bird(st.mix.birds);
  }
  // crickets: little three-pulse chirps, left and right
  st.cricket -= dt;
  if (st.cricket <= 0) {
    st.cricket = 0.7 + Math.random() * 1.1;
    if (st.mix.crickets > 0.1) cricket(st.mix.crickets);
  }
  // the stream's bubbles, when you're close enough to hear them: small, low and rising, like water over stones
  st.plink -= dt;
  if (st.plink <= 0) {
    st.plink = 0.09 + Math.random() * 0.3;
    if (st.near > 0.2) {
      const f = 320 + Math.random() * 520;
      tone({ f, f2: f * (1.4 + Math.random() * 0.5), a: 0.004, d: 0.04 + Math.random() * 0.04, g: 0.007 * st.near, pan: (Math.random() - 0.5) * 0.5, dest: bus.amb });
    }
  }
}

function bird(g) {
  const pan = (Math.random() - 0.5) * 1.4;
  const base = 2600 + Math.random() * 1400;
  const n = 2 + Math.floor(Math.random() * 4);
  const up = Math.random() < 0.5;
  for (let i = 0; i < n; i++) {
    const f = base * (1 + (Math.random() - 0.5) * 0.12);
    tone({ f, f2: up ? f * 1.35 : f * 0.72, a: 0.008, d: 0.07 + Math.random() * 0.05, g: 0.018 * g, t: i * (0.11 + Math.random() * 0.06), pan, dest: bus.amb });
  }
}

let side = 1;
function cricket(g) {
  side = -side;
  const f = 4300 + Math.random() * 400;
  for (let i = 0; i < 3; i++) tone({ f, a: 0.004, d: 0.025, g: 0.008 * g, t: i * 0.05, pan: side * 0.6, dest: bus.amb });
}
