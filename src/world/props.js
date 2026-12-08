// Props made from simple shapes in felt, clay and toy wood (style board 02, look C).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, label } from './textures.js';
import { craft, plain, glowing, boxUV } from './craft.js';
import { addLamp } from './lightfx.js';

/** A plain lit material (glass, a sign's face). Kept for the few things that aren't crafts. */
export function M(key, opts = {}) {
  const m = plain({ roughness: 0.85, ...opts });
  m.userData.key = key;
  return m;
}

// Which surfaces answer a passing wisp, and how much (board 02's RESPOND, a little stronger
// at the game's distance), and how far they sway.
const LEAF = { respond: 0.5, stir: 0.1 };

export const mat = {};
export function makeMaterials() {
  // ground: felt patchwork lawns on a felt meadow, a felt plaza and felt paths
  mat.meadow = craft('patch', '#9cb05a', { respond: 0.55, wash: true, tile: 16 });
  mat.grass = craft('patch', '#7aa44a', { respond: 0.55, wash: true }); // the plots' lawns
  mat.edgeGrass = craft('patch', '#8eaa50', { respond: 0.55, wash: true, tile: 10.4 }); // shared edges: a little more meadow
  mat.pavers = craft('felt', '#dcc2a2', { tile: 2.2 });
  mat.cobbleX = mat.cobbleZ = craft('felt', '#ddc6a2', { tile: 2.2 });
  mat.soil = craft('felt', '#8c6448', { tile: 1.2 });
  mat.curb = mat.stone = craft('clay', '#c4b8a6');
  // plants: stitched hedges, felt leaves; they brighten and stir as a wisp goes by
  mat.hedge = craft('stitch', '#4f8a44', { respond: 0.6, stir: 0.05, wash: true });
  mat.leaf = craft('felt', '#62a04a', LEAF);
  mat.leafDark = craft('felt', '#40804c', LEAF);
  mat.leafWarm = craft('felt', '#ccb442', LEAF);
  mat.leafAutumn = craft('felt', '#e3823c', LEAF);
  // wood: smooth toy dowels and planks
  mat.trunk = craft('wood', '#a06c44');
  mat.wood = craft('wood', '#cf9558');
  mat.woodDark = craft('wood', '#905c38');
  // walls: the shop is cardboard, the rest pressed clay
  mat.brick = craft('cardboard', '#c99a66');
  mat.plaster = craft('clay', '#f0e2c6');
  mat.trim = craft('clay', '#f7efe0');
  mat.trimDark = craft('painted', '#3f5754');
  mat.water = plain({ color: '#4ea0c4', roughness: 0.08, metalness: 0.1 });
  mat.metal = plain({ color: '#4a4a52', roughness: 0.4, metalness: 0.45 });
  mat.glow = glowing('#fff0c8', '#efe7d2');
  mat.awning = craft('felt', '#ffffff', { map: tex('awning'), tile: 5.2 });
  mat.tent = craft('felt', '#8e406f');
  mat.tentTrim = craft('painted', '#f2c452');
  mat.crystal = glowing('#d0c4ff');
  mat.cloth = craft('felt', '#3c2c4c');
  mat.rope = craft('knit', '#d8c49a', { tile: 0.3 });
  mat.knot = craft('felt', '#f7efe0');
  mat.flowerColors = ['#e9524a', '#f7c646', '#f8f2e6', '#9c6cd2', '#f18eb4', '#ff8c3c'].map((c) => craft('felt', c, { respond: 1.4, stir: 0.08 }));
  mat.catalog = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#8e6cc9', '#2f7d6d', '#e0629a', '#3b5b92'].map((c) => craft('paper', c));
  return mat;
}

// ---------- helpers ----------
export function add(parent, geo, m, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  if (m.userData?.tile) boxUV(geo, m.userData.tile);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
const ROUND = 0.16; // every box gets soft, pressed edges
/** A box with soft pressed edges, like clay or a stuffed felt shape. */
export function softBox(w, h, d) {
  const rad = Math.min(ROUND, Math.min(w, h, d) * 0.45);
  return rad > 0.012 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d);
}
export const box = (p, w, h, d, m, x, y, z, o) => add(p, softBox(w, h, d), m, x, y, z, o);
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
  const face = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.9 });
  return [m, m, m, m, face, m];
}
/** A sign's board: a plain box, since its front face carries the words. */
const signBox = (p, w, h, d, m, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);

