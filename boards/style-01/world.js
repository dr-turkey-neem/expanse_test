// The test block from the diagram, built from simple shapes:
//   plot 1 (top-left), 2 (top-right), 3 (bottom-right), 4 (bottom-left),
//   shared edges 1-2, 2-3, 3-4, 1-4 between them, the plaza in the middle,
//   and plot 1's three expansion tiers (10 / 100 / 1000 coins) out into the wild.
import * as THREE from 'three';
import { tex, label, rng } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CELL = 12;

// ---------- materials: every one is registered so a look can tint it ----------
const registry = [];

export function M(key, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...opts });
  m.userData.key = key;
  m.userData.baseColor = m.color.clone();
  m.userData.baseRough = m.roughness;
  m.userData.baseEmissive = m.emissiveIntensity;
  registry.push(m);
  return m;
}

export function applyLookToMaterials(look) {
  const white = new THREE.Color(1, 1, 1);
  for (const m of registry) {
    const k = m.userData.key;
    const tint = look.tints[k] ? new THREE.Color(look.tints[k]) : white;
    m.color.copy(m.userData.baseColor).multiply(tint);
    if (look.lift) m.color.lerp(white, look.lift);
    m.roughness = look.matte && k !== 'water' && k !== 'glass' ? Math.max(m.userData.baseRough, look.matte) : m.userData.baseRough;
    if (k === 'glow') m.emissiveIntensity = look.glow;
  }
}

