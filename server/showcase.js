// The showcase plot: one composed example of what a plot can be, laid out by `npm run reset -- <block> --showcase`.
// A castle with a round tower, a glass-and-steel tower with a roof terrace, a timber house with a pond and
// stone lanterns, and a catalog corner with a shelf of picks, joined by paths.
//
// It's plain data in the same piece format players build with (src/build/model.js), checked by the same
// rules (src/build/rules.js), and stored like any other piece. A neighbor owns it (Wren, who likes to read
// by a shelf): the plot stays free to claim, and whoever claims it is handed everything, like any neighbor plot.
//
// Coordinates are meters from the plot's middle in the world's own directions: dx east (+x), dz south (+z).
// On plot 2 (the north-east plot) the plaza is to the south-west, so the low, friendly things (the catalog
// corner, the garden) are toward the plaza and the tall ones (the castle, the tower) stand at the back.
import { cleanPiece, applyOp, cellOf } from '../src/build/model.js';
import { canPlace, canPaint } from '../src/build/rules.js';
import { PIECES, PAINTS } from '../src/build/catalog.js';
import { SPACES, center } from '../src/world/layout.js';

export const SHOWCASE = { plot: 'p2', folk: 'wren' };

const TAU = Math.PI * 2;
const FACE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2, sw: -Math.PI / 4 }; // which way an object's front looks

/** The plot, as a list of steps. Order matters: paint lays down in order, doors need their walls. */
function steps() {
  const S = [];
  const paint = (code, x0, x1, z0, z1) => S.push({ paint: code, x: [x0, x1], z: [z0, z1] });
  const put = (type, dx, dz, more = {}) => S.push({ type, dx, dz, ...more });
  const wall = (key, x0, z0, x1, z1, mat, lv = 0) => S.push({ wall: [x0, z0, x1, z1], mat, lv, key });
  const open = (type, on, t) => S.push({ type, on, t });
  const box = (key, x0, z0, x1, z1, mat, lv = 0) => { // four walls round a rectangle: key-n, key-e, key-s, key-w
    wall(`${key}-n`, x0, z0, x1, z0, mat, lv);
    wall(`${key}-e`, x1, z0, x1, z1, mat, lv);
    wall(`${key}-s`, x0, z1, x1, z1, mat, lv);
    wall(`${key}-w`, x0, z0, x0, z1, mat, lv);
  };

  // ---- the ground: paths in from the plaza side, a moat, a pond in raked sand, floors ----
  paint('p', -16, 9, 3, 5); // the long path across, from the shared edge to the tower
  paint('p', -1, 1, 5, 16); // in from the plaza row
  paint('p', -10, -8, -2.5, 3); // up to the castle's drawbridge
  paint('p', 6.5, 8.5, -7.5, 3); // up to the tower's doors
  paint('p', 1, 9, 8.5, 9.5); // a stepping path to the timber house
  paint('w', -12, -4.5, -4.5, -3); // the moat
  paint('s', 2.5, 8.5, 10, 15); // raked sand
  paint('w', 3.5, 7.5, 11, 14); // the pond
  paint('n', -13, -5, -13, -6); // the keep's pebble floor
  paint('q', 5, 10, -13, -8); // the tower's lobby
  paint('m', 9.5, 13.5, 7, 11); // tatami in the timber house

  // ---- the castle: a stone keep with battlements, a round tower two storeys tall with its turret roof ----
  box('keep', -13, -13, -5, -6, 'castle');
  open('gate', 'keep-s', -0.5);
  open('slit', 'keep-s', 1.9);
  open('slit', 'keep-s', 3.3);
  open('slit', 'keep-e', 0);
  put('tower', -13, -6); // the tall one, at the front corner
  put('tower', -13, -6, { lv: 1 });
  put('towerTop', -13, -6, { lv: 1, y: 2.8 });
  put('turret', -13, -6, { lv: 1, y: 3.3, color: '#3b5b92' });
  put('tower', -5, -13); // a squat one at the back, flying a flag
  put('towerTop', -5, -13, { y: 2.8 });
  put('flag', -5, -13, { y: 3.3, color: '#e0a43c' });
  put('banner', -10.95, -5.6, { r: FACE.s, color: '#b8577a' });
  put('banner', -8.05, -5.6, { r: FACE.s, color: '#b8577a' });
  put('drawbridge', -9.5, -4.25, { r: FACE.s });
  put('bush', -11.2, -1.4, { s: 1.1 });
  put('bush', -6.6, -1.4, { s: 1.1 });

  // ---- glass and steel: a six-storey tower, steel at the corners, a roof terrace with a water tower ----
  const T = [5, -13, 10, -8]; // x0, z0, x1, z1
  for (let lv = 0; lv < 6; lv++) {
    box(`glass${lv}`, T[0], T[1], T[2], T[3], 'glass', lv);
    for (const [cx, cz] of [[T[0], T[1]], [T[2], T[1]], [T[2], T[3]], [T[0], T[3]]]) put('steelColumn', cx, cz, { lv });
  }
  open('glassDoor', 'glass0-s', 0);
  box('terrace', T[0], T[1], T[2], T[3], 'parapet', 6);
  put('waterTower', 8.6, -11.6, { lv: 6 });
  put('antenna', 5.9, -12.1, { lv: 6 });
  put('rooftopUnit', 6.4, -9.4, { lv: 6, r: FACE.e });
  put('chair', 8.4, -9.0, { lv: 6, r: FACE.sw, color: '#e0a43c' });
  put('plant', 9.3, -8.7, { lv: 6 });
  put('sofa', 7.5, -12.2, { r: FACE.s, color: '#3b5b92' }); // the lobby
  put('plant', 9.4, -12.4);
  put('steelFrame', 7.5, -6.6, { r: FACE.s }); // a canopy frame over the way in

  // ---- timber: a small house of dark timber and paper screens, a pond, stone lanterns, pines ----
  box('house', 9.5, 7, 13.5, 11, 'timber');
  S.splice(S.findIndex((s) => s.key === 'house-w'), 1, { wall: [9.5, 7, 9.5, 11], mat: 'shoji', lv: 0, key: 'house-w' });
  open('shojiDoor', 'house-w', 0);
  open('latticeWindow', 'house-s', 0);
  open('latticeWindow', 'house-e', 0);
  put('lantern', 3, 10.4);
  put('lantern', 8.2, 14.6);
  put('lantern', -1.8, 15.2); // a pair where the path comes in from the plaza row
  put('lantern', 1.8, 15.2);
  put('reeds', 3.9, 13.6);
  put('reeds', 7.1, 11.4, { s: 0.8 });
  put('rock', 6.2, 10.3, { s: 0.9, r: 0.6 });
  put('rock', 2.9, 14.1, { s: 0.7, r: 2.2 });
  put('pine', 14.2, 14.2);
  put('pine', 14.4, 5.4, { s: 0.85 });
  put('pine', 11.2, 14.4, { s: 0.7 });
  put('bush', 12.8, 12.6);

  // ---- the catalog corner: a shelf of picks and an arcade cabinet facing the plaza, a lamp to read by ----
  put('shelf', -10, 10, { r: FACE.sw, picks: ['elemental-canvas', 'fortune', 'stack', 'pond'] });
  put('arcade', -12.8, 7.6, { r: FACE.sw, picks: ['stack'] });
  put('roundRug', -11.3, 11.3, { color: '#e0a43c' });
  put('armchair', -12.1, 12.1, { r: (3 * Math.PI) / 4, color: '#b8577a' });
  put('floorLamp', -13.2, 10.6);
  put('tree', -14.2, 14.2, { s: 1.1, r: 0.4 });
  put('tree', -4.6, 7.6, { s: 0.85, r: 2.1 });

  // ---- flowers along the long path ----
  put('flowers', -13.5, 1.6, { color: '#e86f6f' });
  put('flowers', -4.5, 1.6, { color: '#e0a43c' });
  put('flowers', 3.5, 6.4, { color: '#b8577a' });
  put('flowers', -6, 6.4, { color: '#e86f6f' });
  put('hedge', 12.5, 3.2, { r: FACE.s });
  put('tree', 13.6, -2.5, { s: 1.0, r: 1.3 });
  put('bush', 3.6, -1.6);

  // ---- trees to frame it: between the castle and the tower, and beside the tower ----
  put('tree', 1.6, -11.2, { s: 1.15, r: 0.9 });
  put('pine', 2.8, -7.2, { s: 0.9 });
  put('tree', 13.4, -11.5, { s: 1.2, r: 2.6 });
  put('bush', 12.2, -7.4, { s: 1.2 });
  put('flowers', 12.8, -14.4, { color: '#e0a43c' });
  return S;
}

