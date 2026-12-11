// The temple north of the block, and the winding path up to it through the woods: clay plinths and
// red clay columns, three stitched-felt roofs with upturned eaves, paper windows and lanterns that glow at
// dusk, a felt-paved courtyard with the bell's pavilion, the lantern stand and a ring of cushions.
// Everything here is still, so block.js merges it with the rest of the block (a few draws in all).
// The moving parts (the bell, rising lanterns, the glow) are drawn by src/places/temple.js.
import * as THREE from 'three';
import { mat, add, box, cyl, ball, group, ground, tree, pine, bush, flowers, sign, halos, mergeStatic } from './props.js';
import { craft, glowing } from './craft.js';
import { addLamp } from './lightfx.js';
import { TEMPLE, pathX, cushionAt } from './temple-plan.js';

/** The hall's parts that lift away while you're inside (src/places/temple.js moves them): its front wall, the tops of its walls, and every roof. */
export const hallParts = { upper: null };

let M;
function mats() {
  M ??= {
    red: craft('clay', '#b9493b'),
    redDark: craft('clay', '#8e3a33'),
    plinth: craft('clay', '#d8cbb4'),
    plinthDark: craft('clay', '#bfb19a'),
    plaster: craft('clay', '#f2e6cf'),
    roof: craft('stitch', '#3f6f6a'),
    roofTrim: craft('felt', '#e9c25a'),
    soffit: craft('felt', '#6d3a33'),
    gold: craft('felt', '#f2c452'),
    court: craft('felt', '#e2cfb0', { tile: 2.2 }),
    path: craft('felt', '#d9c19a', { tile: 2.2 }),
    pebble: craft('clay', '#b8ad9a'),
    cushion: ['#c8553d', '#e0a43c', '#6f8f5a', '#5a7fa8', '#a8608c', '#d9825b'].map((c) => craft('felt', c)),
    paper: glowing('#ffcf86', '#f6ead2'), // paper windows and lanterns: pale by day, warm at dusk
    ember: glowing('#ffb661', '#e9b27a'),
    blossom: craft('felt', '#f0a3b5', { respond: 0.5, stir: 0.1 }),
    bronze: craft('clay', '#8a6a3c'),
  };
  return M;
}

/** A hipped roof with upturned eaves: a four-sided lathe, its edge lifting at the lip, and a curl at each corner. */
function roof(p, x, y, z, w, d, h) {
  const m = mats();
  const prof = [[1.1, 0.14], [1.06, 0.06], [0.98, 0.0], [0.84, 0.1], [0.6, 0.36], [0.36, 0.66], [0.14, 0.93], [0, 1]]; // rim to peak, so the faces point out
  const geo = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 4, Math.PI / 4);
  geo.scale(w / Math.SQRT2 / 1.1, h, d / Math.SQRT2 / 1.1);
  add(p, geo, m.roof, x, y, z);
  box(p, w * 0.86, 0.2, d * 0.86, m.soffit, x, y + 0.02, z, { cast: false }); // the underside, so it reads solid from low angles
  // curled corners: gold felt horns lifting out and up
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const horn = add(p, new THREE.ConeGeometry(0.13, 0.7, 8), m.roofTrim, x + sx * (w / 2 + 0.05), y + h * 0.16 + 0.22, z + sz * (d / 2 + 0.05));
    horn.rotation.set(sz * 0.4, 0, -sx * 0.4);
  }
  ball(p, 0.22, m.roofTrim, x, y + h + 0.1, z, 1);
}