// ---------- tiny helpers ----------
function add(parent, geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
const box = (p, w, h, d, mat, x, y, z, o) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
const cyl = (p, rt, rb, h, mat, x, y, z, seg = 16, o) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o);
const ball = (p, r, mat, x, y, z, detail = 2, o) => add(p, new THREE.IcosahedronGeometry(r, detail), mat, x, y, z, o);
function group(parent, x = 0, z = 0, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  return g;
}
function ground(parent, w, d, mat, x, z, y = 0.02) {
  const m = add(parent, new THREE.PlaneGeometry(w, d), mat, x, y, z, { cast: false });
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ---------- shared materials ----------
const mat = {};
function makeMaterials() {
  mat.meadow = M('meadow', { map: tex('meadow', 60), roughness: 1 });
  mat.grass = M('grass', { map: tex('grass', 3), roughness: 1 });
  mat.grassEdge = M('grass', { map: tex('grass', 3), roughness: 1 });
  mat.cobble = M('cobble', { map: tex('cobble', 1, 4) });
  mat.cobbleWide = M('cobble', { map: tex('cobble', 3, 3) });
  mat.pavers = M('pavers', { map: tex('pavers', 3) });
  mat.soil = M('soil', { map: tex('soil', 1) , roughness: 1 });
  mat.curb = M('stone', { map: tex('stone', 4, 1) });
  mat.stone = M('stone', { map: tex('stone', 1) });
  mat.hedge = M('hedge', { color: '#5f8a4a', map: tex('grass', 2, 1), roughness: 1 });
  mat.leaf = M('leaf', { color: '#6f9a4f', roughness: 0.9 });
  mat.leafDark = M('leaf', { color: '#4f7a3f', roughness: 0.9 });
  mat.leafWarm = M('leafWarm', { color: '#a7a245', roughness: 0.9 });
  mat.trunk = M('wood', { color: '#6b4a32', roughness: 0.95 });
  mat.wood = M('wood', { color: '#a7764c', roughness: 0.7 });
  mat.woodDark = M('wood', { color: '#6e4b33', roughness: 0.7 });
  mat.plaster = M('plaster', { map: tex('plaster', 2, 1) });
  mat.brick = M('brick', { map: tex('brick', 2, 1) });
  mat.planks = M('planks', { map: tex('planks', 2) , roughness: 0.6 });
  mat.trim = M('trim', { color: '#efe6d4', roughness: 0.6 });
  mat.trimDark = M('trim', { color: '#3e4f4b', roughness: 0.6 });
  mat.roof = M('roof', { map: tex('roof', 2) });
  mat.roofSlate = M('roofSlate', { color: '#5a6670', map: tex('roof', 2), roughness: 0.8 });
  mat.glass = M('glass', { color: '#cfe8ef', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
  mat.water = M('water', { color: '#5e9fb2', roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.85 });
  mat.metal = M('metal', { color: '#3a3f3e', roughness: 0.45, metalness: 0.6 });
  mat.glow = M('glow', { color: '#fff3d6', emissive: '#ffd79a', emissiveIntensity: 0.6 });
  mat.fabric = M('fabric', { color: '#4f7f8c', roughness: 0.95 });
  mat.fabricWarm = M('fabric', { color: '#c9824f', roughness: 0.95 });
  mat.cushion = M('fabric', { color: '#e9dcc3', roughness: 0.95 });
  mat.rug = M('fabric', { map: tex('rug', 1), roughness: 1 });
  mat.pot = M('pot', { color: '#b56a45', roughness: 0.8 });
  mat.awning = M('awning', { map: tex('awning', 1), roughness: 0.9 });
  mat.rope = M('rope', { color: '#d8c49a', roughness: 1 });
  mat.flowerColors = ['#e86f6f', '#f2c14e', '#f4f0e6', '#b88ad8', '#ef9bb8', '#e8884a'].map((c) => M('flower', { color: c, roughness: 0.8 }));
  mat.catalog = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#8e6cc9', '#2f7d6d', '#e0629a', '#3b5b92'].map((c) => M('catalog', { color: c, roughness: 0.5 }));
}

// ---------- props ----------
function tree(p, x, z, s, r) {
  const g = group(p, x, z, r() * 6);
  cyl(g, 0.12 * s, 0.18 * s, 1.6 * s, mat.trunk, 0, 0.8 * s, 0, 8);
  const lm = [mat.leaf, mat.leafDark, mat.leafWarm][Math.floor(r() * 2.4)];
  ball(g, 1.0 * s, lm, 0, 2.2 * s, 0, 2);
  ball(g, 0.75 * s, lm, 0.55 * s, 1.85 * s, 0.2 * s, 2);
  ball(g, 0.7 * s, lm, -0.45 * s, 2.0 * s, -0.3 * s, 2);
  return g;
}
function bush(p, x, z, s, m = mat.leafDark) {
  const b = ball(p, 0.5 * s, m, x, 0.35 * s, z, 2);
  b.scale.y = 0.75;
}
function rock(p, x, z, s, r) {
  const m = add(p, new THREE.DodecahedronGeometry(0.4 * s, 0), mat.stone, x, 0.15 * s, z);
  m.rotation.set(r() * 3, r() * 3, r() * 3);
  m.scale.y = 0.6;
}
function flowers(p, x, z, w, d, r, n = 40) {
  box(p, w, 0.22, d, mat.soil, x, 0.11, z);
  const geo = new THREE.IcosahedronGeometry(0.09, 1);
  for (let i = 0; i < n; i++) {
    const m = mat.flowerColors[Math.floor(r() * mat.flowerColors.length)];
    add(p, geo, m, x + (r() - 0.5) * (w - 0.2), 0.3 + r() * 0.12, z + (r() - 0.5) * (d - 0.2), { cast: false });
  }
  for (let i = 0; i < n / 3; i++) bush(p, x + (r() - 0.5) * (w - 0.3), z + (r() - 0.5) * (d - 0.3), 0.35, mat.leaf);
}
function bench(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 1.6, 0.08, 0.45, mat.wood, 0, 0.45, 0);
  box(g, 1.6, 0.4, 0.06, mat.wood, 0, 0.7, -0.22);
  for (const sx of [-0.7, 0.7]) box(g, 0.08, 0.45, 0.4, mat.metal, sx, 0.22, 0);
}
function lampPost(p, x, z) {
  cyl(p, 0.05, 0.07, 3, mat.metal, x, 1.5, z, 8);
  ball(p, 0.17, mat.glow, x, 3.1, z, 1, { cast: false });
  cyl(p, 0.22, 0.05, 0.12, mat.metal, x, 3.3, z, 8);
}
function sign(p, x, z, rot, text, sub, opts = {}) {
  const g = group(p, x, z, rot);
  box(g, 0.09, 1.3, 0.09, mat.woodDark, 0, 0.65, 0);
  const face = new THREE.MeshStandardMaterial({ map: label(text, { sub, ...opts }), roughness: 0.8 });
  box(g, 1.4, 0.7, 0.06, [mat.wood, mat.wood, mat.wood, mat.wood, face, mat.wood], 0, 1.35, 0.06);
  return g;
}
function plant(p, x, z, s = 1) {
  cyl(p, 0.16 * s, 0.12 * s, 0.32 * s, mat.pot, x, 0.16 * s, z, 12);
  ball(p, 0.3 * s, mat.leaf, x, 0.55 * s, z, 1);
}

// ---------- furniture ----------
function sofa(p, x, z, rot, m = mat.fabric) {
  const g = group(p, x, z, rot);
  box(g, 2.0, 0.42, 0.85, m, 0, 0.21, 0);
  box(g, 2.0, 0.5, 0.2, m, 0, 0.62, -0.33);
  for (const sx of [-0.92, 0.92]) box(g, 0.18, 0.62, 0.85, m, sx, 0.31, 0);
  for (const sx of [-0.45, 0.45]) box(g, 0.85, 0.12, 0.6, mat.cushion, sx, 0.48, 0.05);
}
function table(p, x, z, w, d, h = 0.75) {
  box(p, w, 0.06, d, mat.wood, x, h, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(p, 0.06, h, 0.06, mat.woodDark, x + sx * (w / 2 - 0.08), h / 2, z + sz * (d / 2 - 0.08));
}
function chair(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 0.45, 0.05, 0.45, mat.wood, 0, 0.46, 0);
  box(g, 0.45, 0.5, 0.05, mat.wood, 0, 0.72, -0.2);
  for (const sx of [-0.18, 0.18]) for (const sz of [-0.18, 0.18]) box(g, 0.04, 0.46, 0.04, mat.woodDark, sx, 0.23, sz);
}
/** The personal catalog: a shelf of experiences the owner picked. */
function catalogShelf(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 1.8, 1.9, 0.4, mat.woodDark, 0, 0.95, 0);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const m = mat.catalog[(row * 5 + i * 3) % mat.catalog.length];
      const b = box(g, 0.2, 0.38 + ((i + row) % 3) * 0.04, 0.3, m, -0.6 + i * 0.3, 0.32 + row * 0.6, 0.05);
      b.rotation.z = i === 4 ? 0.18 : 0;
    }
  }
  return g;
}
function floorLamp(p, x, z) {
  cyl(p, 0.15, 0.15, 0.04, mat.metal, x, 0.02, z, 12);
  cyl(p, 0.02, 0.02, 1.5, mat.metal, x, 0.75, z, 6);
  cyl(p, 0.16, 0.25, 0.3, mat.glow, x, 1.55, z, 16, { cast: false });
}
function rug(p, x, z, w, d) {
  const m = add(p, new THREE.PlaneGeometry(w, d), mat.rug, x, 0.075, z, { cast: false });
  m.rotation.x = -Math.PI / 2;
}

