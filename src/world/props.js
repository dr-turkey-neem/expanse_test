// Materials and props made from simple shapes. Placeholders for real models later.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, label } from './textures.js';

// ---------- materials: registered so a time of day can tint them ----------
const registry = [];

export function M(key, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...opts });
  m.userData.key = key;
  m.userData.baseColor = m.color.clone();
  m.userData.baseRough = m.roughness;
  registry.push(m);
  return m;
}

export function tintMaterials(look) {
  const white = new THREE.Color(1, 1, 1);
  for (const m of registry) {
    const k = m.userData.key;
    m.color.copy(m.userData.baseColor);
    if (look.tints?.[k]) m.color.multiply(new THREE.Color(look.tints[k]));
    if (k === 'glow') m.emissiveIntensity = look.glow;
    void white;
  }
}

export const mat = {};
export function makeMaterials(cell) {
  const rep = cell / 4;
  mat.meadow = M('meadow', { map: tex('meadow', 160), roughness: 1 });
  mat.grass = M('grass', { map: tex('grass', rep), roughness: 1 });
  mat.pavers = M('pavers', { map: tex('pavers', rep * 1.3) });
  mat.cobbleX = M('cobble', { map: tex('cobble', 10, 1) });
  mat.cobbleZ = M('cobble', { map: tex('cobble', 1, 10) });
  mat.soil = M('soil', { map: tex('soil', 1), roughness: 1 });
  mat.curb = M('stone', { map: tex('stone', 8, 1) });
  mat.stone = M('stone', { map: tex('stone', 1) });
  mat.hedge = M('hedge', { color: '#5f8a4a', map: tex('grass', 2, 1), roughness: 1 });
  mat.leaf = M('leaf', { color: '#6f9a4f', roughness: 0.9 });
  mat.leafDark = M('leaf', { color: '#4f7a3f', roughness: 0.9 });
  mat.leafWarm = M('leafWarm', { color: '#a7a245', roughness: 0.9 });
  mat.leafAutumn = M('leafWarm', { color: '#c0703a', roughness: 0.9 });
  mat.trunk = M('wood', { color: '#6b4a32', roughness: 0.95 });
  mat.wood = M('wood', { color: '#a7764c', roughness: 0.7 });
  mat.woodDark = M('wood', { color: '#6e4b33', roughness: 0.7 });
  mat.brick = M('brick', { map: tex('brick', 2, 1) });
  mat.plaster = M('plaster', { map: tex('plaster', 2, 1) });
  mat.trim = M('trim', { color: '#efe6d4', roughness: 0.6 });
  mat.trimDark = M('trim', { color: '#3e4f4b', roughness: 0.6 });
  mat.water = M('water', { color: '#5e9fb2', roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.85 });
  mat.metal = M('metal', { color: '#3a3f3e', roughness: 0.45, metalness: 0.6 });
  mat.glow = M('glow', { color: '#fff3d6', emissive: '#ffd79a', emissiveIntensity: 0.6 });
  mat.awning = M('awning', { map: tex('awning', 1), roughness: 0.9 });
  mat.tent = M('tent', { color: '#6b3b6e', roughness: 0.9 });
  mat.tentTrim = M('tent', { color: '#e8c36a', roughness: 0.6, metalness: 0.2 });
  mat.crystal = M('glow', { color: '#d8ccff', emissive: '#9f8cff', emissiveIntensity: 0.6, roughness: 0.1 });
  mat.cloth = M('fabric', { color: '#3a2a4a', roughness: 0.95 });
  mat.rope = M('rope', { color: '#d8c49a', roughness: 1 });
  mat.flowerColors = ['#e86f6f', '#f2c14e', '#f4f0e6', '#b88ad8', '#ef9bb8', '#e8884a'].map((c) => M('flower', { color: c, roughness: 0.8 }));
  mat.catalog = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#8e6cc9', '#2f7d6d', '#e0629a', '#3b5b92'].map((c) => M('catalog', { color: c, roughness: 0.5 }));
  return mat;
}

// ---------- helpers ----------
export function add(parent, geo, m, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
export const box = (p, w, h, d, m, x, y, z, o) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z, o);
export const cyl = (p, rt, rb, h, m, x, y, z, seg = 16, o) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, o);
export const ball = (p, r, m, x, y, z, detail = 2, o) => add(p, new THREE.IcosahedronGeometry(r, detail), m, x, y, z, o);
export function group(parent, x = 0, z = 0, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  return g;
}
export function ground(parent, w, d, m, x, z, y = 0.02) {
  const mesh = add(parent, new THREE.PlaneGeometry(w, d), m, x, y, z, { cast: false });
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
function faced(m, faceTex) {
  const face = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.7 });
  return [m, m, m, m, face, m];
}

