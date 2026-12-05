// The board's scene, built once per direction: a corner of the plaza (fountain, bench, lamps,
// the fortune teller's tent) and plot 1 with a small house, a garden and a pond, at the game's
// scale (32 m cells, plaza in the middle). Shared layout; each direction brings its own shapes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, glowTex } from './textures.js';
import { CAT, RESPOND } from './styles.js';
import { patch, outlineMaterial } from './lightfx.js';

// daytime colors of things that glow at night
const DAY = { window: '#6f8794', lamp: '#efe7d2' };

export function makeMats(S) {
  const mats = { list: [] };
  const mk = (key, color) => {
    const cat = CAT[key];
    const c = new THREE.Color(color);
    const { m, tile } = S.material(cat, c, key);
    Object.assign(m.userData, { tile, key, cat, base: c.clone(), day: DAY[key] ? new THREE.Color(DAY[key]) : null });
    patch(m, { respond: RESPOND[key] || 0, bio: m.userData.bio || 0, wash: key === 'meadow' || key === 'lawn' || key === 'hedge' });
    mats.list.push(m);
    return m;
  };
  for (const [k, c] of Object.entries(S.palette)) if (k !== 'flowers') mats[k] = mk(k, c);
  mats.flowers = S.palette.flowers.map((c) => mk('flower', c));
  if (S.outline) mats.outline = outlineMaterial(S.outline.color);
  return mats;
}

/** Glow colors follow the time: lamps and windows light up in the evening. */
export function applyGlow(mats, L) {
  for (const m of mats.list) {
    if (m.userData.cat !== 'glow' || !m.isMeshBasicMaterial) continue;
    const { base, day } = m.userData;
    const on = Math.min(1, L.glow);
    m.color.copy(day || base).lerp(base, day ? on : 1).multiplyScalar(day ? 0.85 + on * 0.6 : 1);
  }
}

// ---------------------------------------------------------------- builder context
function context(S, mats, root) {
  const r = rng(7);
  const K = { S, mats, r, root, dyn: { lights: [], glows: [], ripples: [], spout: null, mist: [], motes: null } };

  K.add = (p, geo, m, x = 0, y = 0, z = 0, { cast = true, receive = true, outline = true } = {}) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.userData.outline = !!S.outline && outline && !m.transparent;
    p.add(mesh);
    return mesh;
  };
  K.box = (p, w, h, d, m, x, y, z, o) => {
    const rad = S.round ? Math.min(S.round, Math.min(w, h, d) * 0.45) : 0;
    const geo = rad > 0.01 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d);
    return K.add(p, geo, m, x, y, z, o);
  };
  K.cyl = (p, rt, rb, h, m, x, y, z, seg = 14, o) => K.add(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, o);
  K.ball = (p, rad, m, x, y, z, detail = 2, o) => K.add(p, new THREE.IcosahedronGeometry(rad, detail), m, x, y, z, o);
  K.group = (p, x = 0, z = 0, rot = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    p.add(g);
    return g;
  };
  K.flat = (p, geo, m, x, y, z) => {
    const mesh = K.add(p, geo, m, x, y, z, { cast: false, outline: false });
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  K.light = (x, y, z, color, radius, kind) => K.dyn.lights.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(color), radius, kind });
  K.glow = (x, y, z, color, size, kind) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(S.wisp.halo), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    sp.position.set(x, y, z);
    sp.scale.setScalar(size);
    sp.userData = { dynamic: true, kind, size };
    root.add(sp);
    K.dyn.glows.push(sp);
    return sp;
  };
  return K;
}

// ---------------------------------------------------------------- nature, per direction
const leafPick = (K) => {
  const { mats, r } = K;
  const x = r();
  return x < 0.45 ? mats.leaf : x < 0.75 ? mats.leafDark : x < 0.9 ? mats.leafWarm : mats.leafAutumn;
};