// ---------- house: walls with door/window openings, a roof that lifts, cutaway walls ----------
const H = 2.7, T = 0.18;

function wallSide(parent, len, openings, wallMat) {
  const g = new THREE.Group();
  parent.add(g);
  const list = [...openings].sort((a, b) => a.at - b.at);
  let cursor = -len / 2;
  const solid = (a, b, y0 = 0, y1 = H) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    box(g, b - a, y1 - y0, T, wallMat, (a + b) / 2, (y0 + y1) / 2, 0);
  };
  for (const o of list) {
    const a = o.at - o.w / 2, b = o.at + o.w / 2;
    solid(cursor, a);
    if (o.type === 'door') {
      solid(a, b, 2.15, H);
      box(g, o.w + 0.12, 0.1, T + 0.04, mat.trim, o.at, 2.18, 0);
      const hinge = new THREE.Group();
      hinge.position.set(a + 0.03, 0, T / 2);
      hinge.rotation.y = -0.6;
      g.add(hinge);
      box(hinge, o.w - 0.06, 2.1, 0.05, mat.woodDark, (o.w - 0.06) / 2, 1.06, 0);
    } else {
      solid(a, b, 0, 0.95);
      solid(a, b, 2.05, H);
      box(g, o.w, 1.1, 0.02, mat.glass, o.at, 1.5, 0, { cast: false });
      box(g, o.w + 0.1, 0.07, T + 0.08, mat.trim, o.at, 0.95, 0);
      box(g, o.w + 0.1, 0.07, T + 0.04, mat.trim, o.at, 2.05, 0);
      box(g, 0.05, 1.1, T + 0.03, mat.trim, o.at, 1.5, 0);
    }
    cursor = b;
  }
  solid(cursor, len / 2);
  box(g, len, 0.05, T + 0.03, mat.trimDark, 0, H + 0.02, 0);
  return g;
}