/** A paper lantern on a toy-wood post; it lights a little circle at dusk. */
function lanternPost(p, x, z, hgt = 2.1) {
  const m = mats();
  cyl(p, 0.07, 0.09, hgt, mat.woodDark, x, hgt / 2, z, 8);
  box(p, 0.7, 0.08, 0.12, mat.woodDark, x, hgt - 0.05, z);
  const lan = add(p, new THREE.CylinderGeometry(0.24, 0.24, 0.5, 12), m.paper, x + 0.25, hgt - 0.42, z, { cast: false });
  lan.scale.set(1, 1, 1);
  cyl(p, 0.16, 0.26, 0.08, m.redDark, x + 0.25, hgt - 0.13, z, 12);
  cyl(p, 0.26, 0.16, 0.08, m.redDark, x + 0.25, hgt - 0.7, z, 12);
  addLamp(x + 0.25, hgt - 0.5, z, '#ffbf70', 6, 'lamp');
  halos.pts.push([x + 0.25, hgt - 0.42, z, '#ffcf8a', 2.2]);
}

/** A round paper lantern hanging from the eaves. */
function eaveLantern(p, x, y, z, s = 1) {
  const m = mats();
  cyl(p, 0.02, 0.02, 0.5 * s, mat.woodDark, x, y + 0.55 * s, z, 4);
  const b = ball(p, 0.34 * s, m.paper, x, y, z, 1, { cast: false });
  b.scale.y = 1.2;
  cyl(p, 0.14 * s, 0.14 * s, 0.08, m.red, x, y + 0.4 * s, z, 8);
  cyl(p, 0.14 * s, 0.14 * s, 0.08, m.red, x, y - 0.4 * s, z, 8);
  halos.pts.push([x, y, z, '#ffc27a', 2.4 * s]);
}

