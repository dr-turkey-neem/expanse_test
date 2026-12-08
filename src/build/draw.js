// How built things look: every piece is made of a craft (felt, clay, toy or painted wood,
// cardboard, knitted wool, paper, cork; see src/world/craft.js), in the player's color.
// Each builder gets a piece and returns a group in the piece's own space (origin on the
// ground at its middle, +x along its width, +z along its depth).
import * as THREE from 'three';
import { BUILD } from '../config.js';
import { PIECES, WALL_MATS } from './catalog.js';
import { M, mat, add, box, cyl, ball, buttonFlower } from '../world/props.js';
import { rng } from '../world/textures.js';
import { craft, plain, CRAFTS } from '../world/craft.js';
import { cellMid } from './model.js';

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
};
const FLOORS = new Set(['planks', 'tiles', 'stoneFloor', 'cork', 'feltFloor', 'cardFloor']);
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
export function drawWall(p, openings) {
  const g = new THREE.Group();
  const { height: H, thick: T } = BUILD.wall;
  const W = wallLook(p);
  const m = craft(W.craft, W.color);
  const L = p.len + T; // ends overlap so corners close
  const seg = (x0, x1, y0, y1) => {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    const mesh = add(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, T), m, (x0 + x1) / 2, (y0 + y1) / 2, 0);
    mesh.userData.wallPart = true;
  };
  const holes = openings
    .map((o) => ({ o, w: PIECES[o.type].size[0] }))
    .sort((a, b) => a.o.t - b.o.t);
  let cursor = -L / 2;
  for (const { o, w } of holes) {
    const a = o.t - w / 2, b = o.t + w / 2;
    seg(cursor, a, 0, H);
    if (o.type === 'door') seg(a, b, BUILD.door.height, H);
    else { seg(a, b, 0, BUILD.window.sill); seg(a, b, BUILD.window.top, H); }
    cursor = b;
  }
  seg(cursor, L / 2, 0, H);
  box(g, L + 0.02, 0.05, T + 0.03, mat.trimDark, 0, H + 0.02, 0);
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
    const g = new THREE.Group();
    const c = paint(p.color, 0.6);
    for (const s of [-1, 1]) box(g, 0.05, 1.6, 0.4, c, s * 0.78, 0.8, 0);
    for (let i = 0; i < 4; i++) {
      box(g, 1.56, 0.04, 0.38, c, 0, 0.05 + i * 0.5, 0);
      if (i < 3) for (let k = 0; k < 4; k++) box(g, 0.26, 0.36, 0.04, mat.catalog[(i * 4 + k) % mat.catalog.length], -0.54 + k * 0.36, 0.25 + i * 0.5, -0.1, { cast: false });
    }
    return g;
  },
};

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
/** `cells` is a Set of 'ix,iz' inside one room. Returns a mesh whose base sits at y = 0 (lift it to the wall top). */
export function drawRoof(cells, color = '#c9563c') {
  const c = BUILD.cell, { slope, maxRise, overhang } = BUILD.roof;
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
  const hAt = (x, z) => Math.min(maxRise, (dist.get(`${x},${z}`) || 0) * c * slope);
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
  const m = craft('stitch', color, { side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.y = BUILD.wall.height - overhang * c * slope + 0.05;
  mesh.userData.baseY = mesh.position.y;
  return mesh;
}

/** A piece's group, ready to place. Doors and windows are drawn by their wall. */
export function drawPiece(p, openings = []) {
  const def = PIECES[p.type];
  fam = def?.craft || 'painted';
  const g = def.kind === 'wall' ? drawWall(p, openings) : (DRAW[p.type] || DRAW.rock)(p);
  return g;
}

export { cellMid };
