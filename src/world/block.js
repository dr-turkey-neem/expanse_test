// Builds the block's meshes from the layout. Day 1: the land, the plaza and the wild around it.
import * as THREE from 'three';
import { rng } from './textures.js';
import { CELL, HALF, SPACES, center } from './layout.js';
import { PLAZA, plazaSdf, plazaNormal, plazaOutline } from './plaza.js';
import {
  makeMaterials, mat, add, box, cyl, ball, ground, tree, pine, bush, rock, flowers, buttonFlower, bench, lampPost, sign,
  fountain, storefront, fortuneTent, newsKiosk, mergeStatic, makeHalos,
} from './props.js';
import { buildTemple } from './temple.js';
import { templeClear } from './temple-plan.js';
import { craft } from './craft.js';

export function buildBlock(scene) {
  makeMaterials();
  const root = new THREE.Group();
  scene.add(root);
  const r = rng(7);
  const colliders = [];
  const S = CELL - 0.4; // ground tile size, leaving room for curbs
  const gap = 4; // openings between spaces

  ground(root, 1400, 1400, mat.meadow, 0, 0, 0);

  for (const sp of SPACES) {
    const [cx, cz] = center(sp);
    ground(root, S, S, sp.kind === 'plaza' || sp.kind === 'edge' ? mat.edgeGrass : mat.grass, cx, cz); // the plaza's paving is its own shape, below
    if (sp.kind === 'plaza') continue; // its curb follows the paving's edge
    // curbs on all four sides; an opening toward every neighbour inside the block (none toward the plaza: its paving reaches in)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (sp.gx + dx === 0 && sp.gz + dz === 0) continue;
      const inside = (Math.abs(sp.gx + dx) <= 1 && Math.abs(sp.gz + dz) <= 1) || (sp.id === 'e12' && dz === -1); // e12's north curb opens onto the temple path
      const ex = cx + (dx * CELL) / 2 - dx * 0.2, ez = cz + (dz * CELL) / 2 - dz * 0.2;
      const along = dx === 0; // curb runs along x
      if (inside) {
        const len = (S - gap) / 2;
        for (const s of [-1, 1]) {
          const off = s * (gap / 2 + len / 2);
          box(root, along ? len : 0.3, 0.14, along ? 0.3 : len, mat.curb, ex + (along ? off : 0), 0.07, ez + (along ? 0 : off));
        }
      } else {
        box(root, along ? S : 0.3, 0.14, along ? 0.3 : S, mat.curb, ex, 0.07, ez);
      }
    }
  }

  // ---- paths: along each shared edge (plot to plot) and from it to the plaza; into each plot ----
  const pathX = (len, x, z) => { const m = ground(root, len, 2.6, mat.cobbleX, x, z, 0.035); m.material = mat.cobbleX; };
  const pathZ = (len, x, z) => { const m = ground(root, 2.6, len, mat.cobbleZ, x, z, 0.035); m.material = mat.cobbleZ; };
  for (const sp of SPACES) {
    const [cx, cz] = center(sp);
    if (sp.kind === 'edge') {
      if (sp.gx === 0) { pathX(S, cx, cz); pathZ(CELL / 2, cx, cz - Math.sign(cz) * (CELL / 4)); }
      else { pathZ(S, cx, cz); pathX(CELL / 2, cx - Math.sign(cx) * (CELL / 4), cz); }
    } else if (sp.kind === 'plot') {
      pathX(CELL / 2, cx - (sp.gx * CELL) / 4, cz);
      pathZ(CELL / 2, cx, cz - (sp.gz * CELL) / 4);
    }
  }

  // ---- plots: their signs and first trees are built pieces now (src/build/), so owners can change them ----

  // ---- shared edges: a little life on each, away from the paths ----
  for (const sp of SPACES.filter((s) => s.kind === 'edge')) {
    const [cx, cz] = center(sp);
    for (const [qx, qz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = cx + qx * 9.5, z = cz + qz * 9.5;
      if (r() < 0.7) {
        let tx = x + (r() - 0.5) * 3, tz = z + (r() - 0.5) * 3;
        for (let k = 0; k < 8 && plazaSdf(tx, tz) < 2.4; k++) { const [nx, nz] = plazaNormal(tx, tz); tx += nx * 0.5; tz += nz * 0.5; } // clear of the plaza's bays
        tree(root, tx, tz, 0.9 + r() * 0.4, r);
      }
      if (r() < 0.6) flowers(root, cx + qx * 5.5, cz + qz * 4.5, 2.6, 1.1, r, 30);
    }
    bench(root, cx + 3.2, cz + 3.2, Math.PI);
  }

  // ---- the plaza: a soft cross of felt paving (src/world/plaza.js), a low terrace round the fountain,
  //      cobble patterns, stepping stones and three grass islands ----
  const cobble = craft('felt', '#c9a985', { tile: 1.1 }); // the darker felt of the patterns
  const edge = plazaOutline(256);
  const shape = new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x, -z)));
  const paving = add(root, new THREE.ShapeGeometry(shape), mat.pavers, 0, 0.05, 0, { cast: false });
  paving.rotation.x = -Math.PI / 2;
  // the curb follows the edge, open where the four paths come in
  const rim = plazaOutline(160);
  for (let i = 0; i < rim.length; i++) {
    const [ax, az] = rim[i], [bx, bz] = rim[(i + 1) % rim.length];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (Math.abs(mx) < 1.9 || Math.abs(mz) < 1.9) continue;
    const [nx, nz] = plazaNormal(mx, mz);
    const len = Math.hypot(bx - ax, bz - az) + 0.06;
    const c = add(root, new THREE.BoxGeometry(len, 0.14, 0.3), mat.curb, mx + nx * 0.12, 0.07, mz + nz * 0.12);
    c.rotation.y = -Math.atan2(bz - az, bx - ax);
  }
  // the low two-step terrace the fountain stands on
  const [t0, t1] = PLAZA.terrace;
  cyl(root, t1, t1 + 0.05, 0.1, cobble, 0, 0.06, 0, 64, { cast: false });
  cyl(root, t0, t0 + 0.05, 0.18, mat.stone, 0, 0.1, 0, 64, { cast: false });
  const fx = fountain(root, 0, 0, 1.8);
  colliders.push({ x: 0, z: 0, r: 4.4 });
  // a cobble band between the benches and the lamps
  const band = add(root, new THREE.RingGeometry(10.5, 11.3, 96), cobble, 0, 0.056, 0, { cast: false });
  band.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    bench(root, Math.cos(a) * PLAZA.benchR, Math.sin(a) * PLAZA.benchR, -a - Math.PI / 2);
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    lampPost(root, Math.cos(a) * PLAZA.lampR, Math.sin(a) * PLAZA.lampR);
  }
  // grass islands, each a clay rim with a tree, flowers and a bush or two
  for (const [k, is] of PLAZA.islands.entries()) {
    cyl(root, is.r, is.r + 0.08, 0.3, mat.stone, is.x, 0.15, is.z, 32);
    cyl(root, is.r - 0.16, is.r - 0.16, 0.34, mat.grass, is.x, 0.17, is.z, 32, { cast: false });
    tree(root, is.x + (r() - 0.5) * 0.4, is.z + (r() - 0.5) * 0.4, k === 0 ? 1.05 : 0.9, r);
    for (let i = 0; i < 18; i++) {
      const a = r() * Math.PI * 2, d = 0.7 + r() * (is.r - 1.1);
      buttonFlower(root, is.x + Math.cos(a) * d, is.z + Math.sin(a) * d, mat.flowerColors[Math.floor(r() * mat.flowerColors.length)], 0.62 + r() * 0.12, 0.2 + r() * 0.3);
    }
    for (let i = 0; i < 3; i++) { const a = r() * Math.PI * 2, d = 0.8 + r() * (is.r - 1.3); ball(root, 0.22, mat.leaf, is.x + Math.cos(a) * d, 0.46, is.z + Math.sin(a) * d, 2); }
    colliders.push({ x: is.x, z: is.z, r: is.r + 0.15 });
  }
  // stepping stones: a curving trail past the big island, and one across the east curve
  const stones = (x0, z0, x1, z1, bend, n) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = x0 + (x1 - x0) * t - (z1 - z0) * bend * Math.sin(t * Math.PI), z = z0 + (z1 - z0) * t + (x1 - x0) * bend * Math.sin(t * Math.PI);
      const st = cyl(root, 0.42 + r() * 0.1, 0.46 + r() * 0.1, 0.06, mat.stone, x, 0.07, z, 12, { cast: false });
      st.scale.z = 0.8 + r() * 0.25;
      st.rotation.y = r() * 3;
    }
  };
  stones(-5.6, 15.6, -13.2, 8, 0.18, 8);
  stones(16.6, 2.6, 12.6, -2.4, -0.25, 5);
  const shop = storefront(root, PLAZA.shop.x, PLAZA.shop.z, PLAZA.shop.rot);
  colliders.push({ x: PLAZA.shop.x, z: PLAZA.shop.z, r: 2.8 });
  const tent = fortuneTent(root, PLAZA.tent.x, PLAZA.tent.z, PLAZA.tent.rot);
  colliders.push({ x: PLAZA.tent.x, z: PLAZA.tent.z, r: 2.4 });
  newsKiosk(root, PLAZA.kiosk.x, PLAZA.kiosk.z, PLAZA.kiosk.rot);
  colliders.push({ x: PLAZA.kiosk.x, z: PLAZA.kiosk.z, r: 1.6 });

  // ---- expansion tiers: their stakes, rope and price signs are drawn by src/build/land.js, so a bought tier can unroll ----

  // ---- the wild: woods and rocks beyond the block, thinner on the land plots can grow into ----
  const grow = HALF + 36 + 4;
  const scrap = new THREE.Group(); // trees on the temple's path and grounds are made and dropped, so the rest of the woods stay as they were
  for (let i = 0; i < 900; i++) {
    const x = (r() - 0.5) * 560, z = (r() - 0.5) * 560;
    const ax = Math.abs(x), az = Math.abs(z);
    if (ax < HALF + 2 && az < HALF + 2) continue;
    const inGrowth = ax < grow && az < grow;
    if (inGrowth && r() > 0.12) continue;
    const roll = r(), into = templeClear(x, z) || (Math.abs(x) < 19 && z > 46 && z < 69) ? scrap : root; // nor in the market hall (src/places/shops.js)
    if (roll < 0.55) tree(into, x, z, 0.9 + r() * 0.9, r, 1);
    else if (roll < 0.88) pine(into, x, z, 1 + r() * 1.2, r);
    else rock(into, x, z, 1.5 + r() * 2.5, r);
  }

  // ---- the temple up the path north of the block (src/world/temple.js) ----
  buildTemple(root, colliders, rng(11));

  mergeStatic(root);
  const halos = makeHalos(root);
  return { root, fountain: fx, colliders, tent, shop, halos };
}