function house(parent, { x, z, w, d, rot = 0, wall = mat.plaster, roof = mat.roof, openings = {} }) {
  const g = group(parent, x, z, rot);
  const planks = mat.planks;
  box(g, w, 0.05, d, planks, 0, 0.025, 0, { cast: false });
  const sides = [];
  const defs = {
    s: { len: w + T, pos: [0, d / 2], rot: 0 },
    n: { len: w + T, pos: [0, -d / 2], rot: Math.PI },
    e: { len: d - T, pos: [w / 2, 0], rot: Math.PI / 2 },
    w: { len: d - T, pos: [-w / 2, 0], rot: -Math.PI / 2 },
  };
  for (const [k, def] of Object.entries(defs)) {
    const side = wallSide(g, def.len, openings[k] || [], wall);
    side.position.set(def.pos[0], 0, def.pos[1]);
    side.rotation.y = def.rot;
    sides.push({ g: side, normal: new THREE.Vector3(), h: 1 });
  }
  // gable roof
  const over = 0.45, rise = 1.5;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - over, 0);
  shape.lineTo(w / 2 + over, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const rg = new THREE.ExtrudeGeometry(shape, { depth: d + over * 2, bevelEnabled: false });
  rg.translate(0, 0, -(d + over * 2) / 2);
  const roofMesh = add(g, rg, roof, 0, H + 0.04, 0);
  roofMesh.userData.dynamic = true;
  for (const s of sides) s.g.userData.dynamic = true;
  return { group: g, sides, roof: roofMesh, roofY: H + 0.04, w, d };
}

function greenhouse(parent, x, z, rot) {
  const g = group(parent, x, z, rot);
  const w = 4, d = 3, h = 2.4;
  box(g, w, 0.05, d, mat.stone, 0, 0.025, 0, { cast: false });
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) box(g, 0.06, h, 0.06, mat.trim, (sx * w) / 2, h / 2, (sz * d) / 2);
  box(g, w, h, 0.02, mat.glass, 0, h / 2, -d / 2, { cast: false });
  box(g, w, h, 0.02, mat.glass, 0, h / 2, d / 2, { cast: false });
  box(g, 0.02, h, d, mat.glass, -w / 2, h / 2, 0, { cast: false });
  box(g, 0.02, h, d, mat.glass, w / 2, h / 2, 0, { cast: false });
  const r = rng(5);
  flowers(g, -0.9, 0, 1.2, 2.2, r, 30);
  flowers(g, 0.9, 0, 1.2, 2.2, r, 30);
}

function fountain(p, x, z) {
  const prof = [
    new THREE.Vector2(0, 0), new THREE.Vector2(2.2, 0), new THREE.Vector2(2.3, 0.45),
    new THREE.Vector2(2.0, 0.5), new THREE.Vector2(1.95, 0.15), new THREE.Vector2(0, 0.15),
  ];
  add(p, new THREE.LatheGeometry(prof, 40), mat.stone, x, 0.01, z);
  const water = add(p, new THREE.CircleGeometry(1.96, 40), mat.water, x, 0.38, z, { cast: false });
  water.rotation.x = -Math.PI / 2;
  cyl(p, 0.22, 0.3, 1.3, mat.stone, x, 0.8, z, 16);
  const bowl = [new THREE.Vector2(0, 0), new THREE.Vector2(0.9, 0.25), new THREE.Vector2(0.95, 0.35), new THREE.Vector2(0.8, 0.33), new THREE.Vector2(0, 0.15)];
  add(p, new THREE.LatheGeometry(bowl, 32), mat.stone, x, 1.45, z);
  const spout = add(p, new THREE.ConeGeometry(0.12, 0.6, 12), mat.water, x, 2.0, z, { cast: false });
  spout.userData.dynamic = true;
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const ring = add(p, new THREE.RingGeometry(0.9, 0.96, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }), x, 0.39, z, { cast: false, receive: false });
    ring.rotation.x = -Math.PI / 2;
    ring.userData.phase = i / 3;
    ring.userData.dynamic = true;
    ripples.push(ring);
  }
  return { spout, ripples };
}