function tree(K, p, x, z, s) {
  const { S, mats, r } = K;
  const g = K.group(p, x, z, r() * 6);
  const lm = leafPick(K);
  switch (S.name) {
    case 'Gouache': {
      K.cyl(g, 0.12 * s, 0.2 * s, 1.7 * s, mats.trunk, 0, 0.85 * s, 0, 7);
      K.ball(g, 1.05 * s, lm, 0, 2.3 * s, 0, 1);
      K.ball(g, 0.78 * s, lm, 0.6 * s, 1.9 * s, 0.25 * s, 1);
      K.ball(g, 0.72 * s, lm, -0.5 * s, 2.05 * s, -0.3 * s, 1);
      K.ball(g, 0.55 * s, lm, 0.1 * s, 2.9 * s, 0.35 * s, 1);
      break;
    }
    case 'Spirit garden': {
      const h = 2.6 + r() * 1.4;
      const trunk = K.cyl(g, 0.07 * s, 0.13 * s, h * s, mats.trunk, 0, (h / 2) * s, 0, 6);
      trunk.rotation.z = (r() - 0.5) * 0.15;
      const puff = K.ball(g, 1.25 * s, lm, 0, (h + 0.7) * s, 0, 3);
      puff.scale.set(1, 1.2, 1);
      const n = 3 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, el = (r() - 0.3) * 1.2;
        K.ball(g, 0.12 * s, mats.fruit, Math.cos(a) * Math.cos(el) * 1.25 * s, (h + 0.7 + Math.sin(el) * 1.45) * s, Math.sin(a) * Math.cos(el) * 1.25 * s, 1, { cast: false });
      }
      break;
    }
    case 'Felt and clay': {
      K.cyl(g, 0.1 * s, 0.1 * s, 1.6 * s, mats.trunk, 0, 0.8 * s, 0, 10);
      if (r() < 0.45) {
        for (let i = 0; i < 3; i++) K.add(g, new THREE.ConeGeometry((1.15 - i * 0.28) * s, 1.25 * s, 18), mats.leafDark, 0, (1.55 + i * 0.7) * s, 0);
      } else {
        const b = K.ball(g, 1.1 * s, lm, 0, 2.3 * s, 0, 3);
        b.scale.set(1, 1.12, 1);
      }
      break;
    }
    default: { // Storybook ink
      K.cyl(g, 0.1 * s, 0.14 * s, 1.8 * s, mats.trunk, 0, 0.9 * s, 0, 8);
      if (r() < 0.3) {
        K.add(g, new THREE.ConeGeometry(1.0 * s, 2.6 * s, 10), mats.leafDark, 0, 2.6 * s, 0);
      } else {
        K.ball(g, 1.1 * s, lm, 0, 2.4 * s, 0, 3);
        if (r() < 0.5) K.ball(g, 0.7 * s, lm, 0.75 * s, 2.0 * s, 0.2 * s, 3);
      }
    }
  }
  return g;
}

function bush(K, p, x, z, s, m) {
  const { S, mats, r } = K;
  m ||= r() < 0.6 ? mats.leafDark : mats.leaf;
  const b = K.ball(p, 0.55 * s, m, x, 0.38 * s, z, S.name === 'Gouache' ? 1 : 2);
  b.scale.y = S.name === 'Felt and clay' ? 0.9 : 0.75;
  if (S.name === 'Spirit garden') for (let i = 0; i < 3; i++) K.ball(p, 0.07 * s, mats.flowers[Math.floor(r() * mats.flowers.length)], x + (r() - 0.5) * 0.7 * s, 0.6 * s, z + (r() - 0.5) * 0.7 * s, 1, { cast: false, outline: false });
}

const geoCache = {};
function flower(K, p, x, z, m, h = 0.3) {
  const { S, mats } = K;
  switch (S.name) {
    case 'Spirit garden':
      K.add(p, (geoCache.stem ||= new THREE.CylinderGeometry(0.012, 0.012, 1, 4)), mats.reed, x, h * 0.5, z, { cast: false, outline: false }).scale.y = h;
      K.add(p, (geoCache.bulb ||= new THREE.IcosahedronGeometry(0.075, 1)), m, x, h, z, { cast: false, outline: false });
      break;
    case 'Felt and clay': {
      const b = K.add(p, (geoCache.button ||= new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12)), m, x, h, z, { cast: false });
      b.rotation.x = 0.35;
      K.add(p, (geoCache.knot ||= new THREE.IcosahedronGeometry(0.04, 0)), mats.trim, x, h + 0.04, z + 0.01, { cast: false });
      break;
    }
    case 'Storybook ink':
      K.add(p, (geoCache.dot ||= new THREE.IcosahedronGeometry(0.1, 1)), m, x, h, z, { cast: false });
      break;
    default:
      K.add(p, (geoCache.dab ||= new THREE.IcosahedronGeometry(0.1, 0)), m, x, h, z, { cast: false });
  }
}

