// The block's built world as plain data, and the few operations that change it.
// Shared by the page and the server (no drawing here).
//
// world = {
//   plots:  { p1: { owner: pid | null, name, tiers: [0, 0, 0] }, … }
//   pieces: Map id → { id, type, owner, x, z, r, lv?, y?, color?, s?, mat?, len? (walls), wall?, t? (doors, windows), picks? (catalog shelves) }
//           lv is the storey (0 = ground, missing = ground); doors and windows take their wall's
//   cells:  { g: Map 'ix,iz' → paint letter (ground), f: Map (floors) }
// }
// An op is one of:
//   { o: 'put', p: piece }                      add or replace a piece
//   { o: 'del', id }                            remove a piece (a wall takes its doors and windows with it)
//   { o: 'cells', layer, cells: [[ix, iz, code]] }   paint ('' clears)
import { BUILD } from '../config.js';
import { PIECES, PAINTS, WALL_MATS, LEVELS } from './catalog.js';
import { center, plots } from '../world/layout.js';
import { cleanPicks } from '../places/experiences.js';

export function emptyWorld() {
  const w = { plots: {}, pieces: new Map(), cells: { g: new Map(), f: new Map() } };
  for (const p of plots()) w.plots[p.id] = { owner: null, name: '', tiers: [0, 0, 0] };
  return w;
}

// ---------- geometry helpers ----------
export const cellOf = (v) => Math.floor(v / BUILD.cell);
export const cellMid = (i) => (i + 0.5) * BUILD.cell;
export const ck = (ix, iz) => `${ix},${iz}`;
/** A piece's local +x axis in the world (three.js rotation about y). */
export const axis = (r) => [Math.cos(r), -Math.sin(r)];

/** A piece's storey (0 = ground). Doors and windows are on their wall's; pass the world for those. */
export const lvOf = (p, world) => (p && PIECES[p.type]?.kind === 'opening' && world ? lvOf(world.pieces.get(p.wall)) : p?.lv || 0);
/** Where a storey's floor is (m). */
export const levelY = (lv) => (lv || 0) * LEVELS.height;
/** How tall a wall stands: low walls (parapets, battlements) are under a meter and a half. */
export const wallHeight = (p) => (WALL_MATS[p.mat]?.low ? 1.1 : BUILD.wall.height);

export function wallEnds(p) {
  const [dx, dz] = axis(p.r);
  const h = p.len / 2;
  return [p.x - dx * h, p.z - dz * h, p.x + dx * h, p.z + dz * h];
}
export function openingsOf(world, wallId) {
  const out = [];
  for (const p of world.pieces.values()) if (p.wall === wallId) out.push(p);
  return out;
}
/** Where a door or window sits in the world, from its wall. */
export function openingPose(world, o) {
  const w = world.pieces.get(o.wall);
  if (!w) return null;
  const [dx, dz] = axis(w.r);
  return { x: w.x + dx * o.t, z: w.z + dz * o.t, r: w.r };
}

// ---------- applying ops ----------
export function applyOp(world, op) {
  if (op.o === 'put') {
    world.pieces.set(op.p.id, op.p);
  } else if (op.o === 'del') {
    const p = world.pieces.get(op.id);
    world.pieces.delete(op.id);
    if (p && PIECES[p.type]?.kind === 'wall') for (const o of openingsOf(world, p.id)) world.pieces.delete(o.id);
  } else if (op.o === 'cells') {
    const m = world.cells[op.layer];
    for (const [ix, iz, code] of op.cells) {
      if (code) m.set(ck(ix, iz), code);
      else m.delete(ck(ix, iz));
    }
  }
}

/** The ops that would undo `op`, computed against the world before `op` is applied. */
export function inverseOf(world, op) {
  if (op.o === 'put') {
    const old = world.pieces.get(op.p.id);
    return [old ? { o: 'put', p: old } : { o: 'del', id: op.p.id }];
  }
  if (op.o === 'del') {
    const old = world.pieces.get(op.id);
    if (!old) return [];
    const back = [{ o: 'put', p: old }];
    if (PIECES[old.type]?.kind === 'wall') for (const o of openingsOf(world, old.id)) back.push({ o: 'put', p: o });
    return back;
  }
  if (op.o === 'cells') {
    const m = world.cells[op.layer];
    return [{ o: 'cells', layer: op.layer, cells: op.cells.map(([ix, iz]) => [ix, iz, m.get(ck(ix, iz)) || '']) }];
  }
  return [];
}