function storefront(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 5, 0.05, 2.4, mat.stone, 0, 0.025, 0, { cast: false });
  box(g, 5, 2.8, 0.2, mat.brick, 0, 1.4, -1.1);
  for (const sx of [-2.4, 2.4]) box(g, 0.2, 2.8, 2.4, mat.brick, sx, 1.4, 0);
  box(g, 5.2, 0.15, 2.8, mat.trimDark, 0, 2.9, 0);
  const aw = box(g, 5.2, 0.06, 1.4, mat.awning, 0, 2.55, 1.6);
  aw.rotation.x = 0.35;
  const titles = [
    ['Moss Racers', 'race snails · 4 players', '#2f7d6d', '#f3ead8'],
    ['Lantern Street', 'night market sim', '#3b5b92', '#f6e7b8'],
    ['Tiny Ferry', 'co-op puzzle', '#c9824f', '#fff6e6'],
  ];
  titles.forEach(([t, s, bg, fg], i) => {
    const face = new THREE.MeshStandardMaterial({ map: label(t, { sub: s, bg, fg, w: 384, h: 512 }), roughness: 0.6 });
    box(g, 1.15, 1.55, 0.05, [mat.trim, mat.trim, mat.trim, mat.trim, face, mat.trim], -1.45 + i * 1.45, 1.35, -0.97);
  });
  const signFace = new THREE.MeshStandardMaterial({ map: label('The Shop', { sub: 'try something new', w: 512, h: 160 }), roughness: 0.7 });
  box(g, 2.4, 0.6, 0.08, [mat.trim, mat.trim, mat.trim, mat.trim, signFace, mat.trim], 0, 3.35, 0.2);
  table(g, 0, 0.3, 1.6, 0.7, 0.9);
  for (let i = 0; i < 6; i++) box(g, 0.18, 0.28, 0.24, mat.catalog[i], -0.6 + i * 0.24, 1.07, 0.3);
}