// ---------- nature ----------
export function tree(p, x, z, s, r, detail = 2) {
  const g = group(p, x, z, r() * 6);
  cyl(g, 0.12 * s, 0.18 * s, 1.6 * s, mat.trunk, 0, 0.8 * s, 0, 8);
  const lm = [mat.leaf, mat.leafDark, mat.leafWarm, mat.leafAutumn][Math.min(3, Math.floor(r() * 3.3))];
  ball(g, 1.0 * s, lm, 0, 2.2 * s, 0, detail);
  ball(g, 0.75 * s, lm, 0.55 * s, 1.85 * s, 0.2 * s, detail);
  ball(g, 0.7 * s, lm, -0.45 * s, 2.0 * s, -0.3 * s, detail);
  return g;
}
export function pine(p, x, z, s, r) {
  const g = group(p, x, z, r() * 6);
  cyl(g, 0.1 * s, 0.14 * s, 1.2 * s, mat.trunk, 0, 0.6 * s, 0, 6);
  for (let i = 0; i < 3; i++) add(g, new THREE.ConeGeometry((1.2 - i * 0.3) * s, 1.4 * s, 9), mat.leafDark, 0, (1.4 + i * 0.75) * s, 0);
  return g;
}
export function bush(p, x, z, s, m = mat.leafDark) {
  const b = ball(p, 0.5 * s, m, x, 0.35 * s, z, 2);
  b.scale.y = 0.75;
}
export function rock(p, x, z, s, r) {
  const m = add(p, new THREE.DodecahedronGeometry(0.4 * s, 0), mat.stone, x, 0.15 * s, z);
  m.rotation.set(r() * 3, r() * 3, r() * 3);
  m.scale.y = 0.6;
}
export function flowers(p, x, z, w, d, r, n = 40) {
  box(p, w, 0.22, d, mat.soil, x, 0.11, z);
  const geo = new THREE.IcosahedronGeometry(0.09, 1);
  for (let i = 0; i < n; i++) {
    const m = mat.flowerColors[Math.floor(r() * mat.flowerColors.length)];
    add(p, geo, m, x + (r() - 0.5) * (w - 0.2), 0.3 + r() * 0.12, z + (r() - 0.5) * (d - 0.2), { cast: false });
  }
  for (let i = 0; i < n / 3; i++) bush(p, x + (r() - 0.5) * (w - 0.3), z + (r() - 0.5) * (d - 0.3), 0.35, mat.leaf);
}

// ---------- street furniture ----------
export function bench(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 1.6, 0.08, 0.45, mat.wood, 0, 0.45, 0);
  box(g, 1.6, 0.4, 0.06, mat.wood, 0, 0.7, -0.22);
  for (const sx of [-0.7, 0.7]) box(g, 0.08, 0.45, 0.4, mat.metal, sx, 0.22, 0);
}
export function lampPost(p, x, z) {
  cyl(p, 0.05, 0.07, 3, mat.metal, x, 1.5, z, 8);
  ball(p, 0.17, mat.glow, x, 3.1, z, 1, { cast: false });
  cyl(p, 0.22, 0.05, 0.12, mat.metal, x, 3.3, z, 8);
}
export function sign(p, x, z, rot, text, sub, opts = {}) {
  const g = group(p, x, z, rot);
  box(g, 0.09, 1.3, 0.09, mat.woodDark, 0, 0.65, 0);
  box(g, 1.6, 0.8, 0.06, faced(mat.wood, label(text, { sub, ...opts })), 0, 1.4, 0.06);
  return g;
}
export function planter(p, x, z, r) {
  box(p, 1.4, 0.55, 1.4, mat.stone, x, 0.275, z);
  tree(p, x, z, 0.85, r);
}