function flowerBed(K, p, x, z, w, d, n = 30) {
  const { mats, r } = K;
  K.box(p, w, 0.22, d, mats.soil, x, 0.11, z, { outline: true });
  for (let i = 0; i < n; i++) flower(K, p, x + (r() - 0.5) * (w - 0.25), z + (r() - 0.5) * (d - 0.25), mats.flowers[Math.floor(r() * mats.flowers.length)], 0.3 + r() * 0.18);
  for (let i = 0; i < n / 6; i++) bush(K, p, x + (r() - 0.5) * (w - 0.4), z + (r() - 0.5) * (d - 0.4), 0.38, mats.leaf);
}

function rock(K, p, x, z, s) {
  const { mats, r } = K;
  const m = K.add(p, new THREE.DodecahedronGeometry(0.4 * s, K.S.name === 'Felt and clay' ? 1 : 0), mats.stone, x, 0.12 * s, z);
  m.rotation.set(r() * 3, r() * 3, r() * 3);
  m.scale.y = 0.6;
}

function mushrooms(K, p, x, z) {
  const { mats, r } = K;
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const s = 0.6 + r() * 0.9;
    const px = x + (r() - 0.5) * 1.4, pz = z + (r() - 0.5) * 1.4;
    K.cyl(p, 0.05 * s, 0.07 * s, 0.35 * s, mats.trim, px, 0.17 * s, pz, 6, { cast: false });
    const cap = K.add(p, new THREE.SphereGeometry(0.2 * s, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.cap, px, 0.32 * s, pz, { cast: false });
    cap.scale.y = 0.7;
  }
}

// ---------------------------------------------------------------- built things
function house(K, p, x, z, { light = true, roof } = {}) {
  const { mats } = K;
  const g = K.group(p, x, z, 0);
  const W = 7, D = 5.4, H = 2.8, RH = 2.1, OV = 0.45;
  K.box(g, W + 0.4, 0.3, D + 0.4, mats.stone, 0, 0.15, 0);
  K.box(g, W, H, D, mats.plaster, 0, 0.3 + H / 2, 0);
  // roof: two slabs and the gable ends
  const slope = Math.atan2(RH, D / 2);
  const len = Math.hypot(D / 2, RH) + OV;
  const ridgeY = 0.3 + H + RH;
  for (const s of [-1, 1]) {
    const slab = K.box(g, W + OV * 2, 0.22, len, roof || mats.roof, 0, 0, 0);
    slab.rotation.x = s * slope;
    slab.position.set(0, ridgeY - (len / 2) * Math.sin(slope) + 0.11 / Math.cos(slope), s * (len / 2) * Math.cos(slope));
  }
  const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, RH)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: W - 0.02, bevelEnabled: false });
  gable.rotateY(Math.PI / 2);
  gable.translate(-(W - 0.02) / 2, 0.3 + H, 0);
  K.add(g, gable, mats.plaster);
  // chimney
  K.box(g, 0.6, 1.6, 0.6, mats.stone, 2.1, 0.3 + H + RH * 0.55 + 0.5, -0.9);
  // front: door and windows (front faces +z)
  const fz = D / 2 + 0.03;
  K.box(g, 1.2, 2.1, 0.1, mats.trim, -1.6, 0.3 + 1.05, fz);
  K.box(g, 1.0, 1.95, 0.1, mats.door, -1.6, 0.3 + 1.0, fz + 0.04);
  K.ball(g, 0.06, mats.tentTrim, -1.25, 0.3 + 1.0, fz + 0.12, 1, { cast: false, outline: false });
  for (const wx of [0.8, 2.5]) {
    K.box(g, 1.25, 1.15, 0.1, mats.trim, wx, 0.3 + 1.55, fz);
    K.box(g, 1.0, 0.92, 0.1, mats.window, wx, 0.3 + 1.55, fz + 0.04, { cast: false });
  }
  // side window (+x)
  K.box(g, 0.1, 1.15, 1.25, mats.trim, W / 2 + 0.03, 0.3 + 1.55, 0.6);
  K.box(g, 0.1, 0.92, 1.0, mats.window, W / 2 + 0.07, 0.3 + 1.55, 0.6, { cast: false });
  // step and a little bench by the door
  K.box(g, 1.6, 0.2, 0.8, mats.stone, -1.6, 0.1, fz + 0.45);
  K.box(g, 1.4, 0.1, 0.4, mats.wood, 1.6, 0.5, fz + 0.5);
  for (const sx of [1.0, 2.2]) K.box(g, 0.1, 0.45, 0.35, mats.woodDark, sx, 0.22, fz + 0.5);
  if (light) K.light(x + 1.6, 1.6, z + fz + 1.4, '#ffcf8a', 5.5, 'window');
  return g;
}