// ---------- the block ----------
export function buildWorld(scene) {
  makeMaterials();
  const world = new THREE.Group();
  scene.add(world);
  const r = rng(42);
  const houses = [];

  // wild meadow under everything
  ground(world, 600, 600, mat.meadow, 0, 0, 0);

  const C = CELL, half = C / 2 - 0.15;
  const cells = {
    p1: [-C, -C], p2: [C, -C], p3: [C, C], p4: [-C, C],
    e12: [0, -C], e23: [C, 0], e34: [0, C], e14: [-C, 0], plaza: [0, 0],
  };
  const isPlot = (k) => k[0] === 'p' && k !== 'plaza';

  for (const [k, [cx, cz]] of Object.entries(cells)) {
    ground(world, C - 0.3, C - 0.3, k === 'plaza' ? mat.pavers : isPlot(k) ? mat.grass : mat.grassEdge, cx, cz);
    // curbs, with a gap toward every neighbouring cell; plots get a hedge on their outer sides
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx * C, nz = cz + dz * C;
      const inside = Math.abs(nx) <= C && Math.abs(nz) <= C;
      const ex = cx + dx * half, ez = cz + dz * half;
      const along = dx === 0;
      if (inside) {
        for (const s of [-1, 1]) {
          const off = s * (C / 4 + 0.55);
          box(world, along ? C / 2 - 1.1 : 0.25, 0.12, along ? 0.25 : C / 2 - 1.1, mat.curb, ex + (along ? off : 0), 0.06, ez + (along ? 0 : off));
        }
      } else if (isPlot(k)) {
        box(world, along ? C - 0.3 : 0.5, 0.75, along ? 0.5 : C - 0.3, mat.hedge, ex, 0.375, ez);
      } else {
        box(world, along ? C - 0.3 : 0.25, 0.12, along ? 0.25 : C - 0.3, mat.curb, ex, 0.06, ez);
      }
    }
  }

  // paths across the shared edges: plot to plot, and edge to plaza
  const path = (w, d, x, z) => ground(world, w, d, w > d ? mat.cobbleWide : mat.cobble, x, z, 0.03);
  path(C, 1.8, 0, -C); path(1.8, C / 2, 0, -C + C / 4);
  path(C, 1.8, 0, C); path(1.8, C / 2, 0, C - C / 4);
  path(1.8, C, -C, 0); path(C / 2, 1.8, -C + C / 4, 0);
  path(1.8, C, C, 0); path(C / 2, 1.8, C - C / 4, 0);

  // ---- plot 1: the hero home ----
  {
    const [px, pz] = cells.p1;
    const h = house(world, {
      x: px - 0.8, z: pz - 1.2, w: 7, d: 5.5,
      openings: { s: [{ at: 1.6, w: 1.0, type: 'door' }, { at: -1.6, w: 1.5, type: 'window' }], e: [{ at: 0, w: 1.5, type: 'window' }], w: [{ at: -0.5, w: 1.2, type: 'window' }] },
    });
    houses.push(h);
    const g = h.group;
    rug(g, -1.2, 0.4, 2.6, 1.9);
    sofa(g, -1.2, -1.6, 0);
    table(g, -1.2, 0.4, 1.1, 0.6, 0.42);
    catalogShelf(g, 3.1, -1.0, -Math.PI / 2);
    table(g, 1.6, -0.6, 1.2, 0.8);
    chair(g, 1.6, -1.25, 0);
    chair(g, 1.6, 0.05, Math.PI);
    floorLamp(g, -2.9, -2.2);
    plant(g, 3.0, 2.2, 1.1);
    plant(g, -3.0, 2.2, 0.9);
    // porch: columns and a pergola in front of the door
    for (const sx of [0.4, 2.8]) {
      cyl(world, 0.13, 0.15, 2.5, mat.trim, px - 0.8 + sx, 1.25, pz - 1.2 + 2.75 + 1.6, 16);
      box(world, 0.4, 0.12, 0.4, mat.trim, px - 0.8 + sx, 0.06, pz - 1.2 + 2.75 + 1.6);
    }
    for (let i = 0; i < 6; i++) box(world, 0.08, 0.12, 1.8, mat.wood, px - 0.8 + 0.4 + i * 0.48, 2.56, pz - 1.2 + 2.75 + 0.9);
    box(world, 2.8, 0.14, 0.14, mat.wood, px - 0.8 + 1.6, 2.45, pz - 1.2 + 2.75 + 1.6);
    path(1.0, 2.4, px + 0.8, pz + 3.9);
    flowers(world, px - 3.5, pz + 3.8, 3.2, 1.0, r, 36);
    tree(world, px - 4.5, pz + 4.6, 0.8, r);
    bush(world, px + 4.4, pz + 2.0, 1.1);
    bush(world, px + 4.6, pz - 4.5, 1.3);
    sign(world, px + 3.3, pz + 4.6, -0.3, 'Your place', 'plot 1');
  }

  // ---- plot 2: a brick cottage ----
  {
    const [px, pz] = cells.p2;
    const h = house(world, {
      x: px + 0.8, z: pz - 1.0, w: 5.5, d: 5, wall: mat.brick, roof: mat.roofSlate,
      openings: { s: [{ at: -1.2, w: 1.0, type: 'door' }, { at: 1.2, w: 1.3, type: 'window' }], w: [{ at: 0, w: 1.3, type: 'window' }] },
    });
    houses.push(h);
    sofa(h.group, 0.6, -1.4, 0, mat.fabricWarm);
    table(h.group, -1.3, -0.5, 1.0, 1.0);
    chair(h.group, -1.3, 0.2, Math.PI);
    floorLamp(h.group, 2.2, -1.9);
    flowers(world, px - 3.5, pz + 4.0, 2.0, 2.0, r, 40);
    flowers(world, px + 3.5, pz + 4.2, 3.0, 1.0, r, 30);
    tree(world, px + 4.3, pz - 4.3, 1.0, r);
    sign(world, px - 1.0, pz + 4.7, 0.2, 'Mika', 'plot 2');
  }

  // ---- plot 3: a garden and greenhouse ----
  {
    const [px, pz] = cells.p3;
    greenhouse(world, px + 1.5, pz + 1.0, 0.1);
    flowers(world, px - 3.0, pz - 2.5, 2.4, 1.2, r, 36);
    flowers(world, px - 3.0, pz - 0.5, 2.4, 1.2, r, 36);
    tree(world, px + 4.2, pz + 4.4, 1.1, r);
    tree(world, px - 3.5, pz + 3.8, 0.9, r);
    bench(world, px + 0.8, pz - 3.8, Math.PI);
    sign(world, px - 4.2, pz - 4.5, 0.6, 'Ren', 'plot 3');
  }

  // ---- plot 4: empty, waiting for a friend ----
  {
    const [px, pz] = cells.p4;
    sign(world, px, pz, 0.25, 'Invite a friend', 'this plot is free', { bg: '#fff6e6' });
    for (let i = 0; i < 3; i++) box(world, 1.2, 0.12, 0.9, mat.wood, px + 2.5, 0.06 + i * 0.14, pz + 2.6);
    for (let i = 0; i < 4; i++) box(world, 0.5, 0.25, 0.25, mat.brick, px + 2.2 + (i % 2) * 0.55, 0.55 + Math.floor(i / 2) * 0.26, pz + 2.6);
    rock(world, px - 3.8, pz + 3.5, 1.3, r);
    bush(world, px - 4.2, pz - 4.0, 1.0);
  }

  // ---- shared edges: built by the two neighbours ----
  {
    // 1-2: flower arch and bench
    const [ex, ez] = cells.e12;
    for (const sx of [-0.9, 0.9]) cyl(world, 0.07, 0.07, 2.4, mat.trim, ex + 2.5, 1.2, ez + sx, 8);
    const arch = add(world, new THREE.TorusGeometry(0.9, 0.07, 8, 24, Math.PI), mat.trim, ex + 2.5, 2.4, ez);
    arch.rotation.y = Math.PI / 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 13) * Math.PI;
      ball(world, 0.12, mat.flowerColors[i % 5], ex + 2.5, 2.4 + Math.sin(a) * 0.9, ez + Math.cos(a) * 0.9, 1, { cast: false });
    }
    bench(world, ex - 2.5, ez - 2.6, 0);
    flowers(world, ex - 2.5, ez - 4.4, 3.5, 1.0, r, 30);
    flowers(world, ex + 3.5, ez - 4.4, 3.0, 1.0, r, 26);
    // 1-4: vegetable rows
    const [fx, fz] = cells.e14;
    for (let i = 0; i < 4; i++) {
      box(world, 0.9, 0.25, 4, mat.soil, fx - 4.5 + i * 1.3, 0.125, fz - 3.2);
      for (let j = 0; j < 6; j++) bush(world, fx - 4.5 + i * 1.3, fz - 4.8 + j * 0.65, 0.4, i % 2 ? mat.leafWarm : mat.leaf);
    }
    tree(world, fx + 3.6, fz + 3.6, 0.9, r);
    // 2-3: a pond
    const [gx, gz] = cells.e23;
    const pond = add(world, new THREE.CircleGeometry(2.0, 32), mat.water, gx + 2.8, 0.05, gz - 2.8, { cast: false });
    pond.rotation.x = -Math.PI / 2;
    pond.scale.x = 1.2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rock(world, gx + 2.8 + Math.cos(a) * 2.5, gz - 2.8 + Math.sin(a) * 2.1, 0.7 + r() * 0.4, r);
    }
    // 3-4: picnic table
    const [hx, hz] = cells.e34;
    table(world, hx - 3, hz + 2.8, 2.0, 0.9);
    bench(world, hx - 3, hz + 2.1, Math.PI);
    bench(world, hx - 3, hz + 3.5, 0);
    tree(world, hx + 3.5, hz + 3.5, 1.0, r);
  }

  // ---- the plaza ----
  const fx = fountain(world, 0, 0);
  for (const [x, z, rr] of [[-3.8, -3.8, Math.PI / 4], [3.8, 3.8, (-3 * Math.PI) / 4], [-3.8, 3.8, (3 * Math.PI) / 4]]) bench(world, x, z, rr);
  for (const [x, z] of [[-4.8, -2.2], [4.8, 2.2], [-2.2, 4.8], [2.2, 4.8]]) lampPost(world, x, z);
  for (const [x, z] of [[-4.6, 4.6], [4.6, 4.6]]) {
    box(world, 1.2, 0.5, 1.2, mat.stone, x, 0.25, z);
    tree(world, x, z, 0.75, r);
  }
  storefront(world, 3.4, -3.4, -Math.PI / 4);
  const ballMesh = ball(world, 0.22, M('ball', { color: '#f2efe6', roughness: 0.5 }), -2.2, 0.22, 1.2, 2);
  ballMesh.userData.dynamic = true;

  // ---- expansion tiers behind plot 1 (outward = -x and -z) ----
  const edge = -1.5 * C;
  const tiers = [[4, '10'], [5, '100'], [6, '1000']];
  let inner = edge;
  tiers.forEach(([width, price], i) => {
    const outer = inner - width;
    // rope line: stakes along the L-shaped outer border
    const pts = [];
    for (let x = -C / 2 + 0; x >= outer; x -= 1.6) pts.push([x, outer]);
    for (let z = outer; z <= -C / 2; z += 1.6) pts.push([outer, z]);
    for (const [x, z] of pts) cyl(world, 0.04, 0.05, 0.6, mat.woodDark, x, 0.3, z, 6);
    const ropeA = box(world, Math.abs(outer + C / 2), 0.03, 0.03, mat.rope, (outer - C / 2) / 2, 0.52, outer, { receive: false });
    const ropeB = box(world, 0.03, 0.03, Math.abs(outer + C / 2), mat.rope, outer, 0.52, (outer - C / 2) / 2, { receive: false });
    void ropeA; void ropeB;
    sign(world, (inner + outer) / 2 - 0.0, (inner + outer) / 2 + 0.0, Math.PI / 4, `Tier ${i + 1}`, `${price} coins`, { bg: i === 0 ? '#fff6e6' : '#e9e2d2' });
    inner = outer;
  });

  // ---- wild land: trees and rocks outside the block ----
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, d = 24 + r() * 50;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < 19.5 && Math.abs(z) < 19.5) continue;
    if (x < -17 && z < -5 && x > -34 && z > -34 && r() < 0.6) continue; // keep tiers fairly open
    if (r() < 0.8) tree(world, x, z, 0.8 + r() * 0.7, r);
    else rock(world, x, z, 1 + r(), r);
  }

  world.updateMatrixWorld(true);
  const q = new THREE.Quaternion();
  for (const h of houses) for (const s of h.sides) s.normal.set(0, 0, 1).applyQuaternion(s.g.getWorldQuaternion(q)).setY(0).normalize();
  mergeStatic(world);
  for (const h of houses) for (const sd of h.sides) mergeStatic(sd.g);

  return { world, houses, fountain: fx, ball: ballMesh, cells };
}

