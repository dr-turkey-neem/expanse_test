// What people bump into: walls and the bigger pieces on the ground storey. Doors and open
// doorways let them through; rugs, flowers, banners and other soft or small things don't stop
// anyone (PIECES[type].solid). A tap behind a wall finds its way round through a door, on a
// small grid near you; with no way in, you walk as close as you can get.
//
// Cheap on purpose: only ground-storey pieces count (nobody walks upstairs yet), they're kept
// in 4 m bins rebuilt only when something is built, and each person checks the one bin they
// stand in. Upstairs walls of a 12-storey tower cost nothing here.
import { BUILD } from '../config.js';
import { PIECES, WALL_MATS } from './catalog.js';
import { axis } from './model.js';

export const BODY = 0.28; // how round a person is (m)
const BIN = 4;
const PAD = BODY + 0.25; // items reach into every bin this close to them
const GRID = 0.25; // path grid (m); a 1 m door always has a row of cells through it
const CLEAR = BODY * 0.85; // the path keeps this far from things (the bump itself slides the rest)
const MAX_SIDE = 180; // path grid cells per side at most (coarser cells for very long walks)

export function createSolid(world) {
  let dirty = true;
  let bins = new Map();
  const key = (bx, bz) => bx * 65536 + bz;

  function put(it, x0, z0, x1, z1) {
    for (let bx = Math.floor((x0 - PAD) / BIN); bx <= Math.floor((x1 + PAD) / BIN); bx++)
      for (let bz = Math.floor((z0 - PAD) / BIN); bz <= Math.floor((z1 + PAD) / BIN); bz++) {
        const k = key(bx, bz);
        let list = bins.get(k);
        if (!list) bins.set(k, (list = []));
        list.push(it);
      }
  }
  function seg(ax, az, bx, bz, h) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-3) return;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    put({ t: 0, ax, az, bx, bz, ux, uz, nx: -uz, nz: ux, len, h }, Math.min(ax, bx) - h, Math.min(az, bz) - h, Math.max(ax, bx) + h, Math.max(az, bz) + h);
  }
  function circle(x, z, r) { put({ t: 2, x, z, r }, x - r, z - r, x + r, z + r); }
  function box(x, z, r, hw, hd) {
    const [ux, uz] = axis(r), e = Math.hypot(hw, hd);
    put({ t: 1, x, z, ux, uz, hw, hd }, x - e, z - e, x + e, z + e);
  }

  function rebuild() {
    dirty = false;
    bins = new Map();
    // doorways: a door or gate (an opening down to the floor) leaves a gap you walk through
    const holes = new Map();
    for (const p of world.pieces.values()) {
      const d = PIECES[p.type];
      if (d?.kind !== 'opening' || d.hole[0] > 0.3) continue;
      if (!holes.has(p.wall)) holes.set(p.wall, []);
      holes.get(p.wall).push([p.t - d.size[0] / 2, p.t + d.size[0] / 2]);
    }
    for (const p of world.pieces.values()) {
      const d = PIECES[p.type];
      if (!d || p.lv || d.kind === 'opening') continue;
      if (d.kind === 'wall') {
        const h = (WALL_MATS[p.mat]?.thick || BUILD.wall.thick) / 2;
        const [ux, uz] = axis(p.r);
        let runs = [[-p.len / 2, p.len / 2]];
        for (const [a, b] of holes.get(p.id) || []) runs = runs.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([q, w]) => w - q > 0.02)));
        for (const [s, e] of runs) seg(p.x + ux * s, p.z + uz * s, p.x + ux * e, p.z + uz * e, h);
        continue;
      }
      if (d.solid === false || d.small || (p.y || 0) > 0.4) continue; // soft, small, or up on something
      const sc = p.s || 1;
      if (typeof d.solid === 'number') circle(p.x, p.z, d.solid * sc);
      else if (Array.isArray(d.solid)) {
        const [ux, uz] = axis(p.r);
        for (const [lx, lz, r] of d.solid) circle(p.x + (ux * lx - uz * lz) * sc, p.z + (uz * lx + ux * lz) * sc, r * sc);
      } else box(p.x, p.z, p.r, Math.max(0.05, (d.size[0] * sc) / 2 - 0.04), Math.max(0.05, (d.size[1] * sc) / 2 - 0.04));
    }
  }
  const near = (x, z) => {
    if (dirty) rebuild();
    return bins.get(key(Math.floor(x / BIN), Math.floor(z / BIN)));
  };

  /** Is a body of radius R at (x, z) inside something? */
  function blockedAt(x, z, R = BODY) {
    const list = near(x, z);
    if (!list) return false;
    for (const it of list) {
      if (it.t === 0) {
        const rx = x - it.ax, rz = z - it.az;
        const u = Math.max(0, Math.min(it.len, rx * it.ux + rz * it.uz));
        if (Math.hypot(rx - it.ux * u, rz - it.uz * u) < it.h + R) return true;
      } else if (it.t === 1) {
        const dx = x - it.x, dz = z - it.z;
        const lx = dx * it.ux + dz * it.uz, lz = -dx * it.uz + dz * it.ux;
        if (Math.hypot(Math.max(0, Math.abs(lx) - it.hw), Math.max(0, Math.abs(lz) - it.hd)) < R) return true;
      } else if (Math.hypot(x - it.x, z - it.z) < it.r + R) return true;
    }
    return false;
  }

  /**
   * Pushes `pos` (moved here from px, pz) out of anything it walked into. A wall is pushed back
   * to the side you came from, so a quick jog can't step through it. True if it pushed.
   */
  function resolve(pos, px, pz, R = BODY) {
    let pushed = false;
    for (let pass = 0; pass < 3; pass++) {
      const list = near(pos.x, pos.z);
      if (!list) return pushed;
      let any = false;
      for (const it of list) {
        const x = pos.x, z = pos.z;
        if (it.t === 0) {
          const rx = x - it.ax, rz = z - it.az, lim = it.h + R;
          const u = rx * it.ux + rz * it.uz;
          if (u >= 0 && u <= it.len) {
            const s = rx * it.nx + rz * it.nz;
            const sp = (px - it.ax) * it.nx + (pz - it.az) * it.nz;
            const side = sp > 1e-6 ? 1 : sp < -1e-6 ? -1 : s >= 0 ? 1 : -1;
            if (side * s < lim) { const m = side * lim - s; pos.x += it.nx * m; pos.z += it.nz * m; any = true; }
          } else {
            // round ends, so you slide round a wall's end and into a doorway
            const ex = u < 0 ? it.ax : it.bx, ez = u < 0 ? it.az : it.bz;
            const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz);
            if (d < lim && d > 1e-6) { pos.x = ex + (dx / d) * lim; pos.z = ez + (dz / d) * lim; any = true; }
          }
        } else if (it.t === 1) {
          const dx = x - it.x, dz = z - it.z;
          const lx = dx * it.ux + dz * it.uz, lz = -dx * it.uz + dz * it.ux;
          const cx = Math.max(-it.hw, Math.min(it.hw, lx)), cz = Math.max(-it.hd, Math.min(it.hd, lz));
          let ox = lx - cx, oz = lz - cz;
          const d = Math.hypot(ox, oz);
          if (d >= R) continue;
          if (d > 1e-6) { ox = (ox / d) * (R - d); oz = (oz / d) * (R - d); }
          else if (it.hw - Math.abs(lx) < it.hd - Math.abs(lz)) { ox = (Math.sign(lx) || 1) * (it.hw - Math.abs(lx) + R); oz = 0; }
          else { ox = 0; oz = (Math.sign(lz) || 1) * (it.hd - Math.abs(lz) + R); }
          pos.x += it.ux * ox - it.uz * oz;
          pos.z += it.uz * ox + it.ux * oz;
          any = true;
        } else {
          const dx = x - it.x, dz = z - it.z, d = Math.hypot(dx, dz), lim = it.r + R;
          if (d >= lim) continue;
          if (d > 1e-6) { pos.x = it.x + (dx / d) * lim; pos.z = it.z + (dz / d) * lim; }
          else pos.x = it.x + lim;
          any = true;
        }
      }
      if (!any) break;
      pushed = true;
    }
    return pushed;
  }

  /** Nothing in the way of a body walking straight from a to b? */
  function clear(ax, az, bx, bz, R = CLEAR) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    for (let i = 1; i <= n; i++) if (blockedAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, R)) return false;
    return true;
  }

  /**
   * A way from (fx, fz) to (tx, tz): corners to walk through, the last one where you end up
   * (the goal, or as close to it as you can get).
   */
  function route(fx, fz, tx, tz) {
    if (!blockedAt(tx, tz, CLEAR) && clear(fx, fz, tx, tz)) return [{ x: tx, z: tz }];
    const m = 8;
    const x0 = Math.min(fx, tx) - m, z0 = Math.min(fz, tz) - m;
    const c = Math.max(GRID, (Math.max(Math.abs(tx - fx), Math.abs(tz - fz)) + 2 * m) / MAX_SIDE);
    const nx = Math.ceil((Math.abs(tx - fx) + 2 * m) / c), nz = Math.ceil((Math.abs(tz - fz) + 2 * m) / c), N = nx * nz;
    const cellOf = (x, z) => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / c))) + Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / c))) * nx;
    const cx = (i) => x0 + ((i % nx) + 0.5) * c, cz = (i) => z0 + (Math.floor(i / nx) + 0.5) * c;
    const state = new Uint8Array(N); // 0 not looked at, 1 free, 2 blocked
    // right by where you stand the grid is less fussy: pressed into a corner, you can still back out of it
    const free = (i) => (state[i] ||= blockedAt(cx(i), cz(i), Math.hypot(cx(i) - fx, cz(i) - fz) < 0.6 ? 0.1 : CLEAR) ? 2 : 1) === 1;
    const s = cellOf(fx, fz), g = cellOf(tx, tz);
    state[s] = 1;
    const cost = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const h = (i) => Math.hypot(cx(i) - tx, cz(i) - tz);
    const heap = [];
    const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let b = k; if (l < heap.length && heap[l][0] < heap[b][0]) b = l; if (r < heap.length && heap[r][0] < heap[b][0]) b = r; if (b === k) break; [heap[b], heap[k]] = [heap[k], heap[b]]; k = b; } } return top; };
    cost[s] = 0;
    push(h(s), s);
    let best = s, bestH = h(s), steps = 0;
    while (heap.length && steps++ < 60000) {
      const [, i] = pop();
      if (done[i]) continue;
      done[i] = 1;
      const hi = h(i);
      if (hi < bestH - 1e-6) { best = i; bestH = hi; }
      if (i === g) break;
      const ix = i % nx, iz = Math.floor(i / nx);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const jx = ix + dx, jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
        const j = jx + jz * nx;
        if (done[j] || !free(j)) continue;
        if (dx && dz && (!free(ix + dx + iz * nx) || !free(ix + jz * nx))) continue; // no cutting corners
        const nc = cost[i] + (dx && dz ? Math.SQRT2 : 1);
        if (nc < cost[j]) { cost[j] = nc; from[j] = i; push(nc + h(j) / c, j); }
      }
    }
    const end = done[g] && free(g) ? g : best;
    const cells = [];
    for (let i = end; i !== -1; i = from[i]) cells.push(i);
    cells.reverse();
    const pts = cells.map((i) => ({ x: cx(i), z: cz(i) }));
    if (end === g && !blockedAt(tx, tz, CLEAR)) pts[pts.length - 1] = { x: tx, z: tz };
    // pull the string: keep only the corners you can't see past
    const out = [];
    let ax = fx, az = fz;
    for (let k = 0; k < pts.length;) {
      let j = k;
      while (j + 1 < pts.length && clear(ax, az, pts[j + 1].x, pts[j + 1].z)) j++;
      out.push(pts[j]);
      ax = pts[j].x; az = pts[j].z;
      k = j + 1;
    }
    return out.length ? out : [{ x: fx, z: fz }];
  }

  /** Sends `a` walking to `to` (a Vector3, moved to where it will really end up) round whatever's in the way. */
  function walk(a, to, again = false) {
    const pts = route(a.root.position.x, a.root.position.z, to.x, to.z);
    const V = to.constructor;
    a.path = pts.map((p) => new V(p.x, 0, p.z));
    a.target = a.wp = a.path[0];
    a.goal = a.path[a.path.length - 1];
    a.rerouted = again;
    a.stuckT = 0;
    to.x = a.goal.x;
    to.z = a.goal.z;
    return to;
  }

  /** After a step: out of walls, sliding along them, and never pushing at one for long. */
  function collide(a, px, pz, dt) {
    const p = a.root.position, bx = p.x, bz = p.z;
    if (a.target !== a.seen) { a.seen = a.target; if (a.target !== a.wp) a.rerouted = false; }
    if (!resolve(p, px, pz)) { a.stuckT = Math.max(0, (a.stuckT || 0) - dt); return; }
    // slide: lose only the part of your speed that went into the wall
    let nx = p.x - bx, nz = p.z - bz;
    const n = Math.hypot(nx, nz);
    if (n > 1e-6) {
      nx /= n; nz /= n;
      const vn = a.vel.x * nx + a.vel.z * nz;
      if (vn < 0) { a.vel.x -= nx * vn; a.vel.z -= nz * vn; }
    }
    if (!a.target) return;
    const moved = Math.hypot(p.x - px, p.z - pz);
    a.stuckT = (a.stuckT || 0) + (moved < a.maxSpeed * dt * 0.2 ? dt : -dt);
    if (a.stuckT < 0) a.stuckT = 0;
    if (a.stuckT < 0.45) return;
    a.stuckT = 0;
    const goal = a.goal && a.path ? a.goal : a.target;
    if (a.remote) {
      // someone else, drawn against a wall they're not against (they went round, or their world differs): catch up
      if (!blockedAt(goal.x, goal.z)) { p.x = goal.x; p.z = goal.z; a.vel.set(0, 0, 0); }
    } else if (!a.rerouted) walk(a, goal.clone(), true); // find a way round, once
    else { a.target = null; a.path = null; } // no way through: stop here, as close as you got
  }

  return { dirty() { dirty = true; }, blockedAt, resolve, route, walk, collide, BODY };
}