function bench(K, p, x, z, rot) {
  const { mats } = K;
  const g = K.group(p, x, z, rot);
  K.box(g, 1.7, 0.09, 0.48, mats.wood, 0, 0.46, 0);
  K.box(g, 1.7, 0.42, 0.07, mats.wood, 0, 0.74, -0.22);
  for (const sx of [-0.72, 0.72]) K.box(g, 0.09, 0.46, 0.42, mats.metal, sx, 0.23, 0);
}

function lamp(K, p, x, z) {
  const { mats } = K;
  K.cyl(p, 0.06, 0.09, 3.1, mats.metal, x, 1.55, z, 8);
  K.cyl(p, 0.16, 0.12, 0.12, mats.metal, x, 0.06, z, 8);
  K.ball(p, 0.2, mats.lamp, x, 3.2, z, 2, { cast: false, outline: true });
  K.cyl(p, 0.26, 0.06, 0.14, mats.metal, x, 3.42, z, 8);
  K.light(x, 2.6, z, '#ffc878', 8, 'lamp');
  K.glow(x, 3.2, z, '#ffcf8a', 2.6, 'lamp');
}

function newsstand(K, p, x, z, rot) {
  const { mats } = K;
  const g = K.group(p, x, z, rot);
  K.box(g, 2.2, 2.3, 1.6, mats.door, 0, 1.15, -0.2);
  K.box(g, 2.7, 0.14, 2.3, mats.woodDark, 0, 2.4, 0);
  K.box(g, 2.0, 0.08, 0.55, mats.wood, 0, 1.0, 0.75);
  for (let i = 0; i < 5; i++) K.box(g, 0.32, 0.03, 0.42, mats.trim, -0.8 + i * 0.4, 1.06, 0.75, { outline: false }).rotation.y = (i - 2) * 0.06;
}

function fountain(K, p, x, z, s = 1.2) {
  const { mats } = K;
  const g = K.group(p, x, z);
  g.scale.setScalar(s);
  const prof = [[0, 0], [2.2, 0], [2.32, 0.42], [2.12, 0.52], [1.98, 0.48], [1.95, 0.15], [0, 0.15]].map(([a, b]) => new THREE.Vector2(a, b));
  K.add(g, new THREE.LatheGeometry(prof, 40), mats.stone, 0, 0.01, 0);
  const water = K.flat(g, new THREE.CircleGeometry(1.96, 40), mats.water, 0, 0.38, 0);
  water.userData.outline = false;
  K.cyl(g, 0.22, 0.3, 1.3, mats.stone, 0, 0.8, 0, 14);
  const bowl = [[0, 0], [0.9, 0.25], [0.95, 0.35], [0.8, 0.33], [0, 0.15]].map(([a, b]) => new THREE.Vector2(a, b));
  K.add(g, new THREE.LatheGeometry(bowl, 28), mats.stone, 0, 1.45, 0);
  const spout = K.add(g, new THREE.ConeGeometry(0.12, 0.6, 10), mats.water, 0, 2.0, 0, { cast: false, outline: false });
  spout.userData.dynamic = true;
  K.dyn.spout = spout;
  for (let i = 0; i < 3; i++) {
    const ring = K.add(g, new THREE.RingGeometry(0.9, 0.97, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }), 0, 0.39, 0, { cast: false, receive: false, outline: false });
    ring.rotation.x = -Math.PI / 2;
    ring.userData = { phase: i / 3, dynamic: true };
    K.dyn.ripples.push(ring);
  }
}

