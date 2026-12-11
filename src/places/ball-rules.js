// Felt ball's rules, shared by the block's server (server/ball.js, which owns the ball) and every page
// (src/places/ball.js, which runs the same physics a step ahead so your own bumps feel instant).
// Plain 2D: the ball rolls on the plaza floor (x, z), slows down, bounces off the plaza's things and
// curbs, and is pushed by round pushers (wisps, neighbors). No three.js here, so the server can use it.

export const BALL = {
  r: 0.75, // m: a big soft ball, about up to a wisp's middle
  hz: 20, // server updates a second while it rolls
  wall: 15.5, // the plaza's curbs, from the middle (cells are 32 m; curbs sit at 15.8)
  drag: 0.55, // 1/s: felt on felt
  roll: 0.45, // m/s² of rolling friction on top: it comes to rest instead of creeping forever
  bounce: 0.62, // how much speed survives a hit
  maxV: 12, // m/s
  rest: 0.06, // m/s: slower than this is resting
  pusher: 0.5, // m: a wisp's push radius
  kick: { k: 1.3, base: 1.6, soft: 0.45 }, // speed after a bump: k × your speed into it + base; a ball rolling into someone still bounces `soft`
  goalZ: 13, // the hoops stand at z = ±13, x = 0: across the north and south paths into the plaza, facing the camera
  goalHalf: 1.95, // m: half the gap between a hoop's posts (a ball fits through with room to spare)
  drop: [6.3, 0], // where a fresh ball drops in: beside the fountain, as far from one hoop as the other
  reach: 3.2, // m of slack the server allows between your pose and the ball when you say you bumped it (latency)
};

// The plaza's solid things as circles (src/world/block.js, src/places/fortune.js and catalog.js place them),
// plus the hoops' posts, the scoreboard and the tag bell (src/places/ball.js, src/places/tag.js).
export const THINGS = (() => {
  const t = [{ x: 0, z: 0, r: 4.15 }]; // the fountain's rim
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; t.push({ x: Math.cos(a) * 7.5, z: Math.sin(a) * 7.5, r: 0.85 }); } // benches
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; t.push({ x: Math.cos(a) * 10.5, z: Math.sin(a) * 10.5, r: 0.2 }); } // lamps
  for (const [x, z] of [[-13, 13], [13, 13], [-13, -13]]) t.push({ x, z, r: 0.95 }); // planters
  t.push({ x: -9.5, z: -10.5, r: 2.7 }); // The Catalog
  for (const k of [-1.4, 0, 1.4]) t.push({ x: -7.1 + k * 0.707, z: -8.1 - k * 0.707, r: 0.7 }); // its poster rack
  t.push({ x: 10, z: -10, r: 2.35 }); // the fortune teller's tent
  t.push({ x: 7.74, z: -7.74, r: 0.85 }, { x: 6.85, z: -6.85, r: 0.45 }); // her table and the reader's cushion
  t.push({ x: 11.5, z: 10, r: 1.55 }); // the kiosk
  for (const s of [-1, 1]) for (const xx of [-1, 1]) t.push({ x: xx * (BALL.goalHalf + 0.17), z: s * BALL.goalZ, r: 0.17 }); // hoop posts
  t.push({ x: -6, z: 0, r: 0.45 }); // the scoreboard
  t.push({ x: -3.4, z: 7.2, r: 0.35 }); // the tag bell
  return t;
})();

/**
 * Rolls the ball for `dt` seconds (call with dt ≤ 1/30). Returns how hard it hit something (m/s, 0 for
 * nothing) and `goal` (-1 west, 1 east) when it just went through a hoop.
 */
export function stepBall(b, dt) {
  let hit = 0, goal = 0;
  const v = Math.hypot(b.vx, b.vz);
  if (v > 0) {
    const nv = Math.max(0, v * Math.exp(-BALL.drag * dt) - BALL.roll * dt);
    const k = nv < BALL.rest ? 0 : nv / v;
    b.vx *= k; b.vz *= k;
  }
  const pz = b.z;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  goal = through(pz, b.z, b.x);
  for (const c of THINGS) {
    const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), min = c.r + BALL.r;
    if (d >= min || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d;
    b.x = c.x + nx * min;
    b.z = c.z + nz * min;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      b.vx -= (1 + BALL.bounce) * vn * nx;
      b.vz -= (1 + BALL.bounce) * vn * nz;
      hit = Math.max(hit, -vn);
    }
  }
  const W = BALL.wall - BALL.r;
  if (b.x > W || b.x < -W) { hit = Math.max(hit, Math.abs(b.vx)); b.x = Math.sign(b.x) * W; b.vx = -b.vx * BALL.bounce; }
  if (b.z > W || b.z < -W) { hit = Math.max(hit, Math.abs(b.vz)); b.z = Math.sign(b.z) * W; b.vz = -b.vz * BALL.bounce; }
  return { hit, goal };
}

/** Steps in small pieces so a fast ball can't skip through a post. */
export function rollBall(b, dt) {
  let hit = 0, goal = 0;
  const n = Math.max(1, Math.ceil(dt / (1 / 60)));
  for (let i = 0; i < n; i++) {
    const r = stepBall(b, dt / n);
    hit = Math.max(hit, r.hit);
    if (r.goal) goal = r.goal;
  }
  return { hit, goal };
}

/**
 * A round pusher at (px, pz) moving at (pvx, pvz) meets the ball: the ball is moved clear and, if the
 * pusher was moving into it, rolls away faster than they came. Returns the bump's speed, or 0 for no touch.
 */
export function pushBall(b, px, pz, pvx, pvz, pr = BALL.pusher) {
  const dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz), min = pr + BALL.r;
  if (d >= min) return 0;
  const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
  b.x = px + nx * min;
  b.z = pz + nz * min;
  const into = pvx * nx + pvz * nz; // the pusher's speed toward the ball
  const vn = b.vx * nx + b.vz * nz; // the ball's speed away from the pusher
  let want = vn;
  if (into > 0.15) want = Math.max(vn, into * BALL.kick.k + BALL.kick.base);
  else if (vn < 0) want = -vn * BALL.kick.soft; // it rolled into someone standing still
  if (want === vn) return 0.01;
  b.vx += (want - vn) * nx;
  b.vz += (want - vn) * nz;
  // a little of the pusher's sideways motion carries over, so you can steer a dribble
  const tx = -nz, tz = nx, side = pvx * tx + pvz * tz;
  b.vx += tx * side * 0.25;
  b.vz += tz * side * 0.25;
  const v = Math.hypot(b.vx, b.vz);
  if (v > BALL.maxV) { b.vx *= BALL.maxV / v; b.vz *= BALL.maxV / v; }
  return Math.max(0.01, want - vn);
}

/** Through a hoop: crossing z = ±goalZ outward, between the posts. -1 north, 1 south, 0 not. */
export function through(z0, z1, x) {
  if (Math.abs(x) >= BALL.goalHalf - 0.1) return 0;
  for (const s of [-1, 1]) if ((z0 - s * BALL.goalZ) * s < 0 && (z1 - s * BALL.goalZ) * s >= 0) return s;
  return 0;
}

/** In the plaza (for waking the ball and for tag's edge). */
export const inPlaza = (x, z, pad = 0) => Math.abs(x) < 16 + pad && Math.abs(z) < 16 + pad;
