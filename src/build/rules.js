// Who may build where. Shared by the page (so a piece simply won't drop) and the server (so it's true).
//   your plot      only you
//   a shared edge  only its two neighbors; each piece belongs to whoever placed it
//   the plaza      nobody
//   your tiers     only you, once opened
//   a store        only its renter, until the rent runs out (a shop or big store at the market hall:
//                  world.stores is the hall's units, kept by server/shops.js and src/places/shops.js)
import { BUILD, BLOCK } from '../config.js';
import { CELL, HALF, spaceAt } from '../world/layout.js';
import { PIECES } from './catalog.js';
import { axis, cellMid, openingsOf, wallEnds, wallHeight } from './model.js';
import { storeAt } from '../places/pic-rules.js';

/** What kind of land a point is on: plot, edge, plaza, tier, store, or null (the wild). */
export function zoneAt(x, z) {
  const st = storeAt(x, z);
  if (st >= 0) return { kind: 'store', n: st };
  const s = spaceAt(x, z);
  if (s) {
    if (s.kind === 'plot') return { kind: 'plot', plot: s.id };
    if (s.kind === 'edge') return { kind: 'edge', plots: s.plots.map((n) => `p${n}`) };
    return { kind: 'plaza' };
  }
  // tiers: L-shaped strips on a plot's two outer sides
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax < CELL / 2 || az < CELL / 2) return null;
  const far = Math.max(ax, az);
  let inner = HALF;
  for (let i = 0; i < BLOCK.tiers.length; i++) {
    const outer = inner + BLOCK.tiers[i];
    if (far > inner && far <= outer) {
      const gx = Math.sign(x), gz = Math.sign(z);
      const n = gx < 0 ? (gz < 0 ? 1 : 4) : gz < 0 ? 2 : 3;
      return { kind: 'tier', plot: `p${n}`, n: i + 1 };
    }
    inner = outer;
  }
  return null;
}

export function canBuildAt(world, pid, x, z) {
  if (!pid) return false;
  const zn = zoneAt(x, z);
  if (!zn) return false;
  if (zn.kind === 'plot') return world.plots[zn.plot]?.owner === pid;
  if (zn.kind === 'edge') return zn.plots.some((p) => world.plots[p]?.owner === pid);
  if (zn.kind === 'store') {
    const u = world.stores?.[zn.n];
    return !!u && u.owner === pid && u.until > Date.now();
  }
  if (zn.kind === 'tier') {
    const pl = world.plots[zn.plot];
    return pl?.owner === pid && !!pl.tiers?.[zn.n - 1];
  }
  return false;
}

/** Points that must all be on land you can build on: the footprint's corners and middle. */
export function footprint(world, p) {
  const def = PIECES[p.type];
  if (def.kind === 'wall') {
    const [ax, az, bx, bz] = wallEnds(p);
    const k = 0.02 / Math.max(p.len, 0.1);
    return [[ax + (bx - ax) * k, az + (bz - az) * k], [bx - (bx - ax) * k, bz - (bz - az) * k], [p.x, p.z]];
  }
  // a topper up on what holds it (a tower top, a water tower on a roof) only needs its middle on your land
  if (def.on && (p.y > 0 || p.lv > 0)) return [[p.x, p.z]];
  const s = p.s || 1;
  const hw = Math.max(0.05, (def.size[0] * s) / 2 - 0.05), hd = Math.max(0.05, (def.size[1] * s) / 2 - 0.05);
  if (def.round) { // a circle: eight points round it, not the corners of the square it sits in
    const out = [[p.x, p.z]];
    for (let i = 0; i < 8; i++) out.push([p.x + Math.cos((i * Math.PI) / 4) * hw, p.z + Math.sin((i * Math.PI) / 4) * hw]);
    return out;
  }
  const [ux, uz] = axis(p.r);
  const vx = -uz, vz = ux; // local +z
  const pts = [[p.x, p.z]];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push([p.x + ux * a * hw + vx * b * hd, p.z + uz * a * hw + vz * b * hd]);
  return pts;
}

/** Can `pid` change or remove this existing piece? */
export function canEdit(world, pid, p) {
  if (!pid || !p) return false;
  if (p.owner === pid) return true;
  if (p.owner) return false;
  // pieces nobody placed (a plot's first trees) belong to whoever can build where they stand
  return canBuildAt(world, pid, p.x, p.z);
}

/** Can `pid` put this piece (new, moved or changed) where it says? */
export function canPlace(world, pid, p) {
  const def = PIECES[p.type];
  if (!def) return false;
  if (def.kind === 'opening') {
    const w = world.pieces.get(p.wall);
    if (!w || PIECES[w.type].kind !== 'wall' || !canEdit(world, pid, w)) return false;
    return openingFits(world, w, p);
  }
  return footprint(world, p).every(([x, z]) => canBuildAt(world, pid, x, z));
}

/** A door or window fits if it stays inside its wall and clear of the others on it. */
export function openingFits(world, wall, o) {
  const w = PIECES[o.type].size[0];
  if (PIECES[o.type].hole[1] > wallHeight(wall) + 0.01) return false; // no doors in a parapet
  if (Math.abs(o.t) + w / 2 > wall.len / 2 - 0.04) return false;
  for (const other of openingsOf(world, wall.id)) {
    if (other.id === o.id) continue;
    if (Math.abs(other.t - o.t) < (w + PIECES[other.type].size[0]) / 2 + 0.04) return false;
  }
  return true;
}

export function canPaint(world, pid, ix, iz) {
  return canBuildAt(world, pid, cellMid(ix), cellMid(iz));
}

export const snap = (v, step = BUILD.grid) => Math.round(v / step) * step;