function tent(K, p, x, z, rot) {
  const { mats } = K;
  const g = K.group(p, x, z, rot);
  const body = K.add(g, new THREE.CylinderGeometry(2.0, 2.2, 2.2, 8, 1, true), mats.tent, 0, 1.1, 0, { outline: false });
  body.material.side = THREE.DoubleSide;
  K.add(g, new THREE.ConeGeometry(2.5, 1.8, 8), mats.tent, 0, 3.1, 0);
  K.cyl(g, 2.5, 2.5, 0.18, mats.tentTrim, 0, 2.2, 0, 8, { outline: false });
  K.ball(g, 0.18, mats.tentTrim, 0, 4.1, 0, 1);
  K.cyl(g, 0.03, 0.03, 0.6, mats.tentTrim, 0, 4.4, 0, 6);
  for (const s of [-1, 1]) {
    const flap = K.box(g, 1.3, 2.1, 0.05, mats.tent, s * 1.15, 1.05, 2.05);
    flap.rotation.y = s * 0.7;
  }
  K.flat(g, new THREE.CircleGeometry(1.1, 20), mats.cloth, 0, 0.065, 2.6);
  K.box(g, 1.0, 0.75, 0.7, mats.cloth, 0, 0.375, 0.6);
  K.ball(g, 0.2, mats.crystal, 0, 0.95, 0.6, 2, { cast: false });
  K.cyl(g, 0.12, 0.16, 0.06, mats.tentTrim, 0, 0.78, 0.6, 12);
  const w = new THREE.Vector3(0, 1.3, 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, 0, z));
  K.light(w.x, w.y, w.z, '#b49cff', 5, 'crystal');
  const c = new THREE.Vector3(0, 0.95, 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, 0, z));
  K.glow(c.x, c.y, c.z, '#c8b4ff', 1.6, 'crystal');
}

function pond(K, p, cx, cz) {
  const { mats, r, S } = K;
  const pts = [], shore = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const rad = 3.6 + Math.sin(a * 2 + 1) * 0.6 + Math.sin(a * 3) * 0.35;
    pts.push(new THREE.Vector2(Math.cos(a) * rad * 1.25, Math.sin(a) * rad));
    shore.push(new THREE.Vector2(Math.cos(a) * (rad + 0.7) * 1.25, Math.sin(a) * (rad + 0.7)));
  }
  K.flat(p, new THREE.ShapeGeometry(new THREE.Shape(shore)), mats.sand, cx, 0.035, cz);
  K.flat(p, new THREE.ShapeGeometry(new THREE.Shape(pts)), mats.water, cx, 0.07, cz);
  // shore stones, reeds, lily pads
  for (let i = 0; i < 26; i++) {
    const v = shore[i % shore.length];
    if (r() < 0.55) rock(K, p, cx + v.x * 0.97, cz - v.y * 0.97, 0.5 + r() * 0.7);
  }
  for (let c = 0; c < 4; c++) {
    const v = pts[Math.floor(r() * pts.length)];
    for (let i = 0; i < 7; i++) {
      const h = 0.7 + r() * 0.8;
      const reed = K.add(p, new THREE.ConeGeometry(0.035, h, 4), mats.reed, cx + v.x * 0.95 + (r() - 0.5) * 0.6, h / 2, cz - v.y * 0.95 + (r() - 0.5) * 0.6, { cast: true, outline: false });
      reed.rotation.z = (r() - 0.5) * 0.3;
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, d = r() * 2.4;
    K.cyl(p, 0.35 + r() * 0.2, 0.35, 0.03, mats.lily, cx + Math.cos(a) * d, 0.09, cz + Math.sin(a) * d, 10, { cast: false, outline: false });
    if (r() < 0.5) flower(K, p, cx + Math.cos(a) * d, cz + Math.sin(a) * d, mats.flowers[2], 0.14);
  }
  if (S.name === 'Spirit garden') mushrooms(K, p, cx - 4.5, cz + 2.8);
}

