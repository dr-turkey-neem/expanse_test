// How built things look: every piece is made of a craft (felt, clay, toy or painted wood,
// cardboard, knitted wool, paper, cork; see src/world/craft.js), in the player's color.
// Each builder gets a piece and returns a group in the piece's own space (origin on the
// ground at its middle, +x along its width, +z along its depth).
import * as THREE from 'three';
import { BUILD } from '../config.js';
import { PIECES, WALL_MATS } from './catalog.js';
import { M, mat, add, box, cyl, ball, buttonFlower } from '../world/props.js';
import { rng } from '../world/textures.js';
import { craft, plain, glowing, CRAFTS } from '../world/craft.js';
import { mergeStatic } from '../world/props.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cellMid, wallHeight } from './model.js';
import { LEVELS } from './catalog.js';
import { BY_ID } from '../places/experiences.js';
import { coverMaterial } from '../places/cover-mat.js';
import { MARKET_DRAW } from './market-draw.js';

// ---------- materials ----------
let fam = 'painted'; // the craft of the piece being drawn (set by drawPiece)
/** The piece's own craft in `color`. (`rough` is the craft's business now; kept for callers.) */
export const paint = (color) => craft(fam, color);
let glassMat;
const glass = () => (glassMat ||= M('glass', { color: '#cfe3ea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
const white = () => craft('felt', '#f4f0e6');
const dark = () => craft('painted', '#3a3330');
const LEAF = { respond: 0.5, stir: 0.1 };
const leafy = (color) => craft('felt', color, LEAF);

/** Painted ground and floors: which craft, in which color. */
export const LOOKS = {
  grass: { craft: 'patch', color: '#7aa44a', respond: 0.55 },
  path: { craft: 'felt', color: '#ddc6a2', tile: 2.2 },
  sand: { craft: 'felt', color: '#e6d2ac', tile: 1.6 },
  planks: { craft: 'wood', color: '#cf9558', tile: 1.2 },
  tiles: { craft: 'clayTile', color: '#e2c8a4', tile: 1.2 },
  stoneFloor: { craft: 'clay', color: '#c4b8a6' },
  cork: { craft: 'cork', color: '#c08a5a' },
  feltFloor: { craft: 'felt', color: '#b8577a' },
  cardFloor: { craft: 'cardboard', color: '#c99a66' },
  concrete: { craft: 'clay', color: '#c9c6bf' },
  tatami: { craft: 'stitch', color: '#cfc58a', tile: 0.9 },
};
const FLOORS = new Set(['planks', 'tiles', 'stoneFloor', 'cork', 'feltFloor', 'cardFloor', 'concrete', 'tatami']);
export function surface(look, color) {
  if (look === 'water') return (surface.water ||= plain({ color: '#2f7896', roughness: 0.08, metalness: 0 }));
  const L = LOOKS[look] || LOOKS.path;
  return craft(L.craft, color || L.color, {
    respond: L.respond || 0, tile: L.tile, side: FLOORS.has(look) ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
}
const texMeters = (look) => LOOKS[look]?.tile || CRAFTS[LOOKS[look]?.craft]?.tile || 2;

/** A wall's craft and color: the craft's own color until the player paints it. */
export function wallLook(p) {
  const W = WALL_MATS[p.mat] || WALL_MATS.plaster;
  const color = !p.color || p.color === PIECES.wall.color ? W.color : p.color;
  return { craft: W.craft, color };
}

// ---------- walls (with their doors and windows cut out) ----------
// A wall is a set of rectangles around its holes; its style (WALL_MATS) says what each is:
// a clay slab, an acetate pane in a painted-wire frame, a paper screen in dark timber.
let paneMat;
/** Acetate glass: pale by day, warm (lit rooms) at dusk. */
export const pane = () => (paneMat ||= Object.assign(glowing('#9c7448', '#dcecee'), { transparent: true, opacity: 0.34, depthWrite: false }));
const paperScreen = () => craft('paper', '#f6efdf');

export function drawWall(p, openings) {
  const g = new THREE.Group();
  const M = WALL_MATS[p.mat] || WALL_MATS.plaster;
  const style = M.style || 'plain';
  const T = M.thick || BUILD.wall.thick;
  const H = wallHeight(p);
  const W = wallLook(p);
  const m = craft(W.craft, W.color);
  const L = p.len + T; // ends overlap so corners close
  if (style === 'battlement') return drawBattlement(g, L, H, T, m);
  if (style === 'parapet') return drawParapet(g, L, H, m);
  // the rectangles left around the holes
  const segs = [];
  const holes = openings.map((o) => ({ o, w: PIECES[o.type].size[0], hole: PIECES[o.type].hole || [0, H] })).sort((a, b) => a.o.t - b.o.t);
  let cursor = -L / 2;
  for (const { o, w, hole } of holes) {
    const a = o.t - w / 2, b = o.t + w / 2;
    segs.push([cursor, a, 0, H]);
    if (hole[0] > 0.01) segs.push([a, b, 0, hole[0]]);
    if (hole[1] < H - 0.01) segs.push([a, b, hole[1], H]);
    cursor = b;
  }
  segs.push([cursor, L / 2, 0, H]);
  const slab = (x0, x1, y0, y1, mm, t = T, z = 0, o) => {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    add(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, t), mm, (x0 + x1) / 2, (y0 + y1) / 2, z, o);
  };
  if (style === 'plain') {
    for (const [x0, x1, y0, y1] of segs) slab(x0, x1, y0, y1, m);
    box(g, L + 0.02, 0.05, T + 0.03, M.kit ? m : mat.trimDark, 0, H + 0.02, 0); // kit walls keep their own cap
    return g;
  }
  // framed walls: glass panes or paper screens, a frame round every rectangle, posts between
  const glassy = style === 'glass';
  const bar = glassy ? 0.07 : 0.06, depth = glassy ? 0.1 : 0.12, every = glassy ? 1.25 : 0.9;
  const frame = (x0, x1, y0, y1) => {
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return;
    slab(x0, x1, y1 - bar, y1, m, depth);
    slab(x0, x1, y0, y0 + (y0 < 0.01 ? (glassy ? 0.2 : 0.32) : bar), m, depth); // a solid foot at the floor
    const n = Math.max(1, Math.round((x1 - x0) / every));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      slab(Math.max(x0, x - bar / 2), Math.min(x1, x + bar / 2), y0, y1, m, depth);
    }
    return n;
  };
  for (const [x0, x1, y0, y1] of segs) {
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue;
    const n = frame(x0, x1, y0, y1);
    if (glassy) {
      slab(x0, x1, y0, y1, pane(), 0.03, 0, { cast: false });
      if (y1 - y0 > 2) slab(x0, x1, y0 + 1.05, y0 + 1.05 + bar * 0.6, m, depth * 0.8); // a transom rail
    } else {
      slab(x0, x1, y0, y1, paperScreen(), 0.03, 0, { cast: false });
      // kumiko: the thin lattice over the paper, on both faces
      const dark = craft('wood', '#3a2a20');
      const bottom = y0 < 0.01 ? 0.32 : y0;
      for (let y = bottom + 0.42; y < y1 - 0.1; y += 0.42) slab(x0, x1, y, y + 0.025, dark, 0.06);
      const cols = n * 3;
      for (let i = 1; i < cols; i++) if (i % 3) { const x = x0 + ((x1 - x0) * i) / cols; slab(x - 0.0125, x + 0.0125, bottom, y1, dark, 0.06); }
    }
  }
  return g;
}
/** A merlon: a stone block, only a little softened (fully soft ones read as barrels). */
const merlon = (g, w, h, d, m, x, y, z) => add(g, new RoundedBoxGeometry(w, h, d, 1, 0.045), m, x, y, z);
function drawBattlement(g, L, H, T, m) {
  const body = 0.9;
  add(g, new THREE.BoxGeometry(L, body, T), m, 0, body / 2, 0);
  const n = Math.max(1, Math.round(L / 1.0));
  for (let i = 0; i < n; i++) merlon(g, 0.5, 0.55, T + 0.02, m, -L / 2 + (L / n) * (i + 0.5), body + 0.27, 0);
  box(g, L + 0.04, 0.07, T + 0.06, m, 0, body, 0);
  return g;
}
function drawParapet(g, L, H, m) {
  add(g, new THREE.BoxGeometry(L, 0.06, 0.12), m, 0, H, 0);
  add(g, new THREE.BoxGeometry(L, 0.12, 0.1), m, 0, 0.06, 0);
  const n = Math.max(1, Math.round(L / 1.2));
  for (let i = 0; i <= n; i++) add(g, new THREE.BoxGeometry(0.05, H, 0.05), m, -L / 2 + (L / n) * i, H / 2, 0);
  add(g, new THREE.BoxGeometry(L, H - 0.2, 0.025), pane(), 0, H / 2 + 0.02, 0, { cast: false });
  return g;
}

function drawDoor(p) {
  const g = new THREE.Group();
  const w = PIECES.door.size[0], H = BUILD.door.height, T = BUILD.wall.thick + 0.04;
  for (const s of [-1, 1]) box(g, 0.08, H, T, mat.trim, (s * (w - 0.08)) / 2, H / 2, 0);
  box(g, w, 0.08, T, mat.trim, 0, H - 0.04, 0);
  box(g, w - 0.14, H - 0.1, 0.05, paint(p.color), 0, (H - 0.1) / 2, 0.02);
  for (const y of [0.5, 1.35]) box(g, w - 0.4, 0.5, 0.02, paint(p.color), 0, y, 0.055);
  ball(g, 0.045, mat.tentTrim, w / 2 - 0.18, 1.0, 0.07, 1);
  return g;
}
function drawWindow(p) {
  const g = new THREE.Group();
  const w = PIECES.window.size[0], y0 = BUILD.window.sill, y1 = BUILD.window.top, T = BUILD.wall.thick + 0.04;
  const f = paint(p.color, 0.6);
  for (const s of [-1, 1]) box(g, 0.07, y1 - y0, T, f, (s * (w - 0.07)) / 2, (y0 + y1) / 2, 0);
  box(g, w, 0.07, T, f, 0, y1 - 0.035, 0);
  box(g, w + 0.1, 0.06, T + 0.12, f, 0, y0, 0.02);
  box(g, 0.04, y1 - y0, 0.05, f, 0, (y0 + y1) / 2, 0);
  box(g, w, 0.04, 0.05, f, 0, (y0 + y1) / 2 + 0.1, 0);
  add(g, new THREE.BoxGeometry(w - 0.1, y1 - y0 - 0.1, 0.02), glass(), 0, (y0 + y1) / 2, 0, { cast: false });
  return g;
}

// ---------- furniture ----------
const legs = (g, w, d, h, m, inset = 0.06, r = 0.025) => {
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cyl(g, r, r, h, m, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), 6);
};
const seat = (w, d, back = true) => (p) => {
  const g = new THREE.Group();
  const c = paint(p.color, 0.95);
  box(g, w, 0.32, d, c, 0, 0.26, 0.03);
  if (back) box(g, w, 0.5, 0.2, c, 0, 0.6, -d / 2 + 0.1);
  for (const s of [-1, 1]) box(g, 0.18, 0.5, d, c, s * (w / 2 - 0.09), 0.35, 0.0);
  const cush = paint(`#${new THREE.Color(p.color).lerp(new THREE.Color('#ffffff'), 0.18).getHexString()}`, 0.95);
  const n = Math.max(1, Math.round((w - 0.36) / 0.6));
  for (let i = 0; i < n; i++) box(g, (w - 0.4) / n - 0.03, 0.1, d - 0.3, cush, -((w - 0.4) / 2) + ((i + 0.5) * (w - 0.4)) / n, 0.47, 0.08);
  legs(g, w, d, 0.1, dark(), 0.08, 0.03);
  return g;
};
const table = (w, d, h, top = 0.05) => (p) => {
  const g = new THREE.Group();
  const c = paint(p.color, 0.6);
  box(g, w, top, d, c, 0, h - top / 2, 0);
  legs(g, w, d, h - top, c, 0.07, 0.03);
  return g;
};

export const DRAW = {
  door: drawDoor,
  window: drawWindow,
  column(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.7);
    box(g, 0.45, 0.15, 0.45, c, 0, 0.075, 0);
    cyl(g, 0.16, 0.18, 2.5, c, 0, 1.4, 0, 14);
    box(g, 0.45, 0.15, 0.45, c, 0, 2.72, 0);
    return g;
  },
  fence(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.8);
    for (const x of [-0.95, 0.95]) box(g, 0.1, 0.95, 0.1, c, x, 0.475, 0);
    for (const y of [0.3, 0.68]) box(g, 2, 0.06, 0.04, c, 0, y, -0.03);
    for (let i = 0; i < 9; i++) box(g, 0.09, 0.8, 0.03, c, -0.8 + i * 0.2, 0.42, 0.01);
    return g;
  },
  birdbath(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.85);
    cyl(g, 0.65, 0.72, 0.18, c, 0, 0.09, 0, 20);
    cyl(g, 0.14, 0.2, 0.75, c, 0, 0.55, 0, 12);
    cyl(g, 0.7, 0.35, 0.25, c, 0, 1.05, 0, 24);
    const w = add(g, new THREE.CircleGeometry(0.6, 24), surface('water'), 0, 1.16, 0, { cast: false });
    w.rotation.x = -Math.PI / 2;
    return g;
  },
  sofa: seat(2.0, 0.9),
  armchair: seat(0.9, 0.9),
  chair(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.7);
    box(g, 0.46, 0.05, 0.46, c, 0, 0.46, 0);
    box(g, 0.46, 0.46, 0.05, c, 0, 0.7, -0.2);
    legs(g, 0.46, 0.46, 0.44, c, 0.04, 0.02);
    return g;
  },
  stool(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.7);
    cyl(g, 0.19, 0.19, 0.05, c, 0, 0.63, 0, 16);
    legs(g, 0.3, 0.3, 0.61, c, 0.02, 0.018);
    return g;
  },
  diningTable: table(1.6, 0.9, 0.76),
  coffeeTable: table(1.1, 0.6, 0.43, 0.06),
  sideTable: table(0.5, 0.5, 0.56, 0.04),
  desk(p) {
    const g = table(1.3, 0.65, 0.76)(p);
    box(g, 0.42, 0.6, 0.6, paint(p.color, 0.6), 0.4, 0.4, 0);
    for (const y of [0.25, 0.5]) box(g, 0.3, 0.02, 0.01, dark(), 0.4, y, 0.305);
    return g;
  },
  bed: bed(1.6, 2.1),
  singleBed: bed(1.0, 2.0),
  floorLamp(p) {
    const g = new THREE.Group();
    cyl(g, 0.16, 0.18, 0.04, dark(), 0, 0.02, 0, 16);
    cyl(g, 0.018, 0.018, 1.45, dark(), 0, 0.75, 0, 6);
    const shade = add(g, new THREE.CylinderGeometry(0.14, 0.22, 0.3, 18, 1, true), paint(p.color, 0.9), 0, 1.55, 0);
    shade.material.side = THREE.DoubleSide;
    ball(g, 0.07, mat.glow, 0, 1.5, 0, 1, { cast: false });
    return g;
  },
  tableLamp(p) {
    const g = new THREE.Group();
    cyl(g, 0.08, 0.1, 0.18, paint(p.color, 0.4), 0, 0.09, 0, 14);
    cyl(g, 0.015, 0.015, 0.14, dark(), 0, 0.24, 0, 6);
    const shade = add(g, new THREE.CylinderGeometry(0.09, 0.14, 0.18, 16, 1, true), white(), 0, 0.38, 0);
    shade.material.side = THREE.DoubleSide;
    ball(g, 0.05, mat.glow, 0, 0.34, 0, 1, { cast: false });
    return g;
  },
  plant(p) {
    const g = new THREE.Group();
    cyl(g, 0.2, 0.15, 0.35, paint(p.color, 0.8), 0, 0.175, 0, 14);
    cyl(g, 0.18, 0.18, 0.02, mat.soil, 0, 0.34, 0, 14);
    const r = rng(hash(p.id));
    for (let i = 0; i < 5; i++) ball(g, 0.16 + r() * 0.08, mat.leaf, (r() - 0.5) * 0.25, 0.55 + r() * 0.45, (r() - 0.5) * 0.25, 1);
    return g;
  },
  rug(p) {
    const g = new THREE.Group();
    box(g, 2.0, 0.015, 1.4, paint(p.color, 1), 0, 0.008, 0, { cast: false });
    box(g, 1.7, 0.017, 1.1, paint('#f2e6cc', 1), 0, 0.009, 0, { cast: false });
    box(g, 1.5, 0.019, 0.9, paint(p.color, 1), 0, 0.01, 0, { cast: false });
    return g;
  },
  roundRug(p) {
    const g = new THREE.Group();
    cyl(g, 0.8, 0.8, 0.015, paint(p.color, 1), 0, 0.008, 0, 40, { cast: false });
    cyl(g, 0.62, 0.62, 0.017, paint('#f2e6cc', 1), 0, 0.009, 0, 40, { cast: false });
    cyl(g, 0.5, 0.5, 0.019, paint(p.color, 1), 0, 0.01, 0, 40, { cast: false });
    return g;
  },
  bookshelf(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.7);
    for (const s of [-1, 1]) box(g, 0.04, 1.9, 0.35, c, s * 0.48, 0.95, 0);
    box(g, 1.0, 1.9, 0.02, c, 0, 0.95, -0.165);
    const r = rng(hash(p.id));
    for (let i = 0; i < 5; i++) {
      const y = 0.04 + i * 0.45;
      box(g, 0.96, 0.03, 0.33, c, 0, y, 0);
      if (i === 4) break;
      let x = -0.44;
      while (x < 0.4) {
        const bw = 0.04 + r() * 0.05, bh = 0.24 + r() * 0.12;
        box(g, bw, bh, 0.24, mat.catalog[Math.floor(r() * mat.catalog.length)], x + bw / 2, y + 0.015 + bh / 2, 0.02, { cast: false });
        x += bw + 0.005 + (r() < 0.1 ? 0.1 : 0);
      }
    }
    return g;
  },
  dresser(p) {
    const g = new THREE.Group();
    const c = paint(p.color, 0.6);
    box(g, 1.1, 0.78, 0.5, c, 0, 0.47, 0);
    for (let i = 0; i < 3; i++) {
      box(g, 1.0, 0.2, 0.02, c, 0, 0.22 + i * 0.25, 0.255);
      ball(g, 0.025, mat.metal, 0, 0.22 + i * 0.25, 0.28, 1);
    }
    legs(g, 1.1, 0.5, 0.08, dark(), 0.06, 0.025);
    return g;
  },
  counter(p) {
    const g = new THREE.Group();
    box(g, 1.0, 0.86, 0.58, paint(p.color, 0.6), 0, 0.43, -0.01);
    box(g, 1.02, 0.04, 0.62, mat.stone, 0, 0.88, 0);
    for (const x of [-0.25, 0.25]) box(g, 0.46, 0.7, 0.02, paint(p.color, 0.5), x, 0.45, 0.285);
    return g;
  },
  stove(p) {
    const g = new THREE.Group();
    box(g, 0.7, 0.88, 0.6, paint(p.color, 0.4), 0, 0.44, 0);
    for (const [x, z] of [[-0.17, -0.14], [0.17, -0.14], [-0.17, 0.14], [0.17, 0.14]]) cyl(g, 0.1, 0.1, 0.02, dark(), x, 0.89, z, 16);
    box(g, 0.56, 0.4, 0.02, glass(), 0, 0.4, 0.305, { cast: false });
    box(g, 0.5, 0.03, 0.03, mat.metal, 0, 0.66, 0.32);
    return g;
  },
  fridge(p) {
    const g = new THREE.Group();
    box(g, 0.7, 1.8, 0.65, paint(p.color, 0.35), 0, 0.9, 0);
    box(g, 0.7, 0.015, 0.01, dark(), 0, 1.15, 0.33);
    for (const y of [0.75, 1.45]) box(g, 0.03, 0.3, 0.04, mat.metal, 0.28, y, 0.34);
    return g;
  },

  // ---- nature (scale `s` lets a plot's first trees be big) ----
  tree(p) {
    const g = new THREE.Group();
    const s = p.s || 1, c = leafy(p.color);
    cyl(g, 0.1 * s, 0.1 * s, 1.6 * s, mat.trunk, 0, 0.8 * s, 0, 10);
    const b = ball(g, 1.1 * s, c, 0, 2.3 * s, 0, 3);
    b.scale.set(1, 1.12, 1);
    return g;
  },
  pine(p) {
    const g = new THREE.Group();
    const s = p.s || 1, c = leafy(p.color);
    cyl(g, 0.1 * s, 0.1 * s, 1.2 * s, mat.trunk, 0, 0.6 * s, 0, 10);
    for (let i = 0; i < 3; i++) add(g, new THREE.ConeGeometry((1.15 - i * 0.28) * s, 1.25 * s, 18), c, 0, (1.45 + i * 0.7) * s, 0);
    return g;
  },
  bush(p) {
    const g = new THREE.Group();
    const s = p.s || 1, c = leafy(p.color);
    const b = ball(g, 0.5 * s, c, 0, 0.35 * s, 0, 2);
    b.scale.y = 0.75;
    ball(g, 0.32 * s, c, 0.3 * s, 0.25 * s, 0.15 * s, 1);
    return g;
  },
  rock(p) {
    const g = new THREE.Group();
    const s = p.s || 1;
    const m = add(g, new THREE.DodecahedronGeometry(0.4 * s, 1), paint(p.color), 0, 0.12 * s, 0);
    m.rotation.set(0.6, 1.1, 0.3);
    m.scale.y = 0.6;
    return g;
  },
  flowers(p) {
    const g = new THREE.Group();
    box(g, 2, 0.22, 1, mat.soil, 0, 0.11, 0);
    const r = rng(hash(p.id));
    const colors = [craft('felt', p.color, { respond: 1.4, stir: 0.08 }), ...mat.flowerColors.slice(0, 3)];
    for (let i = 0; i < 34; i++) buttonFlower(g, (r() - 0.5) * 1.8, (r() - 0.5) * 0.8, colors[Math.floor(r() * colors.length)], 0.3 + r() * 0.12, 0.2 + r() * 0.3);
    for (let i = 0; i < 10; i++) ball(g, 0.16, mat.leaf, (r() - 0.5) * 1.7, 0.27, (r() - 0.5) * 0.7, 1);
    return g;
  },
  hedge(p) {
    const g = new THREE.Group();
    const c = craft('stitch', p.color, { respond: 0.6, stir: 0.05 });
    box(g, 2, 0.9, 0.6, c, 0, 0.45, 0);
    for (let i = 0; i < 4; i++) ball(g, 0.32, c, -0.75 + i * 0.5, 0.9, 0, 1);
    return g;
  },
  reeds(p) {
    const g = new THREE.Group();
    const r = rng(hash(p.id));
    const c = leafy(p.color);
    for (let i = 0; i < 9; i++) {
      const h = 0.6 + r() * 0.5, x = (r() - 0.5) * 0.6, z = (r() - 0.5) * 0.6;
      cyl(g, 0.012, 0.018, h, c, x, h / 2, z, 4);
      if (r() < 0.6) cyl(g, 0.03, 0.03, 0.14, mat.woodDark, x, h + 0.05, z, 6);
    }
    return g;
  },
  shelf(p) {
    // three cubbies: the owner's picks stand in the top two, facing out like game boxes; books below
    const g = new THREE.Group();
    const c = paint(p.color, 0.6);
    for (const s of [-1, 1]) box(g, 0.05, 1.6, 0.4, c, s * 0.78, 0.8, 0);
    box(g, 1.56, 1.56, 0.02, c, 0, 0.8, -0.19);
    for (let i = 0; i < 4; i++) box(g, 1.56, 0.04, 0.38, c, 0, 0.05 + i * 0.5, 0);
    const picks = (p.picks || []).map((id) => BY_ID[id]).filter(Boolean);
    picks.forEach((x, i) => {
      const row = i < 2 ? 2 : 1, col = i % 2;
      const alone = row === 2 ? picks.length === 1 : picks.length === 3; // one in its cubby: centered
      const bx = alone ? 0 : col ? 0.36 : -0.36;
      const y = 0.07 + row * 0.5;
      const b = new THREE.Group();
      b.position.set(bx, y, 0.04);
      b.rotation.x = -0.1; // leaning back a touch
      box(b, 0.32, 0.43, 0.05, craft('cardboard', '#efe2c4'), 0, 0.215, -0.03);
      add(b, new THREE.PlaneGeometry(0.32, 0.427), coverMaterial(x), 0, 0.215, -0.004, { cast: false });
      g.add(b);
    });
    if (!picks.length) for (let k = 0; k < 4; k++) box(g, 0.26, 0.36, 0.04, mat.catalog[k % mat.catalog.length], -0.54 + k * 0.36, 1.25, -0.1, { cast: false });
    const r = rng(hash(p.id));
    let x = -0.72;
    while (x < 0.66) {
      const bw = 0.05 + r() * 0.06, bh = 0.26 + r() * 0.14;
      box(g, bw, bh, 0.26, mat.catalog[Math.floor(r() * mat.catalog.length)], x + bw / 2, 0.07 + bh / 2, 0.02, { cast: false });
      x += bw + 0.006 + (r() < 0.12 ? 0.12 : 0);
    }
    return g;
  },
  arcade(p) {
    // a painted cabinet: a marquee, a screen showing the first pick, two bead buttons and a stick
    const g = new THREE.Group();
    const c = paint(p.color, 0.6);
    const ink = craft('painted', '#2b2233');
    box(g, 0.9, 1.0, 0.75, c, 0, 0.5, 0);
    box(g, 0.9, 0.95, 0.42, c, 0, 1.45, -0.17);
    const desk = box(g, 0.9, 0.08, 0.42, c, 0, 1.03, 0.16);
    desk.rotation.x = 0.22;
    box(g, 0.94, 0.28, 0.5, c, 0, 1.79, -0.13);
    box(g, 0.8, 0.2, 0.02, glowing('#f2c65a', '#f6e7b8'), 0, 1.8, 0.125);
    const screen = new THREE.Group();
    screen.position.set(0, 1.38, 0.06);
    screen.rotation.x = -0.18;
    box(screen, 0.7, 0.62, 0.04, ink, 0, 0, -0.03);
    const first = BY_ID[(p.picks || [])[0]];
    if (first) add(screen, new THREE.PlaneGeometry(0.42, 0.56), coverMaterial(first), 0, 0, -0.008, { cast: false });
    else box(screen, 0.6, 0.5, 0.01, glowing('#3b5b92', '#9ec5e0'), 0, 0, -0.008);
    g.add(screen);
    ball(g, 0.04, craft('clay', '#c8564b'), 0.12, 1.1, 0.2, 1);
    ball(g, 0.04, craft('clay', '#f2c65a'), 0.25, 1.1, 0.18, 1);
    cyl(g, 0.012, 0.012, 0.12, ink, -0.2, 1.13, 0.19, 8);
    ball(g, 0.045, craft('clay', '#c8564b'), -0.2, 1.2, 0.19, 1);
    for (const s of [-1, 1]) box(g, 0.02, 1.9, 0.75, craft('painted', '#2b2233'), s * 0.46, 0.95, 0, { cast: false });
    return g;
  },
};