/**
 * Lays the showcase into `world` (an empty block's): returns { ops, skipped } where ops are the puts and paint
 * the room stores and sends. Every piece goes through the build rules as if the plot were its neighbor's.
 */
export function layShowcase(world, { plot = SHOWCASE.plot, folk = SHOWCASE.folk } = {}) {
  const pl = SPACES.find((s) => s.id === plot);
  const [cx, cz] = center(pl);
  const owner = `nb-${folk}`;
  const as = { ...world, plots: { ...world.plots, [plot]: { ...world.plots[plot], owner } } };
  const keys = new Map(), ops = [], skipped = [];
  let k = 0;
  for (const s of steps()) {
    const id = `${owner}-${plot}-sc${k++}`;
    if (s.paint) {
      const cells = [];
      for (let ix = cellOf(cx + s.x[0] + 0.01); ix <= cellOf(cx + s.x[1] - 0.01); ix++)
        for (let iz = cellOf(cz + s.z[0] + 0.01); iz <= cellOf(cz + s.z[1] - 0.01); iz++)
          if (canPaint(as, owner, ix, iz)) cells.push([ix, iz, s.paint]);
      const op = { o: 'cells', layer: PAINTS[s.paint].layer, cells };
      applyOp(world, op);
      ops.push(op);
      continue;
    }
    let raw;
    if (s.wall) {
      const [x0, z0, x1, z1] = s.wall.map((v, i) => v + (i % 2 ? cz : cx));
      const r = Math.abs(z1 - z0) < 1e-6 ? (x1 > x0 ? 0 : Math.PI) : z1 < z0 ? Math.PI / 2 : -Math.PI / 2; // axis(r) = [cos r, -sin r]
      raw = { id, type: 'wall', x: (x0 + x1) / 2, z: (z0 + z1) / 2, r, len: Math.hypot(x1 - x0, z1 - z0), mat: s.mat, lv: s.lv };
      keys.set(s.key, id);
    } else if (PIECES[s.type].kind === 'opening') {
      raw = { id, type: s.type, wall: keys.get(s.on), t: s.t, color: PIECES[s.type].color };
    } else {
      raw = { id, type: s.type, x: cx + s.dx, z: cz + s.dz, r: (s.r || 0) % TAU, color: s.color || PIECES[s.type].color, s: s.s, lv: s.lv, y: s.y, picks: s.picks };
    }
    const p = cleanPiece(raw);
    if (p) p.owner = owner;
    if (!p || !canPlace(as, owner, p)) { skipped.push(s.key || s.type); continue; }
    const op = { o: 'put', p };
    applyOp(world, op);
    ops.push(op);
  }
  return { ops, skipped, plot, owner };
}