// ---------------------------------------------------------------- the scene
export function buildWorld(S) {
  const mats = makeMats(S);
  const root = new THREE.Group();
  const K = context(S, mats, root);
  const { r } = K;

  // ground: meadow everywhere, the plaza paved, plot 1's lawn
  const meadow = K.flat(root, new THREE.PlaneGeometry(260, 260), mats.meadow, -14, 0, -14);
  meadow.receiveShadow = true;
  K.flat(root, new THREE.PlaneGeometry(32, 32), mats.pavers, 0, 0.03, 0);
  K.flat(root, new THREE.RingGeometry(4.2, 6.6, 48), mats.stone, 0, 0.045, 0);
  K.flat(root, new THREE.RingGeometry(9.4, 10.6, 64), mats.path, 0, 0.04, 0);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const strip = K.flat(root, new THREE.PlaneGeometry(9.6, 2.4), mats.path, Math.cos(a) * 11.4, 0.038, Math.sin(a) * 11.4);
    strip.rotation.z = -a;
  }
  const diag = K.flat(root, new THREE.PlaneGeometry(12.6, 2.0), mats.path, -16.2 * 0.72, 0.038, -16.2 * 0.72);
  diag.rotation.z = Math.PI / 4;
  K.flat(root, new THREE.PlaneGeometry(31.4, 31.4), mats.lawn, -32, 0.02, -32);
  // curbs along the plaza with openings in the middle of each side and at the corners
  for (const s of [-1, 1]) {
    for (const seg of [[-11, 6.4], [11, 6.4]]) {
      K.box(root, seg[1], 0.16, 0.35, mats.stone, seg[0] * 1, 0.08, s * 16);
      K.box(root, 0.35, 0.16, seg[1], mats.stone, s * 16, 0.08, seg[0]);
    }
  }

  // the path from the house's door to the plaza: stepping stones along a curve
  const curve = new THREE.CatmullRomCurve3([[-35.6, -31.6], [-33.4, -28.6], [-29.8, -27.6], [-24.4, -24.6], [-21.5, -20.6], [-17.5, -17.6], [-14.5, -14.2], [-9.6, -9.4]].map(([a, b]) => new THREE.Vector3(a, 0, b)));
  const steps = Math.floor(curve.getLength() / 0.95);
  for (let i = 0; i <= steps; i++) {
    const q = curve.getPointAt(i / steps);
    if (q.x > -16.4 && q.z > -16.4 && (q.x > -15 || q.z > -15)) continue;
    const st = K.cyl(root, 0.42 + r() * 0.12, 0.46, 0.08, mats.path, q.x + (r() - 0.5) * 0.25, 0.05, q.z + (r() - 0.5) * 0.25, 9, { cast: false });
    st.scale.z = 0.8 + r() * 0.3;
    st.rotation.y = r() * 3;
  }

  // ---------- plot 1 ----------
  house(K, root, -34, -36);
  // back hedge, front low fence with a gap at the corner
  for (const [x, z, w, d] of [[-32, -47.4, 31, 0.8], [-47.4, -32, 0.8, 31]]) {
    const h = K.box(root, w, 0.9, d, mats.hedge, x, 0.45, z);
    h.userData.respond = true;
  }
  for (let i = 0; i < 13; i++) {
    for (const [x, z] of [[-47 + i * 2.3, -16.4], [-16.4, -47 + i * 2.3]]) K.box(root, 0.16, 0.7, 0.16, mats.wood, x, 0.35, z);
  }
  K.box(root, 27.6, 0.08, 0.1, mats.wood, -33.2, 0.55, -16.4);
  K.box(root, 0.1, 0.08, 27.6, mats.wood, -16.4, 0.55, -33.2);

  // garden: flower beds and vegetable rows behind a little fence
  flowerBed(K, root, -24, -42.4, 5.5, 1.3, 36);
  flowerBed(K, root, -24, -39.2, 5.5, 1.3, 36);
  for (let row = 0; row < 3; row++) {
    K.box(root, 5.5, 0.18, 0.7, mats.soil, -24, 0.09, -35.6 + row * 1.15);
    for (let i = 0; i < 8; i++) K.ball(root, 0.22, row === 1 ? mats.leafWarm : mats.leaf, -26.4 + i * 0.68, 0.3, -35.6 + row * 1.15, 1);
  }
  for (let i = 0; i < 7; i++) K.box(root, 0.1, 0.55, 0.1, mats.wood, -27.2 + i * 1.07, 0.27, -33.6);
  K.box(root, 6.6, 0.07, 0.08, mats.wood, -24, 0.45, -33.6);
  bush(K, root, -38.8, -32.2, 1.1);
  bush(K, root, -30.2, -32.4, 0.9);
  bush(K, root, -38.6, -40.4, 1.2);
  flowerBed(K, root, -31.6, -33.0, 2.2, 0.8, 14);

  pond(K, root, -26.6, -24.2);
  bench(K, root, -22.0, -28.6, -0.6);
  for (const [x, z, s] of [[-44, -44, 1.3], [-41, -45.5, 1.0], [-45.5, -40, 1.1], [-44.8, -26, 1.2], [-42, -21, 0.9], [-21, -44.5, 1.1], [-35, -22, 0.9], [-19.5, -31, 1.0]]) tree(K, root, x, z, s);
  for (let i = 0; i < 40; i++) {
    const x = -46 + r() * 28, z = -26 + r() * 9;
    if (Math.hypot(x + 26.6, z + 24.2) < 6) continue;
    flower(K, root, x, z, mats.flowers[Math.floor(r() * mats.flowers.length)], 0.18);
  }

  // ---------- the neighbours: plots 2 and 4 are claimed, plot 3 is still free ----------
  for (const [cx, cz, hx, hz, roof] of [[32, -32, 31, -37, mats.door], [-32, 32, -37, 30, mats.tent]]) {
    K.flat(root, new THREE.PlaneGeometry(31.4, 31.4), mats.lawn, cx, 0.02, cz);
    house(K, root, hx, hz, { light: false, roof });
    flowerBed(K, root, hx + 7, hz + 1, 1.2, 4, 18);
    bush(K, root, hx - 4.6, hz + 3.6, 1.0);
    for (const [dx, dz, sc] of [[-10, -9, 1.2], [9, -10, 1.0], [-12, 4, 1.1], [12, 9, 0.9]]) tree(K, root, cx + dx, cz + dz, sc);
  }
  for (const [x, z] of [[17, 17], [47, 17], [17, 47], [47, 47]]) K.box(root, 0.2, 0.9, 0.2, mats.wood, x, 0.45, z);

  // ---------- the plaza corner ----------
  fountain(K, root, 0, 0, 1.2);
  tent(K, root, -10.5, -3.2, 1.25);
  bench(K, root, -4.2, -9.6, 0.4);
  bench(K, root, -9.6, 3.6, 2.0);
  bench(K, root, 7.5, -7.5, -0.75);
  lamp(K, root, -12.4, -12.4);
  lamp(K, root, -2.6, -12.8);
  lamp(K, root, 12.4, -12.4);
  lamp(K, root, -12.8, 6.5);
  for (const deg of [22.5, 67.5, 112.5, 157.5, 292.5, 337.5]) {
    const a = (deg * Math.PI) / 180, x = Math.cos(a) * 13, z = Math.sin(a) * 13;
    K.box(root, 1.6, 0.6, 1.6, mats.stone, x, 0.3, z);
    tree(K, root, x, z, 0.8);
  }
  newsstand(K, root, 9.6, 9.6, -Math.PI * 0.75);
  flowerBed(K, root, 0, -13.6, 4, 0.9, 20);
  flowerBed(K, root, -13.6, -1, 0.9, 4, 20);

  // ---------- the rest of the block, and woods beyond ----------
  for (let i = 0; i < 230; i++) {
    const x = -100 + r() * 175, z = -100 + r() * 175;
    const inPlot1 = (x > -49 && x < -15 && z > -49 && z < -15) || (x > 15 && x < 49 && z > -49 && z < -15) || (x > -49 && x < -15 && z > 15 && z < 49);
    const inPlaza = Math.abs(x) < 18 && Math.abs(z) < 18;
    const ring = Math.max(Math.abs(x + 0), Math.abs(z + 0));
    if (inPlot1 || inPlaza) continue;
    const woods = x < -52 || z < -52 || x > 52 || z > 52;
    if (!woods && r() < 0.72) continue;
    void ring;
    tree(K, root, x, z, 0.9 + r() * 0.7);
  }
  for (let i = 0; i < 260; i++) {
    const x = -60 + r() * 120, z = -60 + r() * 120;
    if ((x > -49 && x < -15 && z > -49 && z < -15) || (x > 15 && x < 49 && z > -49 && z < -15) || (x > -49 && x < -15 && z > 15 && z < 49) || (Math.abs(x) < 17 && Math.abs(z) < 17)) continue;
    if (r() < 0.12) rock(K, root, x, z, 0.6 + r());
    else flower(K, root, x, z, mats.flowers[Math.floor(r() * mats.flowers.length)], 0.16);
  }
  if (S.name === 'Spirit garden') {
    for (const [x, z] of [[-45, -36], [-20, -46], [-50, -14], [-14, -52], [20, -24], [-26, 22]]) mushrooms(K, root, x, z);
    spiritExtras(K);
  }

  mergeStatic(root, S, mats);
  return { root, mats, dyn: K.dyn };
}