// ---------- kit pieces ----------
const dark2 = () => craft('wood', '#3a2a20');
/** A felt pennant: a little triangle on a pole, pointing along +x. */
function pennant(g, x, y, z, m, len = 0.7, h = 0.4) {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(len, -h / 2 + 0.05); sh.lineTo(0, -h); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false });
  geo.translate(0, 0, -0.0125);
  const f = add(g, geo, m, x, y, z);
  f.rotation.y = 0.18;
  return f;
}
/** Stone: clay tiles in a stone color, slightly uneven. */
const ring = (g, r, h, m, y, seg = 28) => add(g, new THREE.CylinderGeometry(r, r, h, seg), m, 0, y, 0);

Object.assign(DRAW, {
  // ---- castle ----
  gate(p) {
    const g = new THREE.Group();
    const [w] = PIECES.gate.size, H = PIECES.gate.hole[1], T = 0.4;
    const c = paint(p.color);
    // jambs and a round arch in one stone frame
    const r = w / 2 - 0.16, spring = H - r - 0.14;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(-r, 0); sh.lineTo(-r, spring);
    sh.absarc(0, spring, r, Math.PI, 0, true);
    sh.lineTo(r, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, H); sh.lineTo(-w / 2, H); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 12 });
    geo.translate(0, 0, -T / 2);
    add(g, geo, c);
    box(g, w + 0.16, 0.14, T + 0.06, c, 0, H + 0.02, 0); // the lintel course
    box(g, 0.32, 0.3, T + 0.04, c, 0, H - 0.1, 0); // the keystone
    // a portcullis, raised: a wooden grid with spikes, waiting in the arch
    const wood = dark2();
    const y0 = spring + 0.05, y1 = spring + r - 0.05;
    for (let x = -r + 0.12; x <= r - 0.1; x += 0.2) {
      const top = Math.min(y1, spring + Math.sqrt(Math.max(0, r * r - x * x)) - 0.04);
      add(g, new THREE.BoxGeometry(0.05, top - y0 + 0.2, 0.05), wood, x, (top + y0 - 0.2) / 2, -0.08);
      add(g, new THREE.ConeGeometry(0.035, 0.14, 6), wood, x, y0 - 0.27, -0.08).rotation.x = Math.PI;
    }
    for (let y = y0; y < y1; y += 0.22) add(g, new THREE.BoxGeometry(r * 2 - 0.1, 0.05, 0.05), wood, 0, y, -0.11);
    return g;
  },
  slit(p) {
    const g = new THREE.Group();
    const [y0, y1] = PIECES.slit.hole, w = PIECES.slit.size[0], T = 0.38;
    const c = paint(p.color);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(w / 2 - 0.07, y1 - y0, T), c, s * (w / 4 + 0.035), (y0 + y1) / 2, 0);
    add(g, new THREE.BoxGeometry(w + 0.1, 0.1, T + 0.04), c, 0, y0 + 0.02, 0);
    add(g, new THREE.BoxGeometry(w + 0.1, 0.12, T + 0.04), c, 0, y1 - 0.03, 0);
    // the cross of the slit: short arms either side, halfway up
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.04, 0.12, T + 0.01), craft('felt', '#2e2a30'), s * 0.09, (y0 + y1) / 2 + 0.1, 0);
    return g;
  },
  tower(p) {
    const g = new THREE.Group();
    const H = LEVELS.height, c = paint(p.color);
    const body = ring(g, 1.3, H, c, H / 2, 26);
    body.scale.set(1, 1, 1);
    ring(g, 1.38, 0.14, c, 0.07, 26); // a plinth
    ring(g, 1.36, 0.12, c, H - 0.08, 26); // a string course at the top
    const slitMat = craft('felt', '#2e2a30');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const sl = add(g, new THREE.BoxGeometry(0.12, 0.9, 0.08), slitMat, Math.sin(a) * 1.29, 1.5, Math.cos(a) * 1.29, { cast: false });
      sl.rotation.y = a;
    }
    return g;
  },
  towerTop(p) {
    const g = new THREE.Group();
    const c = paint(p.color);
    ring(g, 1.42, 0.5, c, 0.25, 26);
    ring(g, 1.48, 0.08, c, 0.5, 26);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const m = merlon(g, 0.48, 0.5, 0.3, c, Math.sin(a) * 1.3, 0.78, Math.cos(a) * 1.3);
      m.rotation.y = a;
    }
    return g;
  },
  turret(p) {
    const g = new THREE.Group();
    const c = paint(p.color);
    add(g, new THREE.ConeGeometry(1.6, 2.6, 26), c, 0, 1.3, 0);
    ring(g, 1.62, 0.12, craft('felt', '#f2e6cc'), 0.06, 26);
    cyl(g, 0.03, 0.03, 1, dark(), 0, 2.9, 0, 6);
    pennant(g, 0.02, 3.35, 0, craft('felt', '#e0a43c'));
    return g;
  },
  banner(p) {
    const g = new THREE.Group();
    const wood = dark2(), c = paint(p.color);
    box(g, 0.34, 0.16, 0.34, craft('clayTile', '#a89f90'), 0, 0.08, 0);
    cyl(g, 0.035, 0.035, 2.6, wood, 0, 1.4, 0, 8);
    ball(g, 0.07, mat.tentTrim, 0, 2.74, 0, 1);
    cyl(g, 0.025, 0.025, 0.86, wood, 0, 2.52, 0.04, 6).rotation.z = Math.PI / 2;
    // the banner, with a swallowtail and a felt roundel
    const sh = new THREE.Shape();
    sh.moveTo(-0.36, 0); sh.lineTo(0.36, 0); sh.lineTo(0.36, -1.35); sh.lineTo(0, -1.1); sh.lineTo(-0.36, -1.35); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false });
    add(g, geo, c, 0, 2.48, 0.05);
    cyl(g, 0.17, 0.17, 0.02, craft('felt', '#f2e6cc'), 0, 1.95, 0.09, 20).rotation.x = Math.PI / 2;
    return g;
  },
  flag(p) {
    const g = new THREE.Group();
    cyl(g, 0.12, 0.16, 0.2, craft('clayTile', '#a89f90'), 0, 0.1, 0, 12);
    cyl(g, 0.035, 0.045, 4.4, white(), 0, 2.3, 0, 8);
    ball(g, 0.08, mat.tentTrim, 0, 4.54, 0, 1);
    const c = paint(p.color);
    for (let i = 0; i < 3; i++) {
      const f = box(g, 0.42, 0.72, 0.03, c, 0.25 + i * 0.4, 4.05, Math.sin(i * 1.7) * 0.05);
      f.rotation.y = (i % 2 ? 1 : -1) * 0.18;
    }
    return g;
  },
  drawbridge(p) {
    const g = new THREE.Group();
    const [w, d] = PIECES.drawbridge.size, c = paint(p.color);
    const n = 7;
    for (let i = 0; i < n; i++) box(g, w - 0.1, 0.12, d / n - 0.04, c, 0, 0.14, -d / 2 + (d / n) * (i + 0.5));
    for (const s of [-1, 1]) box(g, 0.12, 0.18, d, dark2(), s * (w / 2 - 0.04), 0.1, 0);
    // chains up to the gate side
    const chain = craft('knit', '#6b6b70', { tile: 0.2 });
    for (const s of [-1, 1]) {
      const len = Math.hypot(d * 0.9, 2.2);
      const ch = cyl(g, 0.03, 0.03, len, chain, s * (w / 2 - 0.05), 1.25, 0.0, 6);
      ch.rotation.x = -Math.atan2(d * 0.9, 2.2);
    }
    return g;
  },

  // ---- glass and steel ----
  glassDoor(p) {
    const g = new THREE.Group();
    const [w] = PIECES.glassDoor.size, H = PIECES.glassDoor.hole[1], T = 0.14;
    const c = paint(p.color);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, H, T), c, s * (w / 2 - 0.04), H / 2, 0);
    add(g, new THREE.BoxGeometry(w, 0.1, T), c, 0, H - 0.05, 0);
    add(g, new THREE.BoxGeometry(w, 0.03, T), c, 0, 0.015, 0);
    // two panes; the left one slid half across the right
    const pw = w / 2 - 0.04;
    for (const [x, z] of [[-pw / 2 + 0.25, 0.03], [pw / 2, -0.03]]) {
      for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.05, H - 0.14, 0.05), c, x + s * (pw / 2 - 0.025), (H - 0.1) / 2, z);
      add(g, new THREE.BoxGeometry(pw, 0.06, 0.05), c, x, H - 0.13, z);
      add(g, new THREE.BoxGeometry(pw, 0.08, 0.05), c, x, 0.07, z);
      add(g, new THREE.BoxGeometry(pw - 0.06, H - 0.24, 0.02), pane(), x, (H - 0.1) / 2, z, { cast: false });
      add(g, new THREE.BoxGeometry(0.03, 0.6, 0.04), mat.metal, x + pw / 2 - 0.12, 1.05, z + 0.04 * Math.sign(z));
    }
    return g;
  },
  steelColumn(p) {
    const g = new THREE.Group();
    const H = LEVELS.height, c = paint(p.color);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.36, H, 0.05), c, 0, H / 2, s * 0.15);
    add(g, new THREE.BoxGeometry(0.06, H, 0.26), c, 0, H / 2, 0);
    box(g, 0.46, 0.06, 0.46, c, 0, 0.03, 0);
    for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]]) ball(g, 0.025, mat.metal, x, 0.07, z, 0, { cast: false });
    return g;
  },
  steelFrame(p) {
    const g = new THREE.Group();
    const H = LEVELS.height, c = paint(p.color);
    for (const x of [-1.38, 1.38]) {
      add(g, new THREE.BoxGeometry(0.24, H - 0.3, 0.05), c, x, (H - 0.3) / 2, 0.1);
      add(g, new THREE.BoxGeometry(0.24, H - 0.3, 0.05), c, x, (H - 0.3) / 2, -0.1);
      add(g, new THREE.BoxGeometry(0.05, H - 0.3, 0.2), c, x, (H - 0.3) / 2, 0);
    }
    add(g, new THREE.BoxGeometry(3, 0.05, 0.26), c, 0, H - 0.025, 0);
    add(g, new THREE.BoxGeometry(3, 0.05, 0.26), c, 0, H - 0.3, 0);
    add(g, new THREE.BoxGeometry(3, 0.25, 0.05), c, 0, H - 0.16, 0);
    for (let x = -1.2; x <= 1.21; x += 0.3) ball(g, 0.02, mat.metal, x, H - 0.16, 0.035, 0, { cast: false });
    return g;
  },
  antenna(p) {
    const g = new THREE.Group();
    const c = paint(p.color);
    box(g, 0.9, 0.1, 0.9, craft('clay', '#c9c6bf'), 0, 0.05, 0);
    const H = 3.6;
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) {
      const leg = cyl(g, 0.025, 0.025, Math.hypot(H, 0.24), c, x * 0.6, H / 2 + 0.1, z * 0.6, 6);
      leg.rotation.z = Math.atan2(x * 0.8, H) * -1;
      leg.rotation.x = Math.atan2(z * 0.8, H);
    }
    for (let y = 0.5; y < H; y += 0.55) {
      const k = 1 - (y / H) * 0.6, half = 0.3 * k;
      for (const [a, b, w, d] of [[0, half, half * 2, 0.02], [0, -half, half * 2, 0.02], [half, 0, 0.02, half * 2], [-half, 0, 0.02, half * 2]])
        add(g, new THREE.BoxGeometry(w, 0.025, d), c, a, y, b);
    }
    cyl(g, 0.02, 0.03, 1.8, c, 0, H + 0.9, 0, 6);
    cyl(g, 0.012, 0.012, 0.7, c, 0, H + 0.6, 0, 4).rotation.z = Math.PI / 2;
    ball(g, 0.08, glowing('#ff6a50', '#c8564a'), 0, H + 1.82, 0, 1, { cast: false });
    return g;
  },
  waterTower(p) {
    const g = new THREE.Group();
    const steel = craft('painted', '#4a5560'), c = paint(p.color);
    for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [0.65, 0.65], [-0.65, 0.65]]) cyl(g, 0.05, 0.06, 1.7, steel, x, 0.85, z, 8);
    for (const y of [0.6, 1.2]) for (const [w, d, x, z] of [[1.3, 0.04, 0, 0.65], [1.3, 0.04, 0, -0.65], [0.04, 1.3, 0.65, 0], [0.04, 1.3, -0.65, 0]]) add(g, new THREE.BoxGeometry(w, 0.04, d), steel, x, y, z);
    cyl(g, 0.98, 0.98, 0.1, steel, 0, 1.75, 0, 24);
    cyl(g, 0.86, 0.86, 1.6, c, 0, 2.6, 0, 24);
    for (const y of [2.0, 2.6, 3.2]) cyl(g, 0.885, 0.885, 0.05, mat.metal, 0, y, 0, 24, { cast: false });
    add(g, new THREE.ConeGeometry(0.98, 0.7, 24), craft('wood', '#5a3d2b'), 0, 3.75, 0);
    ball(g, 0.07, steel, 0, 4.12, 0, 1);
    return g;
  },
  rooftopUnit(p) {
    const g = new THREE.Group();
    const c = paint(p.color);
    box(g, 1.4, 0.8, 1, c, 0, 0.42, 0);
    cyl(g, 0.34, 0.34, 0.08, craft('painted', '#4a5560'), 0.25, 0.86, 0, 18);
    for (let i = -2; i <= 2; i++) add(g, new THREE.BoxGeometry(0.02, 0.5, 0.02), dark(), -0.45 + i * 0.07, 0.42, 0.505, { cast: false });
    return g;
  },

  // ---- timber ----
  shojiDoor(p) {
    const g = new THREE.Group();
    const [w] = PIECES.shojiDoor.size, H = PIECES.shojiDoor.hole[1], T = 0.16;
    const c = paint(p.color);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, H, T), c, s * (w / 2 - 0.04), H / 2, 0);
    add(g, new THREE.BoxGeometry(w + 0.1, 0.1, T + 0.02), c, 0, H - 0.05, 0);
    add(g, new THREE.BoxGeometry(w, 0.03, T), c, 0, 0.015, 0);
    // two screens, the left slid over the right: half the doorway open
    const pw = w / 2 - 0.04;
    for (const [x, z] of [[pw / 2 - 0.02, 0.035], [pw / 2 + 0.02, -0.035]]) {
      const ph = H - 0.14;
      for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.04, ph, 0.04), c, x + s * (pw / 2 - 0.02), ph / 2 + 0.03, z);
      add(g, new THREE.BoxGeometry(pw, 0.04, 0.04), c, x, ph + 0.01, z);
      add(g, new THREE.BoxGeometry(pw, 0.24, 0.04), c, x, 0.15, z);
      add(g, new THREE.BoxGeometry(pw - 0.06, ph - 0.28, 0.015), paperScreen(), x, ph / 2 + 0.15, z, { cast: false });
      for (let y = 0.6; y < ph - 0.05; y += 0.4) add(g, new THREE.BoxGeometry(pw - 0.06, 0.02, 0.03), c, x, y, z);
      for (const k of [-1, 0, 1]) add(g, new THREE.BoxGeometry(0.02, ph - 0.28, 0.03), c, x + (k * pw) / 4, ph / 2 + 0.15, z);
    }
    return g;
  },
  latticeWindow(p) {
    const g = new THREE.Group();
    const [w] = PIECES.latticeWindow.size, [y0, y1] = PIECES.latticeWindow.hole, T = 0.16;
    const c = paint(p.color);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.07, y1 - y0, T), c, s * (w / 2 - 0.035), (y0 + y1) / 2, 0);
    add(g, new THREE.BoxGeometry(w + 0.1, 0.08, T + 0.02), c, 0, y1 - 0.04, 0);
    add(g, new THREE.BoxGeometry(w + 0.14, 0.07, T + 0.1), c, 0, y0 + 0.02, 0);
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.16) add(g, new THREE.BoxGeometry(0.025, y1 - y0, 0.04), c, x, (y0 + y1) / 2, 0);
    for (let y = y0 + 0.18; y < y1 - 0.08; y += 0.18) add(g, new THREE.BoxGeometry(w, 0.025, 0.04), c, 0, y, 0);
    add(g, new THREE.BoxGeometry(w - 0.1, y1 - y0 - 0.1, 0.01), craft('paper', '#f6efdf', { transparent: true, opacity: 0.55 }), 0, (y0 + y1) / 2, -0.03, { cast: false });
    return g;
  },
  lantern(p) {
    const g = new THREE.Group();
    const c = paint(p.color);
    cyl(g, 0.3, 0.34, 0.14, c, 0, 0.07, 0, 6);
    cyl(g, 0.1, 0.12, 0.6, c, 0, 0.44, 0, 8);
    box(g, 0.52, 0.1, 0.52, c, 0, 0.78, 0);
    for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]]) add(g, new THREE.BoxGeometry(0.07, 0.32, 0.07), c, x, 0.99, z);
    add(g, new THREE.BoxGeometry(0.26, 0.24, 0.26), mat.glow, 0, 0.99, 0, { cast: false });
    const roof = add(g, new THREE.ConeGeometry(0.46, 0.3, 4), c, 0, 1.3, 0);
    roof.rotation.y = Math.PI / 4;
    ball(g, 0.07, c, 0, 1.5, 0, 1);
    return g;
  },
});

