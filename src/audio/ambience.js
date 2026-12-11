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
const LEVELS = { breeze: 0.07, hum: 0.022, fountain: 0.11 }; // under the master volume (core.js)

let nodes = null;
whenReady((c) => {
  const breezeF = c.createBiquadFilter();
  breezeF.type = 'lowpass';
  breezeF.frequency.value = 420;
  breezeF.Q.value = 0.3;
  const breeze = c.createGain();
  breeze.gain.value = 0;
  noiseLoop(c).connect(breezeF).connect(breeze).connect(bus.amb);

  const fountF = c.createBiquadFilter();
  fountF.type = 'bandpass';
  fountF.frequency.value = 1700;
  fountF.Q.value = 0.6;
  const fountain = c.createGain();
  fountain.gain.value = 0;
  noiseLoop(c).connect(fountF).connect(fountain).connect(bus.amb);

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

const st = { mix: { ...MIX.morning }, wind: 0.5, windGoal: 0.5, windT: 0, bird: 3, cricket: 1, plink: 0, near: 0, slow: 0 };
const ease = (a, b, k) => a + (b - a) * k;

/** Once a frame: `time` is the time of day's key, `me` where you are ({x, z}). */
export function updateAmbience(dt, time, me) {
  const c = live();
  if (!c || !nodes) return;
  const goal = MIX[time] || MIX.morning;
  const k = 1 - Math.exp(-dt * 0.8); // a couple of seconds to cross-fade when the time changes
  for (const key in goal) st.mix[key] = ease(st.mix[key], goal[key], k);
  const d = Math.hypot(me.x - FOUNTAIN.x, me.z - FOUNTAIN.z);
  st.near = Math.max(0.05, 1 / (1 + (d / 7) ** 2)); // a whisper across the block, a trickle beside it

  // the wind wanders: a new gust goal every few seconds, eased toward
  st.windT -= dt;
  if (st.windT <= 0) { st.windT = 3 + Math.random() * 5; st.windGoal = 0.25 + Math.random() * 0.75; }
  st.wind = ease(st.wind, st.windGoal, 1 - Math.exp(-dt * 0.4));

  // set the steady layers a few times a second, not every frame
  st.slow -= dt;
  if (st.slow <= 0) {
    st.slow = 0.25;
    const now = c.currentTime;
    nodes.breeze.gain.setTargetAtTime(LEVELS.breeze * st.mix.breeze * st.wind, now, 0.4);
    nodes.breezeF.frequency.setTargetAtTime(280 + st.wind * 420, now, 0.6);
    nodes.fountain.gain.setTargetAtTime(LEVELS.fountain * st.near, now, 0.3);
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
  // the fountain's drops, when you're close enough to hear them
  st.plink -= dt;
  if (st.plink <= 0) {
    st.plink = 0.12 + Math.random() * 0.35;
    if (st.near > 0.25) tone({ f: 1400 + Math.random() * 1600, f2: 900 + Math.random() * 600, a: 0.002, d: 0.035, g: 0.012 * st.near, pan: (Math.random() - 0.5) * 0.6, dest: bus.amb });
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