// ---------- the trees a fresh plot starts with (anyone who claims the plot may move them) ----------
export function seedPieces() {
  const out = [];
  for (const p of plots()) {
    const [cx, cz] = center(p);
    const ox = cx + p.gx * 11, oz = cz + p.gz * 11;
    const put = (type, x, z, s, r = 0) => out.push({ id: `seed-${p.id}-${out.length}`, type, owner: null, x, z, r, s, color: PIECES[type].color });
    put('tree', ox, oz, 1.2, 0.4);
    put('tree', ox - p.gx * 4, oz + p.gz * 1.5, 0.9, 2.1);
    put('bush', ox + p.gx * 1.5, oz - p.gz * 4.5, 1.3);
    put('rock', ox - p.gx * 2, oz - p.gz * 2.5, 1.4, 1.2);
  }
  return out;
}

// ---------- cleaning what arrives over the network ----------
const num = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const HEX = /^#[0-9a-f]{6}$/i;

/** A piece as the server will store it, or null if it makes no sense. `owner` is set by the caller. */
export function cleanPiece(p) {
  if (!p || typeof p !== 'object' || !ID.test(p.id) || !PIECES[p.type]) return null;
  const def = PIECES[p.type];
  const out = { id: p.id, type: p.type, owner: null, x: num(p.x, -400, 400), z: num(p.z, -400, 400), r: num(p.r, -100, 100) };
  if (HEX.test(p.color)) out.color = p.color;
  if (p.y) out.y = num(p.y, 0, 6); // up to a turret roof on a tower top on a tower
  if (p.lv && def.kind !== 'opening') out.lv = Math.trunc(num(p.lv, 0, LEVELS.max - 1));
  if (p.s && p.s !== 1) out.s = num(p.s, 0.4, 2.5, 1);
  if (def.picks) out.picks = cleanPicks(p.picks); // a catalog shelf: which experiences it shows
  if (def.pic) { if (!ID.test(p.pic)) return null; out.pic = p.pic; } // a framed picture: which drawing (server/shops.js)
  if (def.kind === 'wall') {
    out.len = num(p.len, BUILD.grid, 60, 1);
    out.mat = WALL_MATS[p.mat] ? p.mat : def.mat;
  }
  if (def.kind === 'opening') {
    if (!ID.test(p.wall)) return null;
    out.wall = p.wall;
    out.t = num(p.t, -30, 30);
    out.x = 0; out.z = 0; out.r = 0; // a door or window lives on its wall
  }
  return out;
}

export function cleanCells(layer, cells) {
  if (!world_layers.has(layer) || !Array.isArray(cells)) return null;
  const out = [];
  for (const c of cells.slice(0, 20000)) {
    if (!Array.isArray(c)) continue;
    const ix = Math.trunc(+c[0]), iz = Math.trunc(+c[1]);
    const code = c[2] ? String(c[2]) : '';
    if (!Number.isFinite(ix) || !Number.isFinite(iz) || Math.abs(ix) > 1000 || Math.abs(iz) > 1000) continue;
    if (code && PAINTS[code]?.layer !== layer) continue;
    out.push([ix, iz, code]);
  }
  return out;
}
const world_layers = new Set(['g', 'f']);

// ---------- sending the world whole ----------
export function packWorld(w) {
  return { plots: w.plots, pieces: [...w.pieces.values()], cells: { g: Object.fromEntries(w.cells.g), f: Object.fromEntries(w.cells.f) } };
}
export function unpackWorld(d) {
  const w = emptyWorld();
  Object.assign(w.plots, d.plots || {});
  for (const p of d.pieces || []) w.pieces.set(p.id, p);
  for (const l of ['g', 'f']) for (const [k, v] of Object.entries(d.cells?.[l] || {})) w.cells[l].set(k, v);
  return w;
}