// ---------- plaza buildings ----------
export function fountain(p, x, z, s = 1) {
  const g = group(p, x, z);
  g.scale.setScalar(s);
  const prof = [[0, 0], [2.2, 0], [2.3, 0.45], [2.0, 0.5], [1.95, 0.15], [0, 0.15]].map(([a, b]) => new THREE.Vector2(a, b));
  add(g, new THREE.LatheGeometry(prof, 48), mat.stone, 0, 0.01, 0);
  const water = add(g, new THREE.CircleGeometry(1.96, 48), mat.water, 0, 0.38, 0, { cast: false });
  water.rotation.x = -Math.PI / 2;
  cyl(g, 0.22, 0.3, 1.3, mat.stone, 0, 0.8, 0, 16);
  const bowl = [[0, 0], [0.9, 0.25], [0.95, 0.35], [0.8, 0.33], [0, 0.15]].map(([a, b]) => new THREE.Vector2(a, b));
  add(g, new THREE.LatheGeometry(bowl, 32), mat.stone, 0, 1.45, 0);
  const spout = add(g, new THREE.ConeGeometry(0.12, 0.6, 12), mat.water, 0, 2.0, 0, { cast: false });
  spout.userData.dynamic = true;
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const ring = add(g, new THREE.RingGeometry(0.9, 0.96, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }), 0, 0.39, 0, { cast: false, receive: false });
    ring.rotation.x = -Math.PI / 2;
    ring.userData.phase = i / 3;
    ring.userData.dynamic = true;
    ripples.push(ring);
  }
  return { spout, ripples };
}

export function storefront(p, x, z, rot) {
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
    box(g, 1.15, 1.55, 0.05, faced(mat.trim, label(t, { sub: s, bg, fg, w: 384, h: 512 })), -1.45 + i * 1.45, 1.35, -0.97);
  });
  box(g, 2.4, 0.6, 0.08, faced(mat.trim, label('The Shop', { sub: 'try something new', w: 512, h: 160 })), 0, 3.35, 0.2);
  box(g, 1.6, 0.9, 0.7, mat.wood, 0, 0.45, 0.4);
  for (let i = 0; i < 6; i++) box(g, 0.18, 0.28, 0.24, mat.catalog[i], -0.6 + i * 0.24, 1.04, 0.4);
  return g;
}

/** The fortune teller's tent. Day 5 makes it work; for now it's a place. */
export function fortuneTent(p, x, z, rot) {
  const g = group(p, x, z, rot);
  const body = add(g, new THREE.CylinderGeometry(2.0, 2.2, 2.2, 8, 1, true), mat.tent, 0, 1.1, 0);
  body.material.side = THREE.DoubleSide;
  add(g, new THREE.ConeGeometry(2.5, 1.8, 8), mat.tent, 0, 3.1, 0);
  ball(g, 0.18, mat.tentTrim, 0, 4.1, 0, 1);
  cyl(g, 0.03, 0.03, 0.6, mat.tentTrim, 0, 4.4, 0, 6);
  // open front: two flaps pulled back
  for (const s of [-1, 1]) {
    const flap = box(g, 1.3, 2.1, 0.04, mat.tent, s * 1.15, 1.05, 2.05);
    flap.rotation.y = s * 0.7;
  }
  box(g, 1.0, 0.75, 0.7, mat.cloth, 0, 0.375, 0.6);
  ball(g, 0.2, mat.crystal, 0, 0.95, 0.6, 2, { cast: false });
  cyl(g, 0.12, 0.16, 0.06, mat.tentTrim, 0, 0.78, 0.6, 12);
  sign(g, 2.6, 2.2, -0.3, 'Fortunes', 'three cards · a short reading', { bg: '#3a2a4a', fg: '#f3e3b0' });
  return g;
}

export function newsKiosk(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 2.2, 2.3, 1.6, mat.trimDark, 0, 1.15, -0.2);
  box(g, 2.6, 0.12, 2.2, mat.woodDark, 0, 2.4, 0);
  box(g, 2.0, 0.08, 0.5, mat.wood, 0, 1.0, 0.75);
  for (let i = 0; i < 5; i++) {
    const paper = box(g, 0.32, 0.02, 0.42, M('paper', { color: i % 2 ? '#f1ece0' : '#e9e2d0' }), -0.8 + i * 0.4, 1.05, 0.75);
    paper.rotation.y = (i - 2) * 0.05;
  }
  box(g, 1.8, 0.45, 0.06, faced(mat.trim, label('The Block Paper', { sub: 'coming soon', w: 512, h: 128 })), 0, 2.75, 0.75);
  return g;
}

// ---------- performance: bake still meshes into one per material ----------
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const victims = [];
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.dynamic) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(m4.multiplyMatrices(toRoot, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    buckets.get(key).geos.push(g);
    victims.push(o);
  });
  for (const o of victims) o.parent.remove(o);
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    root.add(mesh);
  }
}
