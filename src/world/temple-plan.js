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
  cushions: 6, // round the courtyard's bowl; seats past these are inside the hall
  seats: 10,
  room: { x: 0, z: -112, w: 12.6, d: 6.6, door: 1.6, floor: 1.5 }, // the hall's inside: its floor is the plinth's top
  dais: { x: 0, z: -114.2, w: 7, d: 1.3, h: 0.35 },
  spiritAfter: 60, // s sitting in one go before the spirit will speak with you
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

const HALL_SEATS = [[-3.3, -111.7], [-1.1, -111.3], [1.1, -111.3], [3.3, -111.7]];

/** Where cushion i is: 0–5 ring the courtyard's bowl, 6–9 face the dais inside the hall. */
export function cushionAt(i) {
  if (i >= TEMPLE.cushions) { const [x, z] = HALL_SEATS[i - TEMPLE.cushions] || HALL_SEATS[0]; return { x, z }; }
  const a = ((i + 0.5) / TEMPLE.cushions) * Math.PI * 2; // a ring around the glowing bowl
  return { x: TEMPLE.bowl.x + Math.cos(a) * TEMPLE.cushionR, z: TEMPLE.bowl.z + Math.sin(a) * TEMPLE.cushionR };
}

/** Is (x, z) inside the hall's room. */
export function inHall(x, z, pad = 0) {
  const R = TEMPLE.room;
  return Math.abs(x - R.x) < R.w / 2 + pad && Math.abs(z - R.z) < R.d / 2 + pad;
}

/** How high the ground is at (x, z): the hall's three clay plinths and its front stairs rise to 1.5 m. */
export function floorAt(x, z) {
  const H = TEMPLE.hall, dx = Math.abs(x - H.x), front = H.z + H.d / 2;
  if (dx < 2.5 && z > front && z < front + 4.5) return Math.max(0, Math.min(1.5, 1.5 - ((z - front - 1.9) / 2.4) * 1.2)); // the stairs
  for (let k = 2; k >= 0; k--) if (dx < (H.w + 3 - k * 1.5) / 2 && Math.abs(z - H.z) < (H.d + 3 - k * 1.5) / 2) return 0.5 * (k + 1);
  return 0;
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
