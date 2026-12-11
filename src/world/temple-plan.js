// Where the temple north of the block is, as data, so the page (src/world/temple.js, src/places/temple.js)
// and the server (server/temple.js) agree. North is −z. The path leaves the block through the shared
// edge between plots 1 and 2 (x = 0, z = −48) and winds up to the courtyard. It stays inside |x| < 16,
// which is nobody's land (expansion tiers start at |x| = 16), and the courtyard is past the last tier (z < −84).

export const TEMPLE = {
  pathFrom: -47.6, // z where the path leaves the block's north curb
  pathTo: -87, // z where it reaches the courtyard gate
  gate: { x: 0, z: -88 },
  court: { x: 0, z: -101, w: 30, d: 30 }, // the felt-paved courtyard
  hall: { x: 0, z: -112, w: 18, d: 11 }, // the hall's plinth (its front steps face the block)
  bell: { x: 9, z: -97 }, // the great bell's pavilion
  stand: { x: -9, z: -97 }, // the lantern stand
  bowl: { x: 0, z: -98 }, // the glowing bowl the cushions circle
  cushionR: 3.2,
  cushions: 6,
  near: 4.5, // m from the bell or stand to see its button
  serverNear: 7, // the server's check (a little slack for latency)
  lanternPrice: 5,
  lanternLife: 240e3, // ms a lantern floats before it's gone
  lanternsMax: 10, // at once, for everyone
  chordWindow: 3000, // ms: rings by different people this close together make a chord
};

/** The path's middle line: a gentle S, x for a given z. */
export function pathX(z) {
  const k = (TEMPLE.pathFrom - z) / (TEMPLE.pathFrom - TEMPLE.pathTo); // 0 at the block, 1 at the gate
  return Math.sin(k * Math.PI * 2) * 5.5 * Math.sin(k * Math.PI);
}

/** Where cushion i is. */
export function cushionAt(i) {
  const a = ((i + 0.5) / TEMPLE.cushions) * Math.PI * 2; // a ring around the glowing bowl
  return { x: TEMPLE.bowl.x + Math.cos(a) * TEMPLE.cushionR, z: TEMPLE.bowl.z + Math.sin(a) * TEMPLE.cushionR };
}

/** Is (x, z) somewhere the wild trees should leave clear: the path's corridor and the temple grounds. */
export function templeClear(x, z) {
  if (z < TEMPLE.pathFrom + 1 && z > TEMPLE.pathTo - 2 && Math.abs(x - pathX(z)) < 7) return true;
  return Math.abs(x - TEMPLE.court.x) < 26 && z < -82 && z > -132;
}

/** A lantern's place at `age` ms after release: it rises from the stand and drifts out over the block. Same on every page. */
export function lanternAt(age, seed, out = { x: 0, y: 0, z: 0 }) {
  const s = age / 1000;
  const r1 = frac(seed * 12.9898), r2 = frac(seed * 78.233), r3 = frac(seed * 37.719);
  const tx = (r1 - 0.5) * 70, tz = -10 + (r2 - 0.5) * 60; // where it ends up: somewhere over the block
  const k = smooth(Math.max(0, Math.min(1, (s - 6) / 170)));
  out.x = TEMPLE.stand.x + (tx - TEMPLE.stand.x) * k + Math.sin(s * 0.21 + r3 * 6) * 2.2;
  out.z = TEMPLE.stand.z + (tz - TEMPLE.stand.z) * k + Math.cos(s * 0.17 + r1 * 6) * 2.2;
  out.y = 1.6 + 24 * (1 - Math.exp(-s / 38)) + Math.sin(s * 0.6 + r2 * 6) * 0.35;
  return out;
}
const frac = (x) => x - Math.floor(x);
const smooth = (x) => x * x * (3 - 2 * x);
