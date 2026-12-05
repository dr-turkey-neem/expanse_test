// Rooms: land closed in by walls. A tap with a floor fills the room it lands in, and every
// room with a floor gets a roof. Doors and windows don't open a room; a gap in the walls does.
import { BUILD } from '../config.js';
import { PIECES } from './catalog.js';
import { cellMid, ck, wallEnds } from './model.js';

const BIN = 4; // meters

function wallIndex(world) {
  const bins = new Map();
  for (const p of world.pieces.values()) {
    if (PIECES[p.type]?.kind !== 'wall') continue;
    const s = wallEnds(p);
    const x0 = Math.floor((Math.min(s[0], s[2]) - 0.5) / BIN), x1 = Math.floor((Math.max(s[0], s[2]) + 0.5) / BIN);
    const z0 = Math.floor((Math.min(s[1], s[3]) - 0.5) / BIN), z1 = Math.floor((Math.max(s[1], s[3]) + 0.5) / BIN);
    for (let bx = x0; bx <= x1; bx++) for (let bz = z0; bz <= z1; bz++) {
      const k = `${bx},${bz}`;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(s);
    }
  }
  return bins;
}

const cross = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
function hits(s, x0, z0, x1, z1) {
  const d1 = cross(s[0], s[1], s[2], s[3], x0, z0), d2 = cross(s[0], s[1], s[2], s[3], x1, z1);
  const d3 = cross(x0, z0, x1, z1, s[0], s[1]), d4 = cross(x0, z0, x1, z1, s[2], s[3]);
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0);
}

function blockedFn(world) {
  const bins = wallIndex(world);
  return (ix, iz, jx, jz) => {
    const x0 = cellMid(ix), z0 = cellMid(iz), x1 = cellMid(jx), z1 = cellMid(jz);
    const list = bins.get(`${Math.floor((x0 + x1) / 2 / BIN)},${Math.floor((z0 + z1) / 2 / BIN)}`);
    return !!list && list.some((s) => hits(s, x0, z0, x1, z1));
  };
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The cells of the room around (ix, iz), or null if the walls don't close it in. */
export function roomAt(world, ix, iz, blocked = blockedFn(world)) {
  const seen = new Set([ck(ix, iz)]);
  const queue = [[ix, iz]];
  for (let i = 0; i < queue.length; i++) {
    if (seen.size > BUILD.roomMaxCells) return null;
    const [x, z] = queue[i];
    for (const [dx, dz] of N4) {
      const k = ck(x + dx, z + dz);
      if (seen.has(k) || blocked(x, z, x + dx, z + dz)) continue;
      seen.add(k);
      queue.push([x + dx, z + dz]);
    }
  }
  return seen;
}

/** Every closed room that has some floor in it. */
export function findRooms(world) {
  const blocked = blockedFn(world);
  const done = new Set();
  const rooms = [];
  for (const key of world.cells.f.keys()) {
    if (done.has(key)) continue;
    const [ix, iz] = key.split(',').map(Number);
    const cells = roomAt(world, ix, iz, blocked);
    if (cells) {
      for (const k of cells) done.add(k);
      let sx = 0, sz = 0;
      for (const k of cells) { const [a, b] = k.split(',').map(Number); sx += cellMid(a); sz += cellMid(b); }
      rooms.push({ cells, x: sx / cells.size, z: sz / cells.size, key: [...cells].sort().join(';') });
    } else {
      // open land: skip the floor connected to this one, so we don't search it again
      const q = [[ix, iz]];
      done.add(key);
      for (let i = 0; i < q.length; i++) {
        const [x, z] = q[i];
        for (const [dx, dz] of N4) {
          const k = ck(x + dx, z + dz);
          if (done.has(k) || !world.cells.f.has(k) || blocked(x, z, x + dx, z + dz)) continue;
          done.add(k);
          q.push([x + dx, z + dz]);
        }
      }
    }
  }
  return rooms;
}
