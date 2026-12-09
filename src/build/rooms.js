// Rooms: land closed in by walls, one storey at a time. On the ground a tap with a floor fills
// the room it lands in, and every room with a floor gets a roof. Upstairs, any closed room gets
// a floor by itself (the ceiling of the room below). A room only gets a roof when nothing is
// built on top of it, and its walls choose the roof (WALL_MATS.roof). Doors and windows don't
// open a room; a gap in the walls does.
import { BUILD } from '../config.js';
import { PIECES, WALL_MATS } from './catalog.js';
import { cellMid, ck, wallEnds } from './model.js';

const BIN = 4; // meters
const isWall = (p) => PIECES[p.type]?.kind === 'wall';

function wallIndex(world, lv) {
  const bins = new Map();
  for (const p of world.pieces.values()) {
    if (!isWall(p) || (p.lv || 0) !== lv) continue;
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

export function blockedFn(world, lv = 0) {
  const bins = wallIndex(world, lv);
  return (ix, iz, jx, jz) => {
    const x0 = cellMid(ix), z0 = cellMid(iz), x1 = cellMid(jx), z1 = cellMid(jz);
    const list = bins.get(`${Math.floor((x0 + x1) / 2 / BIN)},${Math.floor((z0 + z1) / 2 / BIN)}`);
    return !!list && list.some((s) => hits(s, x0, z0, x1, z1));
  };
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The cells of the room around (ix, iz) on the ground (or on `blocked`'s storey), or null if the walls don't close it in. */
export function roomAt(world, ix, iz, blocked = blockedFn(world, 0)) {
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

/** The two cells either side of a wall's middle. */
export function wallSides(p) {
  const nx = Math.sin(p.r) * 0.3, nz = Math.cos(p.r) * 0.3;
  return [
    ck(Math.floor((p.x + nx) / BUILD.cell), Math.floor((p.z + nz) / BUILD.cell)),
    ck(Math.floor((p.x - nx) / BUILD.cell), Math.floor((p.z - nz) / BUILD.cell)),
  ];
}

function makeRoom(cells, lv) {
  let sx = 0, sz = 0;
  for (const k of cells) { const [a, b] = k.split(',').map(Number); sx += cellMid(a); sz += cellMid(b); }
  return { lv, cells, x: sx / cells.size, z: sz / cells.size, key: `${lv}:${[...cells].sort().join(';')}`, walls: [] };
}

/** Closed rooms on the ground that have some floor in them. */
function groundRooms(world, blocked) {
  const done = new Set();
  const rooms = [];
  for (const key of world.cells.f.keys()) {
    if (done.has(key)) continue;
    const [ix, iz] = key.split(',').map(Number);
    const cells = roomAt(world, ix, iz, blocked);
    if (cells) {
      for (const k of cells) done.add(k);
      rooms.push(makeRoom(cells, 0));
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

/** Closed rooms upstairs: found from the walls themselves (no painting up there). */
function upperRooms(world, lv, blocked, walls) {
  const done = new Set();
  const rooms = [];
  for (const w of walls) {
    for (const key of wallSides(w)) {
      if (done.has(key)) continue;
      const [ix, iz] = key.split(',').map(Number);
      const cells = roomAt(world, ix, iz, blocked);
      done.add(key);
      if (!cells) continue;
      for (const k of cells) done.add(k);
      rooms.push(makeRoom(cells, lv));
    }
  }
  return rooms;
}

/**
 * Every closed room on every storey: { lv, cells, x, z, key, walls, style, open, roofed }.
 * `style` is the roof its walls ask for, `open` is true when only low walls close it in,
 * `roofed` when it should get a roof (nothing closed on the storey above, and not open).
 */
export function findRooms(world) {
  const byLv = new Map();
  for (const p of world.pieces.values()) if (isWall(p)) {
    const lv = p.lv || 0;
    if (!byLv.has(lv)) byLv.set(lv, []);
    byLv.get(lv).push(p);
  }
  const rooms = [];
  const perLv = new Map();
  for (const [lv, walls] of byLv) {
    const blocked = blockedFn(world, lv);
    const list = lv === 0 ? groundRooms(world, blocked) : upperRooms(world, lv, blocked, walls);
    // which walls close in which room, to choose the roof
    for (const w of walls) {
      const [a, b] = wallSides(w);
      for (const rm of list) if (rm.cells.has(a) || rm.cells.has(b)) rm.walls.push(w);
    }
    for (const rm of list) {
      const tally = new Map();
      let high = 0;
      for (const w of rm.walls) {
        const M = WALL_MATS[w.mat] || WALL_MATS.plaster;
        if (M.low) continue;
        high++;
        const style = M.roof || 'hip';
        tally.set(style, (tally.get(style) || 0) + (w.len || 1));
      }
      rm.open = high === 0;
      rm.style = [...tally].sort((x, y) => y[1] - x[1])[0]?.[0] || 'hip';
      rm.key += `|${rm.style}`;
    }
    perLv.set(lv, list);
    rooms.push(...list);
  }
  for (const rm of rooms) {
    const above = perLv.get(rm.lv + 1) || [];
    const covered = above.some((up) => { for (const k of up.cells) if (rm.cells.has(k)) return true; return false; });
    rm.roofed = !rm.open && !covered;
    rm.key += rm.roofed ? '|r' : '|-';
  }
  return rooms;
}
