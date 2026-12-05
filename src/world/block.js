// Builds the block's meshes from the layout. Day 1: the land, the plaza and the wild around it.
import * as THREE from 'three';
import { rng } from './textures.js';
import { CELL, HALF, SPACES, center, plots, tiers } from './layout.js';
import {
  makeMaterials, mat, box, cyl, ground, tree, pine, bush, rock, flowers, bench, lampPost, sign, planter,
  fountain, storefront, fortuneTent, newsKiosk, mergeStatic,
} from './props.js';

export function buildBlock(scene) {
  makeMaterials(CELL);
  const root = new THREE.Group();
  scene.add(root);
  const r = rng(7);
  const colliders = [];
  const S = CELL - 0.4; // ground tile size, leaving room for curbs
  const gap = 4; // openings between spaces

  ground(root, 1400, 1400, mat.meadow, 0, 0, 0);

  for (const sp of SPACES) {
    const [cx, cz] = center(sp);
    ground(root, S, S, sp.kind === 'plaza' ? mat.pavers : mat.grass, cx, cz);
    // curbs on all four sides; an opening toward every neighbour inside the block
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const inside = Math.abs(sp.gx + dx) <= 1 && Math.abs(sp.gz + dz) <= 1;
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

  // ---- plots: empty land waiting for someone, a few trees in the far corner ----
  for (const p of plots()) {
    const [cx, cz] = center(p);
    sign(root, cx - p.gx * 3.2, cz - p.gz * 3.2 + 0.0, 0, `Plot ${p.n}`, 'free land');
    const ox = cx + p.gx * 11, oz = cz + p.gz * 11;
    tree(root, ox, oz, 1.2, r);
    tree(root, ox - p.gx * 4, oz + p.gz * 1.5, 0.9, r);
    bush(root, ox + p.gx * 1.5, oz - p.gz * 4.5, 1.3);
    rock(root, ox - p.gx * 2, oz - p.gz * 2.5, 1.4, r);
  }

  // ---- shared edges: a little life on each, away from the paths ----
  for (const sp of SPACES.filter((s) => s.kind === 'edge')) {
    const [cx, cz] = center(sp);
    for (const [qx, qz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = cx + qx * 9.5, z = cz + qz * 9.5;
      if (r() < 0.7) tree(root, x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 0.9 + r() * 0.4, r);
      if (r() < 0.6) flowers(root, cx + qx * 5.5, cz + qz * 4.5, 2.6, 1.1, r, 30);
    }
    bench(root, cx + 3.2, cz + 3.2, Math.PI);
  }

  // ---- the plaza ----
  const fx = fountain(root, 0, 0, 1.8);
  colliders.push({ x: 0, z: 0, r: 4.4 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    bench(root, Math.cos(a) * 7.5, Math.sin(a) * 7.5, -a - Math.PI / 2);
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    lampPost(root, Math.cos(a) * 10.5, Math.sin(a) * 10.5);
  }
  for (const [x, z] of [[-13, 13], [13, 13], [-13, -13]]) { planter(root, x, z, r); colliders.push({ x, z, r: 1.1 }); }
  storefront(root, -9.5, -10.5, Math.PI / 4);
  colliders.push({ x: -9.5, z: -10.5, r: 2.8 });
  const tent = fortuneTent(root, 10, -10, -Math.PI / 4);
  colliders.push({ x: 10, z: -10, r: 2.4 });
  newsKiosk(root, 11.5, 10, -Math.PI / 2 - Math.PI / 4);
  colliders.push({ x: 11.5, z: 10, r: 1.6 });

  // ---- expansion tiers around every plot: stakes, a rope, a price sign ----
  for (const p of plots()) {
    for (const t of tiers(p)) {
      const o = t.outer;
      const lines = [
        [[p.gx * (CELL / 2), p.gz * o], [p.gx * o, p.gz * o]],
        [[p.gx * o, p.gz * (CELL / 2)], [p.gx * o, p.gz * o]],
      ];
      for (const [[x0, z0], [x1, z1]] of lines) {
        const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 4));
        for (let i = 0; i <= n; i++) cyl(root, 0.05, 0.06, 0.7, mat.woodDark, x0 + ((x1 - x0) * i) / n, 0.35, z0 + ((z1 - z0) * i) / n, 6);
        const rope = box(root, Math.abs(x1 - x0) || 0.04, 0.04, Math.abs(z1 - z0) || 0.04, mat.rope, (x0 + x1) / 2, 0.62, (z0 + z1) / 2, { receive: false });
        void rope;
      }
      const m = (t.inner + t.outer) / 2;
      sign(root, p.gx * m, p.gz * (CELL / 2 + 3 + t.n * 1.5), 0, `Tier ${t.n}`, `${t.price} coins`, { bg: '#fff6e6' });
      void m;
    }
  }

  // ---- the wild: woods and rocks beyond the block, thinner on the land plots can grow into ----
  const grow = HALF + 36 + 4;
  for (let i = 0; i < 900; i++) {
    const x = (r() - 0.5) * 560, z = (r() - 0.5) * 560;
    const ax = Math.abs(x), az = Math.abs(z);
    if (ax < HALF + 2 && az < HALF + 2) continue;
    const inGrowth = ax < grow && az < grow;
    if (inGrowth && r() > 0.12) continue;
    const roll = r();
    if (roll < 0.55) tree(root, x, z, 0.9 + r() * 0.9, r, 1);
    else if (roll < 0.88) pine(root, x, z, 1 + r() * 1.2, r);
    else rock(root, x, z, 1.5 + r() * 2.5, r);
  }

  mergeStatic(root);
  return { root, fountain: fx, colliders, tent };
}
