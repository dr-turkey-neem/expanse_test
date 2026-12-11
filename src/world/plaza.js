// The plaza's shape and where its things stand, as plain data (no three.js), so the block's drawing
// (src/world/block.js), Felt ball and Wisp tag (src/places/ball-rules.js, server/tag.js), the neighbors
// (server/neighbors.js) and the places (catalog, fortune teller, newsstand) all agree.
//
// The paving is a soft cross: the middle 32 m cell with rounded corners, and four bays reaching about
// 4 m into the shared edges toward the paths (north, south and west are rounded boxes, east is one
// gentle curve). The corners stay inside the middle cell, so no plot or tier moves.

const box = (x, z, cx, cz, hx, hz, r) => {
  const qx = Math.abs(x - cx) - hx + r, qz = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
};
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Signed distance to the plaza's paved edge (m): negative inside, positive outside. */
export function plazaSdf(x, z) {
  let d = box(x, z, 0, 0, 15.5, 15.5, 3.2); // the middle cell, corners rounded
  d = smin(d, box(x, z, 0, -12, 10, 8, 3), 3); // north bay, to the north path
  d = smin(d, box(x, z, 0, 12, 10, 8, 3), 3); // south bay
  d = smin(d, box(x, z, -12, 0, 8, 9.5, 3.5), 3); // west bay
  d = smin(d, Math.hypot(x - 4, z) - 16.4, 3); // east: one gentle curve
  return d;
}

/** The edge as a closed loop of [x, z] points, counter-clockwise seen from above (the shape is star-shaped around the fountain). */
export function plazaOutline(n = 256) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let lo = 0, hi = 30;
    for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (plazaSdf(c * m, s * m) < 0) lo = m; else hi = m; }
    pts.push([c * lo, s * lo]);
  }
  return pts;
}

/** The way out of the plaza at (x, z): the edge's outward normal. */
export function plazaNormal(x, z) {
  const e = 0.01, d = plazaSdf(x, z);
  const nx = plazaSdf(x + e, z) - d, nz = plazaSdf(x, z + e) - d, l = Math.hypot(nx, nz) || 1;
  return [nx / l, nz / l];
}

/** Where the plaza's things stand. */
export const PLAZA = {
  fountain: { x: 0, z: 0 },
  terrace: [5.4, 6.6], // the low two-step terrace round the fountain: inner and outer radius
  benchR: 8.6, // the benches, on the diagonals
  lampR: 12.6, // the lamps, between them
  shop: { x: -12.2, z: -12.2, rot: Math.PI / 4 }, // The Catalog (its poster rack stands out front, 3.4 m)
  tent: { x: 12.4, z: -12.4, rot: -Math.PI / 4 }, // the fortune teller (her table and cushion out front)
  kiosk: { x: 13.2, z: 12.4, rot: -Math.PI / 2 - Math.PI / 4 }, // the newsstand
  board: { x: -9.2, z: 0 }, // Felt ball's scoreboard
  bell: { x: -2.6, z: 10.2 }, // Wisp tag's bell
  goalZ: 17.6, // the hoops, on the north and south bays where the paths come in
  islands: [ // grass and flower islands, each with a tree
    { x: -11.6, z: 11.8, r: 2.6 },
    { x: 15.6, z: -5.8, r: 2.1 },
    { x: -15.2, z: 6.6, r: 2 },
  ],
};