/** Bakes every still mesh into one mesh per material, so the GPU draws a few hundred pieces, not thousands. */
function mergeStatic(world) {
  const buckets = new Map();
  const victims = [];
  const toRoot = new THREE.Matrix4().copy(world.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  world.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let p = o; p && p !== world; p = p.parent) if (p.userData.dynamic) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(m4.multiplyMatrices(toRoot, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    buckets.get(key).geos.push(g);
    victims.push(o);
  });
  for (const o of victims) o.parent.remove(o);
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    world.add(m);
  }
}

/** Roofs lift away and camera-facing walls drop as you zoom in (The Sims' cutaway). */
export function updateHouses(houses, camera, closeness, dt) {
  const tmp = new THREE.Vector3();
  const k = 1 - Math.exp(-dt * 8);
  for (const h of houses) {
    h.roof.position.y = h.roofY + closeness * 3.5;
    h.roof.scale.setScalar(Math.max(0.001, 1 - closeness * 0.35));
    h.roof.visible = closeness < 0.97;
    const c = h.group.getWorldPosition(tmp);
    const toCam = camera.position.clone().sub(c).setY(0).normalize();
    for (const s of h.sides) {
      const facing = s.normal.dot(toCam) > 0.2;
      const want = closeness > 0.5 && facing ? 0.16 : 1;
      s.h += (want - s.h) * k;
      s.g.scale.y = s.h;
    }
  }
}