// mist layers and floating motes: the spirit world's air
function spiritExtras(K) {
  const { root, r } = K;
  for (const [y, rep] of [[0.35, 5], [1.1, 3.5]]) {
    const t = glowTex('mist').clone();
    t.repeat.set(rep, rep);
    t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshBasicMaterial({ map: t, color: '#ffffff', transparent: true, depthWrite: false, opacity: 0, fog: true }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(-14, y, -14);
    m.userData = { dynamic: true, base: 1 / y };
    m.renderOrder = 2;
    root.add(m);
    K.dyn.mist.push(m);
  }
  const n = 220;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([-50 + r() * 70, 0.4 + r() * 3.5, -50 + r() * 70], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.userData.base = pos.slice();
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex('mote'), color: '#fff0b0', size: 0.35, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  pts.userData.dynamic = true;
  pts.frustumCulled = false;
  root.add(pts);
  K.dyn.motes = pts;
}

// ---------------------------------------------------------------- bake still meshes into one per material
function wobble(g, amp) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(
      i,
      x + amp * (Math.sin(x * 0.9 + z * 1.3 + y * 0.7) * 0.5 + Math.sin(z * 2.1 - x * 0.6 + 1.3) * 0.5),
      y + amp * 0.4 * Math.sin(y * 1.7 + x * 1.1 + z * 0.3),
      z + amp * (Math.sin(z * 0.8 + y * 1.9 + x * 0.4) * 0.5 + Math.sin(x * 1.9 + z * 0.5 + 2.1) * 0.5),
    );
  }
}