// ---------- nature (board 02 C: dowel trunks, felt crowns, button flowers) ----------
const leafOf = (r) => { const x = r(); return x < 0.45 ? mat.leaf : x < 0.75 ? mat.leafDark : x < 0.9 ? mat.leafWarm : mat.leafAutumn; };
export function tree(p, x, z, s, r, detail = 3) {
  const g = group(p, x, z, r() * 6);
  cyl(g, 0.1 * s, 0.1 * s, 1.6 * s, mat.trunk, 0, 0.8 * s, 0, detail > 2 ? 10 : 7);
  if (r() < 0.3) {
    for (let i = 0; i < 3; i++) add(g, new THREE.ConeGeometry((1.15 - i * 0.28) * s, 1.25 * s, detail > 2 ? 18 : 10), mat.leafDark, 0, (1.55 + i * 0.7) * s, 0);
  } else {
    const b = ball(g, 1.1 * s, leafOf(r), 0, 2.3 * s, 0, detail);
    b.scale.set(1, 1.12, 1);
  }
  return g;
}
export function pine(p, x, z, s, r, detail = 3) {
  const g = group(p, x, z, r() * 6);
  cyl(g, 0.1 * s, 0.1 * s, 1.2 * s, mat.trunk, 0, 0.6 * s, 0, 7);
  for (let i = 0; i < 3; i++) add(g, new THREE.ConeGeometry((1.2 - i * 0.3) * s, 1.4 * s, detail > 2 ? 18 : 10), mat.leafDark, 0, (1.4 + i * 0.75) * s, 0);
  return g;
}
export function bush(p, x, z, s, m = mat.leafDark) {
  const b = ball(p, 0.5 * s, m, x, 0.35 * s, z, 2);
  b.scale.y = 0.9;
}
export function rock(p, x, z, s, r) {
  const m = add(p, new THREE.DodecahedronGeometry(0.4 * s, 1), mat.stone, x, 0.12 * s, z);
  m.rotation.set(r() * 3, r() * 3, r() * 3);
  m.scale.y = 0.6;
}
const BUTTON = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12);
const KNOT = new THREE.IcosahedronGeometry(0.04, 0);
/** A felt button on a stem of air, with a little knot in the middle. */
export function buttonFlower(p, x, z, m, h = 0.3, tilt = 0.35) {
  const b = add(p, BUTTON, m, x, h, z, { cast: false });
  b.rotation.x = tilt;
  add(p, KNOT, mat.knot, x, h + 0.035, z + 0.012, { cast: false });
}
export function flowers(p, x, z, w, d, r, n = 40) {
  box(p, w, 0.22, d, mat.soil, x, 0.11, z);
  for (let i = 0; i < n; i++) buttonFlower(p, x + (r() - 0.5) * (w - 0.2), z + (r() - 0.5) * (d - 0.2), mat.flowerColors[Math.floor(r() * mat.flowerColors.length)], 0.3 + r() * 0.12, 0.2 + r() * 0.3);
  for (let i = 0; i < n / 3; i++) bush(p, x + (r() - 0.5) * (w - 0.3), z + (r() - 0.5) * (d - 0.3), 0.35, mat.leaf);
}

// ---------- street furniture ----------
export function bench(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 1.7, 0.09, 0.48, mat.wood, 0, 0.46, 0);
  box(g, 1.7, 0.42, 0.07, mat.wood, 0, 0.74, -0.22);
  for (const sx of [-0.72, 0.72]) box(g, 0.09, 0.46, 0.42, mat.metal, sx, 0.23, 0);
}

// lamp halos: a soft sprite over every lamp, lit at dusk
export const halos = { pts: [], material: null };
export function lampPost(p, x, z) {
  cyl(p, 0.06, 0.09, 3.1, mat.metal, x, 1.55, z, 8);
  cyl(p, 0.16, 0.12, 0.12, mat.metal, x, 0.06, z, 8);
  ball(p, 0.2, mat.glow, x, 3.2, z, 2, { cast: false });
  cyl(p, 0.26, 0.06, 0.14, mat.metal, x, 3.42, z, 8);
  addLamp(x, 2.6, z, '#ffc878', 8, 'lamp');
  halos.pts.push([x, 3.2, z, '#ffcf8a', 2.6]);
}
let haloTex;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.15)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}
/** Every lamp's soft halo: sprites sharing one material, whose opacity follows the time of day. */
export function makeHalos(root) {
  const m = new THREE.SpriteMaterial({ map: haloTexture(), color: '#ffcf8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const g = new THREE.Group();
  g.userData.dynamic = true;
  for (const [x, y, z, , size] of halos.pts) {
    const sp = new THREE.Sprite(m);
    sp.position.set(x, y, z);
    sp.scale.setScalar(size);
    g.add(sp);
  }
  root.add(g);
  halos.material = m;
  return m;
}
export function sign(p, x, z, rot, text, sub, opts = {}) {
  const g = group(p, x, z, rot);
  box(g, 0.09, 1.3, 0.09, mat.woodDark, 0, 0.65, 0);
  signBox(g, 1.6, 0.8, 0.06, faced(mat.wood, label(text, { sub, ...opts })), 0, 1.4, 0.06);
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
    signBox(g, 1.15, 1.55, 0.05, faced(mat.trim, label(t, { sub: s, bg, fg, w: 384, h: 512 })), -1.45 + i * 1.45, 1.35, -0.97);
  });
  signBox(g, 2.4, 0.6, 0.08, faced(mat.trim, label('The Shop', { sub: 'try something new', w: 512, h: 160 })), 0, 3.35, 0.2);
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
  const w = new THREE.Vector3(0, 1.3, 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
  addLamp(x + w.x, w.y, z + w.z, '#b49cff', 5, 'crystal');
  sign(g, 2.6, 2.2, -0.3, 'Fortunes', 'three cards · a short reading', { bg: '#3a2a4a', fg: '#f3e3b0' });
  return g;
}

export function newsKiosk(p, x, z, rot) {
  const g = group(p, x, z, rot);
  box(g, 2.2, 2.3, 1.6, mat.trimDark, 0, 1.15, -0.2);
  box(g, 2.6, 0.12, 2.2, mat.woodDark, 0, 2.4, 0);
  box(g, 2.0, 0.08, 0.5, mat.wood, 0, 1.0, 0.75);
  for (let i = 0; i < 5; i++) {
    const paper = box(g, 0.32, 0.02, 0.42, craft('paper', i % 2 ? '#f1ece0' : '#e9e2d0'), -0.8 + i * 0.4, 1.05, 0.75);
    paper.rotation.y = (i - 2) * 0.05;
  }
  signBox(g, 1.8, 0.45, 0.06, faced(mat.trim, label('The Block Paper', { sub: 'coming soon', w: 512, h: 128 })), 0, 2.75, 0.75);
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