export function buildTemple(root, colliders, r) {
  const m = mats();
  const g = new THREE.Group();
  root.add(g);

  // ---------- the path: a felt ribbon from the shared edge's path up through the woods ----------
  const from = -32.5, to = TEMPLE.pathTo + 0.5, step = 0.8, half = 1.35;
  const xAt = (z) => (z > TEMPLE.pathFrom ? 0 : pathX(z));
  const pos = [], idx = [];
  let n = 0;
  for (let z = from; z >= to - 1e-6; z -= step, n++) {
    const x = xAt(z), dx = (xAt(z - 0.1) - x) / 0.1; // slope: widen the ribbon square to its direction
    const k = 1 / Math.hypot(1, dx);
    pos.push(x - half * k, 0.036, z - half * k * dx, x + half * k, 0.036, z + half * k * dx);
    if (n) idx.push((n - 1) * 2, (n - 1) * 2 + 1, n * 2, (n - 1) * 2 + 1, n * 2 + 1, n * 2);
  }
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strip.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  strip.setIndex(idx);
  const ribbon = add(g, strip, m.path, 0, 0, 0, { cast: false });
  ribbon.receiveShadow = true;
  // cobbles along both sides, a few flowers and bushes, and woods close on either hand
  for (let z = TEMPLE.pathFrom - 0.6; z > TEMPLE.pathTo; z -= 1.15) {
    const x = xAt(z);
    for (const s of [-1, 1]) {
      const c = add(g, new THREE.DodecahedronGeometry(0.2 + r() * 0.1, 0), m.pebble, x + s * (half + 0.15 + r() * 0.15), 0.06, z);
      c.scale.y = 0.45;
      c.rotation.y = r() * 3;
    }
  }
  let side = 1, i = 0;
  for (let z = TEMPLE.pathFrom - 3; z > TEMPLE.pathTo + 2; z -= 4.5, side = -side, i++) {
    const x = xAt(z);
    if (i % 2 === 0) lanternPost(g, x + side * 2.2, z, 2.0);
    else flowers(g, x + side * 2.8, z, 1.6, 1.2, r, 14);
    const t = x - side * (4.6 + r() * 1.6), tz = z + (r() - 0.5) * 2;
    if (r() < 0.55) tree(g, t, tz, 0.95 + r() * 0.5, r, 2);
    else pine(g, t, tz, 1.1 + r() * 0.6, r, 2);
    if (r() < 0.6) (r() < 0.5 ? tree : pine)(g, x + side * (5.5 + r() * 2), z + 2, 1 + r() * 0.6, r, 2);
    bush(g, x - side * 2.6, z - 1.5, 0.8 + r() * 0.4);
  }
  // three wide clay steps up to the gate: the climb's last rise
  for (let k = 0; k < 3; k++) box(g, 7 - k * 0.4, 0.12 + k * 0.08, 1.1, m.plinthDark, 0, 0.06 + k * 0.04, TEMPLE.pathTo + 2.6 - k * 1.1, { cast: false });

  // ---------- the courtyard ----------
  const C = TEMPLE.court;
  const pave = ground(g, C.w, C.d, m.court, C.x, C.z, 0.03);
  pave.receiveShadow = true;
  for (const [x, z, w, d] of [[C.x, C.z + C.d / 2, C.w, 0.3], [C.x - C.w / 2, C.z, 0.3, C.d], [C.x + C.w / 2, C.z, 0.3, C.d]]) {
    if (d === 0.3) { // the front curb, open at the gate
      for (const s of [-1, 1]) box(g, (w - 5) / 2, 0.16, d, mat.curb, x + s * ((w - 5) / 4 + 2.5), 0.08, z);
    } else box(g, w, 0.16, d, mat.curb, x, 0.08, z);
  }
  for (let k = 0; k < 14; k++) { // hedges round the sides
    const s = k % 2 ? 1 : -1, z = C.z - C.d / 2 + 2 + Math.floor(k / 2) * 4.2;
    bush(g, C.x + s * (C.w / 2 + 1.2), z, 1.4 + r() * 0.4);
  }

  // ---------- the gate ----------
  const G = TEMPLE.gate;
  for (const s of [-1, 1]) {
    cyl(g, 0.32, 0.38, 4.6, m.red, G.x + s * 2.7, 2.3, G.z, 14);
    cyl(g, 0.55, 0.6, 0.4, m.plinth, G.x + s * 2.7, 0.2, G.z, 14);
    colliders.push({ x: G.x + s * 2.7, z: G.z, r: 0.6 });
  }
  box(g, 7.2, 0.4, 0.55, m.red, G.x, 3.7, G.z);
  box(g, 1.8, 0.7, 0.12, m.gold, G.x, 4.2, G.z + 0.3);
  roof(g, G.x, 4.55, G.z, 8.6, 2.2, 1.0);
  eaveLantern(g, G.x - 1.6, 3.1, G.z + 0.1, 0.8);
  eaveLantern(g, G.x + 1.6, 3.1, G.z + 0.1, 0.8);

  // ---------- the hall: three clay plinths, red columns, paper screens, three roofs ----------
  const H = TEMPLE.hall;
  const front = H.z + H.d / 2;
  for (let k = 0; k < 3; k++) box(g, H.w + 3 - k * 1.5, 0.5, H.d + 3 - k * 1.5, k % 2 ? m.plinthDark : m.plinth, H.x, 0.25 + k * 0.5, H.z);
  for (let k = 0; k < 5; k++) box(g, 5, 0.3 * (k + 1), 0.6, m.plinth, H.x, 0.15 * (k + 1), front + 4.2 - k * 0.55, { cast: false }); // front stairs
  const top = 1.5, colH = 4.6;
  const colXs = [-7.2, -4.3, -1.6, 1.6, 4.3, 7.2];
  for (const cx of colXs) for (const cz of [front - 0.6, H.z - H.d / 2 + 0.6]) {
    cyl(g, 0.3, 0.34, colH, m.red, H.x + cx, top + colH / 2, cz, 12);
    cyl(g, 0.45, 0.45, 0.22, m.plinth, H.x + cx, top + 0.11, cz, 12);
  }
  for (const cx of [-8.2, 8.2]) for (const cz of [H.z - 2, H.z + 2]) cyl(g, 0.3, 0.34, colH, m.red, H.x + cx, top + colH / 2, cz, 12);
  // the inner hall: walls you can go inside. Their low parts stay; the rest (and the roofs) lift off while you're in.
  const up = new THREE.Group();
  up.userData.dynamic = true; // not merged with the block: src/places/temple.js lifts it
  g.add(up);
  hallParts.upper = up;
  const R = TEMPLE.room, low = 1.1, wallH = 4.4, t = 0.3;
  const bz = R.z - R.d / 2 - t / 2, fz = R.z + R.d / 2 + t / 2, sxw = R.w / 2 + t / 2;
  box(g, R.w + 2 * t, low, t, m.plaster, H.x, top + low / 2, bz); // back
  box(up, R.w + 2 * t, wallH - low, t, m.plaster, H.x, top + low + (wallH - low) / 2, bz);
  for (const s of [-1, 1]) {
    box(g, t, low, R.d + 2 * t, m.plaster, H.x + s * sxw, top + low / 2, R.z);
    box(up, t, wallH - low, R.d + 2 * t, m.plaster, H.x + s * sxw, top + low + (wallH - low) / 2, R.z);
    const seg = R.w / 2 - R.door; // the front, either side of the door
    box(g, seg + t, 0.35, t, m.plaster, H.x + s * (R.door + (seg + t) / 2), top + 0.175, fz);
    box(up, seg + t, wallH - 0.35, t, m.plaster, H.x + s * (R.door + (seg + t) / 2), top + 0.35 + (wallH - 0.35) / 2, fz);
    add(up, new THREE.BoxGeometry(0.1, 2.4, 4), m.paper, H.x + s * (sxw + 0.17), top + 2.4, R.z, { cast: false }); // side windows
  }
  box(up, R.door * 2 + 0.2, wallH - 3.6, t, m.plaster, H.x, top + 3.6 + (wallH - 3.6) / 2, fz); // over the door
  for (const [sx, w] of [[-4.6, 2.6], [4.6, 2.6]]) { // paper screens either side of the door (the doors themselves slide: src/places/temple.js)
    add(up, new THREE.BoxGeometry(w, 2.8, 0.1), m.paper, H.x + sx, top + 2.0, fz + 0.2, { cast: false });
    box(up, w + 0.25, 0.18, 0.2, m.redDark, H.x + sx, top + 3.45, fz + 0.22);
  }
  box(up, R.door * 2 + 0.4, 0.2, 0.22, m.redDark, H.x, top + 3.7, fz + 0.2); // the door's lintel
  // inside: a warm felt floor, a raised dais at the back, lanterns hanging, cushions facing the screen
  const inside = ground(g, R.w, R.d, craft('felt', '#c98f5e', { tile: 1.6 }), R.x, R.z, top + 0.02);
  inside.receiveShadow = true;
  const D = TEMPLE.dais;
  box(g, D.w, D.h, D.d, m.redDark, D.x, top + D.h / 2, D.z);
  box(g, D.w + 0.3, 0.08, D.d + 0.2, m.roofTrim, D.x, top + D.h + 0.02, D.z, { cast: false });
  box(g, 3.2, 0.06, 0.8, craft('felt', '#5a7fa8'), D.x, top + 0.04, D.z + D.d / 2 + 0.6, { cast: false }); // a runner up to the dais
  for (const s of [-1, 1]) { // tall candle-stands either side of the dais
    cyl(g, 0.08, 0.12, 1.3, m.bronze, D.x + s * 4.4, top + 0.65, D.z + 0.3, 8);
    const fl = ball(g, 0.16, m.ember, D.x + s * 4.4, top + 1.42, D.z + 0.3, 1, { cast: false });
    fl.scale.y = 1.5;
  }
  for (const [lx, lz] of [[-3.6, -110.2], [0, -110.8], [3.6, -110.2], [-2, -113], [2, -113]]) eaveLantern(g, H.x + lx, top + 3.2, lz, 0.8);
  for (let k = 0; k < TEMPLE.seats - TEMPLE.cushions; k++) {
    const c = cushionAt(TEMPLE.cushions + k);
    const cu = add(g, new THREE.CylinderGeometry(0.5, 0.55, 0.22, 14), m.cushion[(k * 2 + 1) % 6], c.x, top + 0.12, c.z);
    cu.scale.z = 0.85;
    ball(g, 0.06, m.gold, c.x, top + 0.25, c.z, 0);
  }
  addLamp(R.x, top + 2.6, R.z, '#ffbf70', 9, 'lamp');
  box(up, H.w - 0.2, 0.55, H.d - 0.4, m.red, H.x, top + colH + 0.25, H.z); // beam
  box(up, H.w + 0.4, 0.35, H.d + 0.4, mat.wood, H.x, top + colH + 0.7, H.z); // brackets
  roof(up, H.x, top + colH + 0.85, H.z, H.w + 7, H.d + 6, 3.4);
  // second storey
  const y2 = top + colH + 2.4;
  box(up, 10, 2.8, 6.4, m.plaster, H.x, y2 + 1.4, H.z);
  for (const sx of [-3, 0, 3]) add(up, new THREE.BoxGeometry(2, 1.6, 0.1), m.paper, H.x + sx, y2 + 1.5, H.z + 3.22, { cast: false });
  for (const sx of [-5, 5]) for (const sz of [-3.2, 3.2]) cyl(up, 0.24, 0.24, 2.8, m.red, H.x + sx, y2 + 1.4, H.z + sz, 10);
  box(up, 11, 0.3, 7.4, mat.wood, H.x, y2 + 2.95, H.z);
  roof(up, H.x, y2 + 3.05, H.z, 15.5, 11, 2.8);
  // third storey and the spire
  const y3 = y2 + 4.3;
  box(up, 5.6, 2.1, 4.2, m.plaster, H.x, y3 + 1.05, H.z);
  add(up, new THREE.BoxGeometry(2.4, 1.2, 0.1), m.paper, H.x, y3 + 1.1, H.z + 2.12, { cast: false });
  box(up, 6.2, 0.26, 4.8, mat.wood, H.x, y3 + 2.2, H.z);
  roof(up, H.x, y3 + 2.3, H.z, 9.5, 7.2, 2.6);
  cyl(up, 0.1, 0.14, 3, m.bronze, H.x, y3 + 6.1, H.z, 8);
  for (let k = 0; k < 4; k++) ball(up, 0.42 - k * 0.07, m.gold, H.x, y3 + 5.2 + k * 0.6, H.z, 1);
  mergeStatic(up); // a few draws, still: it only ever moves as one
  // eave lanterns along the front and at the corners
  for (const ex of [-9.5, -5.5, 5.5, 9.5]) eaveLantern(g, H.x + ex, top + colH - 0.2, front + 1.6);
  addLamp(H.x, top + 2, front + 2, '#ffbf70', 12, 'lamp');
  addLamp(H.x - 7, top + 2, front + 1.5, '#ffbf70', 8, 'lamp');
  addLamp(H.x + 7, top + 2, front + 1.5, '#ffbf70', 8, 'lamp');
  // what stops you: the columns, the room's walls (but not its door) and the dais
  for (const cx of colXs) for (const cz of [front - 0.6, H.z - H.d / 2 + 0.6]) colliders.push({ x: H.x + cx, z: cz, r: 0.35 });
  for (const cx of [-8.2, 8.2]) for (const cz of [H.z - 2, H.z + 2]) colliders.push({ x: H.x + cx, z: cz, r: 0.35 });
  const post = (x, z) => colliders.push({ x, z, r: 0.12 });
  for (let x = -R.w / 2 - 0.15; x <= R.w / 2 + 0.16; x += 0.5) {
    post(H.x + x, bz);
    if (Math.abs(x) > R.door + 0.1) post(H.x + x, fz);
  }
  for (let z = -R.d / 2 - 0.15; z <= R.d / 2 + 0.16; z += 0.5) for (const s of [-1, 1]) post(H.x + s * sxw, R.z + z);
  for (let x = -D.w / 2 + 0.6; x <= D.w / 2 - 0.5; x += 1) colliders.push({ x: D.x + x, z: D.z, r: 0.62 });

  // ---------- the bell's pavilion (the bell itself hangs in src/places/temple.js) ----------
  const B = TEMPLE.bell;
  box(g, 4.4, 0.3, 4.4, m.plinth, B.x, 0.15, B.z);
  for (const sx of [-1.7, 1.7]) for (const sz of [-1.7, 1.7]) cyl(g, 0.16, 0.18, 4.1, m.red, B.x + sx, 2.15, B.z + sz, 10);
  box(g, 4, 0.3, 0.3, m.red, B.x, 4.1, B.z);
  roof(g, B.x, 4.25, B.z, 5.6, 5.6, 1.8);
  colliders.push({ x: B.x, z: B.z, r: 1.6 });

  // ---------- the lantern stand ----------
  const L = TEMPLE.stand;
  box(g, 2.6, 0.9, 1.3, m.redDark, L.x, 0.45, L.z);
  box(g, 2.9, 0.12, 1.5, mat.wood, L.x, 0.95, L.z);
  ['#f6e3bd', '#f5c9a8', '#f8ddb0', '#f0d2c8', '#fbe8c2'].forEach((c, k) => {
    const ln = add(g, new THREE.CylinderGeometry(0.2, 0.17, 0.4, 10), craft('paper', c), L.x - 0.9 + k * 0.45, 1.22, L.z + (k % 2 ? 0.2 : -0.15));
    ln.rotation.z = (k - 2) * 0.06;
  });
  sign(g, L.x - 1.9, L.z + 0.5, 0.5, 'Lanterns', 'release one · 5 coins', { bg: '#8e3a33', fg: '#ffe9b8' });
  colliders.push({ x: L.x, z: L.z, r: 1.5 });

  // ---------- the glowing bowl and its cushions ----------
  const W = TEMPLE.bowl;
  const bowl = [[0, 0], [0.7, 0], [1.05, 0.35], [1.15, 0.7], [1.0, 0.72], [0.85, 0.45], [0, 0.4]].map(([a, b]) => new THREE.Vector2(a, b));
  add(g, new THREE.LatheGeometry(bowl, 20), m.bronze, W.x, 0, W.z);
  const em = add(g, new THREE.CircleGeometry(0.95, 20), m.ember, W.x, 0.62, W.z, { cast: false });
  em.rotation.x = -Math.PI / 2;
  colliders.push({ x: W.x, z: W.z, r: 1.2 });
  for (let k = 0; k < TEMPLE.cushions; k++) {
    const c = cushionAt(k);
    const cu = add(g, new THREE.CylinderGeometry(0.5, 0.55, 0.22, 14), m.cushion[k], c.x, 0.12, c.z);
    cu.scale.z = 0.85;
    ball(g, 0.06, m.gold, c.x, 0.25, c.z, 0);
  }

  // ---------- lanterns round the courtyard, blossom trees by the hall, a hill and woods behind ----------
  for (const [x, z] of [[-13, -89], [13, -89], [-13, -100], [13, -100], [-6, -89.5], [6, -89.5]]) { lanternPost(g, x, z); colliders.push({ x, z, r: 0.3 }); }
  for (const s of [-1, 1]) {
    const bt = group(g, s * 12.5, -111, r() * 6);
    cyl(bt, 0.18, 0.24, 2.6, mat.trunk, 0, 1.3, 0, 8);
    for (let k = 0; k < 4; k++) {
      const b = ball(bt, 1.3 + r() * 0.5, m.blossom, (r() - 0.5) * 2.2, 3 + r() * 1.1, (r() - 0.5) * 2.2, 2);
      b.scale.y = 0.85;
    }
    colliders.push({ x: s * 12.5, z: -111, r: 0.6 });
  }
  const hill = ball(g, 1, craft('felt', '#5d8c48', { tile: 3 }), 0, -2, -138, 3);
  hill.scale.set(34, 11, 16);
  for (let k = 0; k < 16; k++) {
    const a = (k / 15) * Math.PI, x = Math.cos(a) * (28 + r() * 8), z = -124 - Math.sin(a) * (8 + r() * 10);
    pine(g, x, z, 1.8 + r() * 1.2, r, 2);
  }
  return g;
}