// box-projected UVs in world space: every surface gets the same texture scale
function boxUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function clean(g) {
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}

function mergeStatic(root, S, mats) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const victims = [];
  const lines = [];
  const creases = [];
  const amp = S.wobble || 0;
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.dynamic) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (amp) wobble(g, amp);
    if (o.material.map) boxUV(g, o.material.userData.tile || 3);
    buckets.get(key).geos.push(clean(g));
    if (o.userData.outline && mats.outline) {
      let s = o.geometry.clone();
      for (const name of Object.keys(s.attributes)) if (name !== 'position') s.deleteAttribute(name);
      s = mergeVertices(s, 1e-3);
      s.computeVertexNormals();
      s = s.toNonIndexed();
      s.applyMatrix4(o.matrixWorld);
      if (amp) wobble(s, amp);
      lines.push(clean(s));
      const e = new THREE.EdgesGeometry(o.geometry, 50);
      e.applyMatrix4(o.matrixWorld);
      if (amp) wobble(e, amp);
      creases.push(e);
    }
    victims.push(o);
  });
  for (const o of victims) o.parent.remove(o);
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    root.add(mesh);
  }
  if (lines.length) root.add(new THREE.Mesh(mergeGeometries(lines, false), mats.outline));
  if (creases.length) {
    // thin inner lines where faces meet at a sharp angle; the thick outline is the silhouette
    const ink = new THREE.LineSegments(mergeGeometries(creases, false), new THREE.LineBasicMaterial({ color: S.outline.color, transparent: true }));
    ink.userData.creases = true;
    root.add(ink);
    mats.creases = ink.material;
  }
}