function bed(w, d) {
  return (p) => {
    const g = new THREE.Group();
    box(g, w, 0.3, d, mat.wood, 0, 0.15, 0);
    box(g, w - 0.08, 0.2, d - 0.1, white(), 0, 0.4, 0.03);
    box(g, w - 0.04, 0.08, d * 0.62, paint(p.color, 0.95), 0, 0.5, d * 0.19);
    for (let i = 0; i < Math.round(w / 0.8); i++) box(g, w / Math.round(w / 0.8) - 0.12, 0.1, 0.35, white(), -w / 2 + (i + 0.5) * (w / Math.round(w / 0.8)), 0.55, -d / 2 + 0.3);
    box(g, w, 0.95, 0.08, mat.wood, 0, 0.475, -d / 2 - 0.02);
    return g;
  };
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- painted cells: ground and floors ----------
const QUAD = [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]; // counter-clockwise from above
const BLOB = Array.from({ length: 10 }, (_, k) => [Math.cos((k / 10) * Math.PI * 2) * 0.86, Math.sin((k / 10) * Math.PI * 2) * 0.86]); // in cells
const GROUND_Y = { grass: 0.044, path: 0.046, sand: 0.048, water: 0.052 }; // each paint its own height, so they never flicker
/** One mesh for a set of cells of one look. Floors get a slab with sides. */
export function drawCells(list, look, layer, has) {
  const c = BUILD.cell;
  const y = layer === 'f' ? BUILD.floorTop : GROUND_Y[look] ?? 0.045;
  const meters = texMeters(look);
  const pos = [], uv = [];
  for (const [ix, iz] of list) {
    if (layer !== 'f') {
      // ground paint: overlapping rounded cells, so edges come out soft instead of square
      const mx = (ix + 0.5) * c, mz = (iz + 0.5) * c;
      for (let k = 0; k < BLOB.length; k++) {
        const [ax, az] = BLOB[k], [bx, bz] = BLOB[(k + 1) % BLOB.length];
        for (const [px, pz] of [[0, 0], [bx, bz], [ax, az]]) {
          const x = mx + px * c, z = mz + pz * c;
          pos.push(x, y, z);
          uv.push(x / meters, -z / meters);
        }
      }
      continue;
    }
    for (const [a, b] of QUAD) {
      const x = (ix + a) * c, z = (iz + b) * c;
      pos.push(x, y, z);
      uv.push(x / meters, -z / meters);
    }
    if (layer !== 'f') continue;
    // slab sides where the floor ends
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (has(ix + dx, iz + dz)) continue;
      const x0 = dx === 1 ? ix + 1 : dx === -1 ? ix : ix, x1 = dx === 1 ? ix + 1 : dx === -1 ? ix : ix + 1;
      const z0 = dz === 1 ? iz + 1 : dz === -1 ? iz : iz, z1 = dz === 1 ? iz + 1 : dz === -1 ? iz : iz + 1;
      const p0 = [x0 * c, z0 * c], p1 = [x1 * c, z1 * c];
      const quad = [[p0, 0], [p1, 0], [p1, y], [p0, 0], [p1, y], [p0, y]];
      for (const [[qx, qz], qy] of quad) { pos.push(qx, qy, qz); uv.push((qx + qz) / meters, qy / meters); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, surface(look));
  mesh.receiveShadow = true;
  mesh.castShadow = layer === 'f';
  return mesh;
}

// ---------- roofs: a hip roof over any room shape ----------
/**
 * `cells` is a Set of 'ix,iz' inside one room; `style` comes from its walls (WALL_MATS.roof):
 * hip (stitched felt), curved (clay tiles with turned-up eaves), flat (a slab with a parapet
 * lip) or castle (a stone deck with battlements). Returned ready for the ground storey: its
 * `userData.baseY` is where it sits; lift it by the storey's height.
 */
export function drawRoof(cells, style = 'hip', color) {
  if (style === 'flat' || style === 'castle') return flatRoof(cells, style, color);
  const curved = style === 'curved';
  color ||= curved ? '#55606a' : '#c9563c';
  const c = BUILD.cell, { slope, maxRise } = BUILD.roof;
  const overhang = curved ? 2 : BUILD.roof.overhang;
  // grow the room by the overhang
  let grown = new Set(cells);
  for (let k = 0; k < overhang; k++) {
    const next = new Set(grown);
    for (const key of grown) {
      const [ix, iz] = key.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) next.add(`${ix + dx},${iz + dz}`);
    }
    grown = next;
  }
  // corner heights: chessboard distance from the edge gives hip roofs
  const inside = (ix, iz) => grown.has(`${ix},${iz}`);
  const cornerIn = (x, z) => inside(x - 1, z - 1) && inside(x, z - 1) && inside(x - 1, z) && inside(x, z);
  const dist = new Map(), queue = [];
  for (const key of grown) {
    const [ix, iz] = key.split(',').map(Number);
    for (const [x, z] of [[ix, iz], [ix + 1, iz], [ix, iz + 1], [ix + 1, iz + 1]]) {
      const k = `${x},${z}`;
      if (dist.has(k)) continue;
      if (!cornerIn(x, z)) { dist.set(k, 0); queue.push([x, z]); }
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, z] = queue[qi], d = dist.get(`${x},${z}`);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const k = `${x + dx},${z + dz}`;
      if (dist.has(k) || !cornerIn(x + dx, z + dz)) continue;
      dist.set(k, d + 1);
      queue.push([x + dx, z + dz]);
    }
  }
  const straight = (d) => Math.min(maxRise, d * c * slope);
  // curved: shallow at the eaves, steep toward the ridge, like pressed clay tiles on a temple
  const rise = (d) => (curved ? maxRise * 0.92 * Math.min(1, (d * c * slope * 1.3) / (maxRise * 0.92)) ** 1.7 : straight(d));
  const hAt = (x, z) => rise(dist.get(`${x},${z}`) || 0);
  const pos = [], uv = [];
  for (const key of grown) {
    const [ix, iz] = key.split(',').map(Number);
    const h00 = hAt(ix, iz), h10 = hAt(ix + 1, iz), h11 = hAt(ix + 1, iz + 1), h01 = hAt(ix, iz + 1);
    // split along the diagonal that keeps ridges and hips crisp
    const tris = Math.abs(h00 - h11) <= Math.abs(h10 - h01)
      ? [[0, 0, h00], [0, 1, h01], [1, 1, h11], [0, 0, h00], [1, 1, h11], [1, 0, h10]]
      : [[0, 0, h00], [0, 1, h01], [1, 0, h10], [1, 0, h10], [0, 1, h01], [1, 1, h11]];
    for (const [a, b, h] of tris) {
      const x = (ix + a) * c, z = (iz + b) * c;
      pos.push(x, h, z);
      uv.push(x / 0.9, (z + h) / 0.9);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = craft(curved ? 'clayTile' : 'stitch', color, { side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = BUILD.wall.height - rise(overhang) + 0.05;
  mesh.userData.baseY = mesh.position.y;
  return mesh;
}

/** A flat roof: a deck over the room and a lip (or battlements) round its edge. */
function flatRoof(cells, style, color) {
  const castle = style === 'castle';
  color ||= castle ? '#a39a8b' : '#6a737a';
  const c = BUILD.cell, top = 0.14;
  const g = new THREE.Group();
  const deck = castle ? craft('clayTile', color) : craft('clay', '#c9c6bf');
  const edge = castle ? deck : craft('painted', color);
  const pos = [];
  const has = (ix, iz) => cells.has(`${ix},${iz}`);
  const edges = [];
  for (const key of cells) {
    const [ix, iz] = key.split(',').map(Number);
    for (const [a, b] of QUAD) pos.push((ix + a) * c, top, (iz + b) * c);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(ix + dx, iz + dz)) edges.push([ix, iz, dx, dz]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  add(g, geo, deck, 0, 0, 0);
  // a slab under the deck, so it reads as thick from below
  const under = add(g, geo.clone(), deck, 0, -top, 0, { cast: false });
  under.scale.y = -1;
  for (const [ix, iz, dx, dz] of edges) {
    const x = dx ? (dx > 0 ? ix + 1 : ix) * c : (ix + 0.5) * c;
    const z = dz ? (dz > 0 ? iz + 1 : iz) * c : (iz + 0.5) * c;
    if (castle) {
      add(g, new THREE.BoxGeometry(dx ? 0.34 : c + 0.01, 0.3, dx ? c + 0.01 : 0.34), edge, x, top + 0.15, z);
      if (!((ix + iz) & 1)) merlon(g, dx ? 0.36 : c * 0.9, 0.55, dx ? c * 0.9 : 0.36, edge, x, top + 0.55, z);
    } else {
      add(g, new THREE.BoxGeometry(dx ? 0.14 : c + 0.01, 0.4, dx ? c + 0.01 : 0.14), edge, x, top + 0.14, z);
    }
  }
  mergeStatic(g);
  g.position.y = BUILD.wall.height - 0.08;
  g.userData.baseY = g.position.y;
  return g;
}

/** What an upstairs floor is made of, from the walls of its room. */
export const SLAB_LOOK = { hip: 'planks', castle: 'stoneFloor', flat: 'concrete', curved: 'tatami' };

/** A piece's group, ready to place. Doors and windows are drawn by their wall. */
export function drawPiece(p, openings = []) {
  const def = PIECES[p.type];
  if (!p.color && def.color) p = { ...p, color: def.color };
  fam = def?.craft || 'painted';
  const g = def.kind === 'wall' ? drawWall(p, openings) : (DRAW[p.type] || MARKET_DRAW[p.type] || DRAW.rock)(p);
  mergeStatic(g); // one mesh per material: a tall glass tower stays a few hundred draws
  return g;
}

export { cellMid };
