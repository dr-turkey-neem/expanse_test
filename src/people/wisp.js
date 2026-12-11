// The wisp: everyone's first form. A floating ball of glowing wool with bead eyes
// (style board 02, look C). Its looks are choices (WISP_LOOKS); its numbers live in
// config.js (WISP).
import * as THREE from 'three';
import { WISP } from '../config.js';
import { tex } from '../world/textures.js';
import { fxLevel } from '../world/lightfx.js';

/** Every choice a wisp has, with the label the panel shows. The first of each is the default. */
export const WISP_LOOKS = {
  glow: { glowing: 'Glowing', soft: 'Soft', radiant: 'Radiant' },
  trail: { comet: 'Comet', stardust: 'Stardust', ribbon: 'Ribbon', calm: 'Calm' },
  eyes: { ovals: 'Bright', happy: 'Happy', sleepy: 'Sleepy', sparkly: 'Sparkly' },
  hat: { none: 'Nothing', leaf: 'Leaf', tophat: 'Tiny hat', halo: 'Halo' },
};

/** Fills in anything missing or unknown with the default, so old or odd data still makes a wisp. */
export function cleanLook(l) {
  const out = {};
  for (const [k, opts] of Object.entries(WISP_LOOKS)) out[k] = l && l[k] in opts ? l[k] : Object.keys(opts)[0];
  return out;
}

const WHITE = new THREE.Color('#ffffff');
const R = 0.36; // the glow's radius
const WOOL = 0.72; // wool hides some of the glow: its fibers show
const AURA = { size: 2.4, opacity: 0.6 };

let dot;
/** A soft round dot for sparkles. */
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#ffffffff');
  r.addColorStop(0.35, '#ffffffaa');
  r.addColorStop(1, '#ffffff00');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(c);
  dot.colorSpace = THREE.SRGBColorSpace;
  return dot;
}

function add(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** Puts a small piece on the glow's surface, facing out. */
function onSurface(mesh, x, y, r = R - 0.006) {
  const n = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y))).normalize();
  mesh.position.copy(n).multiplyScalar(r);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  return mesh;
}

// glossy black beads, sewn on
const INK = () => new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.12 });

function buildEyes(float, kind) {
  const g = new THREE.Group();
  float.add(g);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    onSurface(e, s * 0.12, 0.06);
    g.add(e);
    if (kind === 'ovals') {
      add(e, new THREE.SphereGeometry(0.045, 12, 10), INK()).scale.set(1, 1.5, 0.6);
    } else if (kind === 'happy') {
      add(e, new THREE.TorusGeometry(0.045, 0.014, 6, 16, Math.PI), INK(), 0, -0.015, 0.004);
      const blush = onSurface(add(g, new THREE.CircleGeometry(0.05, 18), new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.5, depthWrite: false })), s * 0.2, -0.04, R + 0.002);
      blush.scale.y = 0.7;
    } else if (kind === 'sleepy') {
      const lid = add(e, new THREE.CapsuleGeometry(0.013, 0.07, 4, 8), INK(), 0, -0.01, 0.004);
      lid.rotation.z = Math.PI / 2 + s * 0.18;
    } else {
      // sparkly: big round eyes with a glint
      add(e, new THREE.SphereGeometry(0.062, 14, 12), INK()).scale.z = 0.55;
      add(e, new THREE.SphereGeometry(0.019, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.02 * -s + 0.01, 0.024, 0.032);
    }
    eyes.push(e);
  }
  return { group: g, eyes, blinks: kind === 'ovals' || kind === 'sparkly' };
}

function buildHat(float, kind, color) {
  if (kind === 'none') return null;
  const h = new THREE.Group();
  float.add(h);
  const pivot = new THREE.Group(); // sways on a spring
  h.add(pivot);
  if (kind === 'leaf') {
    h.position.y = R - 0.02;
    const green = new THREE.MeshStandardMaterial({ color: '#76b555', roughness: 0.55, emissive: '#2f5a1c', emissiveIntensity: 0.25 });
    add(pivot, new THREE.CylinderGeometry(0.011, 0.014, 0.13, 6), new THREE.MeshStandardMaterial({ color: '#5a7a35', roughness: 0.7 }), 0, 0.06, 0);
    const big = add(pivot, new THREE.SphereGeometry(0.1, 14, 10), green, 0.075, 0.135, 0);
    big.scale.set(1, 0.2, 0.48);
    big.rotation.z = 0.5;
    const small = add(pivot, new THREE.SphereGeometry(0.065, 12, 8), green, -0.05, 0.11, 0);
    small.scale.set(1, 0.2, 0.5);
    small.rotation.z = -0.6;
  } else if (kind === 'tophat') {
    h.position.y = R - 0.045;
    h.rotation.set(-0.12, 0, -0.26);
    const felt = new THREE.MeshStandardMaterial({ color: '#2c2633', roughness: 0.75 });
    add(pivot, new THREE.CylinderGeometry(0.17, 0.17, 0.018, 28), felt, 0, 0.01, 0);
    add(pivot, new THREE.CylinderGeometry(0.104, 0.114, 0.17, 24), felt, 0, 0.1, 0);
    add(pivot, new THREE.CylinderGeometry(0.117, 0.117, 0.036, 24), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), 0, 0.037, 0);
  } else if (kind === 'halo') {
    h.position.y = 0.56;
    const ring = add(pivot, new THREE.TorusGeometry(0.17, 0.021, 10, 40), new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffc94d', emissiveIntensity: 1.5, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2;
  }
  return { group: h, pivot, kind, sway: 0, swayV: 0 };
}

// ---------- trails that stay behind in the world ----------

function makeRibbon() {
  const N = 36;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return { mesh, N, pts: [] };
}

function makeStardust() {
  const N = 48;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false }));
  pts.frustumCulled = false;
  const motes = Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1 }));
  return { mesh: pts, motes, next: 0, carry: 0 };
}

/** Builds a wisp into form `f` (its body group) in `a`'s color with looks `look`. */
export function buildWisp(f, a, look) {
  look = cleanLook(look);
  const c = new THREE.Color(a.color);
  const glow = c.clone().lerp(WHITE, 0.2);
  const G = WISP.glow[look.glow];
  const float = new THREE.Group();
  float.position.y = WISP.float;
  f.body.add(float);
  // wool: felt fibers in the color and in the glow, so the light comes through the fibers
  const core = add(float, new THREE.SphereGeometry(R, 28, 20), new THREE.MeshStandardMaterial({
    color: glow, emissive: c, emissiveIntensity: G.core * WOOL, roughness: 1,
    map: tex('felt', 2), emissiveMap: tex('felt', 2), bumpMap: tex('feltBump', 2), bumpScale: 2,
  }));
  core.castShadow = true;
  const halo = add(float, new THREE.SphereGeometry(0.56, 24, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: G.halo, depthWrite: false }));
  // a soft light around it, stronger at dusk
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  float.add(aura);
  let tail = null;
  if (look.trail === 'comet') {
    tail = add(float, new THREE.ConeGeometry(0.24, 0.9, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.35, depthWrite: false }), 0, -0.05, -0.5);
    tail.rotation.x = -Math.PI / 2;
  }
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fff8e0' });
  const sparks = [];
  for (let i = 0; i < 4; i++) sparks.push(add(float, new THREE.SphereGeometry(0.035, 8, 6), sparkMat));
  const eyes = buildEyes(float, look.eyes);
  const hat = buildHat(float, look.hat, c);

  // ribbon and stardust live in world space: a group that undoes the body's own transform
  let trail = null;
  if (look.trail === 'ribbon' || look.trail === 'stardust') {
    trail = look.trail === 'ribbon' ? makeRibbon() : makeStardust();
    trail.kind = look.trail;
    trail.group = new THREE.Group();
    trail.group.matrixAutoUpdate = false;
    trail.group.add(trail.mesh);
    f.body.add(trail.group);
  }
  f.parts = { float, core, halo, aura, tail, sparks, eyes, hat, trail, G, glow, trailColor: c.clone().lerp(WHITE, 0.12), blinkIn: 1 + Math.random() * 3, blinkT: -1 };
  f.height = 1.6;
}

const smooth = (x) => x * x * (3 - 2 * x);

/** Floats, leans, blinks and sparkles. `a` is the person (speed, move, seed, emote). */
export function animateWisp(f, a, t, dt) {
  const P = f.parts;
  const { float, core, halo, aura, tail, sparks, eyes, hat, G } = P;
  const e = a.emote;
  const env = e ? Math.sin(Math.PI * Math.min(1, e.t / e.dur)) : 0;
  const bright = e?.k === 'brighten' ? smooth(env) : 0;

  float.position.y = WISP.float + Math.sin(t * 2.1 + a.seed) * WISP.bob;
  float.rotation.set(a.move * WISP.lean, 0, e?.k === 'wave' ? Math.sin((e.t / e.dur) * Math.PI * 6) * 0.38 * env : 0);
  if (tail) {
    tail.scale.set(1, 1 + a.speed * 0.25, 1);
    tail.position.z = -0.5 - a.speed * 0.08;
  }
  core.material.emissiveIntensity = G.core * WOOL * (1 + bright * 1.6);
  const level = Math.min(1, fxLevel.wisp), pulse = 1 + Math.sin(t * 3 + a.seed) * 0.06;
  aura.material.opacity = AURA.opacity * (0.35 + 0.65 * level) * (G.halo / 0.22) * (1 + bright * 0.6);
  aura.scale.setScalar(AURA.size * G.haloSize * pulse * (0.8 + 0.2 * level) * (1 + bright * 0.4));
  if (a.fx) a.fx.strength = 1 + bright;
  halo.scale.setScalar(G.haloSize * (1 + Math.sin(t * 3 + a.seed) * 0.06 + bright * 0.55));
  halo.material.opacity = G.halo * (1 + bright * 0.8);
  const spread = 0.55 * (1 + bright * 0.7);
  sparks.forEach((s, i) => {
    const ang = t * (1.4 + i * 0.3) * (1 + bright) + i * 1.7 + a.seed;
    s.position.set(Math.cos(ang) * spread, Math.sin(ang * 1.3) * 0.25, Math.sin(ang) * spread);
  });

  // blink now and then
  if (eyes.blinks) {
    P.blinkIn -= dt;
    if (P.blinkIn <= 0) { P.blinkT = 0; P.blinkIn = WISP.blinkEvery[0] + Math.random() * (WISP.blinkEvery[1] - WISP.blinkEvery[0]); }
    let lid = 1;
    if (P.blinkT >= 0) {
      P.blinkT += dt;
      lid = 1 - Math.sin(Math.min(1, P.blinkT / 0.16) * Math.PI) * 0.9;
      if (P.blinkT > 0.16) P.blinkT = -1;
    }
    for (const eye of eyes.eyes) eye.scale.y = lid;
  }

  // the hat sways on a spring: it trails behind when you set off and settles when you stop
  if (hat) {
    const want = -a.move * (hat.kind === 'halo' ? 0.15 : 0.45) + Math.sin(t * 1.7 + a.seed) * 0.06;
    hat.swayV += (want - hat.sway) * 70 * dt;
    hat.swayV *= Math.exp(-7 * dt);
    hat.sway += hat.swayV * dt;
    hat.pivot.rotation.x = hat.sway;
    if (hat.kind === 'halo') {
      hat.group.position.y = 0.56 + Math.sin(t * 1.6 + a.seed) * 0.025;
      hat.pivot.rotation.y = t * 0.6;
    }
  }
}

const tmpM = new THREE.Matrix4();
const head = new THREE.Vector3();
/** Runs once the body's place for this frame is final: lays the ribbon or stardust in the world. */
export function trailWisp(f, a, t, dt) {
  const tr = f.parts.trail;
  if (!tr) return;
  f.body.updateWorldMatrix(true, false);
  tr.group.matrix.copy(tmpM.copy(f.body.matrixWorld).invert());
  tr.group.matrixWorldNeedsUpdate = true;
  head.set(0, f.parts.float.position.y - 0.04, 0).applyMatrix4(f.body.matrixWorld);
  const life = WISP.trailLife;
  const glow = f.parts.trailColor;

  if (tr.kind === 'ribbon') {
    const pts = tr.pts;
    if (pts.length && Math.hypot(head.x - pts[pts.length - 1].x, head.z - pts[pts.length - 1].z) > 6) pts.length = 0; // they popped somewhere new: no streak across the block
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(head.x - last.x, head.z - last.z) > 0.06) pts.push({ x: head.x, y: head.y, z: head.z, age: 0 });
    else { last.x = head.x; last.y = head.y; last.z = head.z; last.age = 0; }
    for (const p of pts) p.age += dt;
    while (pts.length > tr.N || (pts.length && pts[0].age > life)) pts.shift();
    const pos = tr.mesh.geometry.attributes.position, col = tr.mesh.geometry.attributes.color;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let dx = q.x - o.x, dz = q.z - o.z;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      const k = n > 1 ? i / (n - 1) : 1; // 0 at the tail, 1 at the wisp
      const fade = 1 - p.age / life;
      const w = 0.42 * Math.pow(k, 0.7) * (0.4 + 0.6 * fade);
      const y = p.y + Math.sin(p.age * 7 + i * 0.6) * 0.04 * (1 - k);
      pos.setXYZ(i * 2, p.x - dz * w, y, p.z + dx * w);
      pos.setXYZ(i * 2 + 1, p.x + dz * w, y, p.z - dx * w);
      const al = Math.max(0, fade) ** 1.4 * 0.78 * Math.min(1, k * 3);
      col.setXYZW(i * 2, glow.r, glow.g, glow.b, al);
      col.setXYZW(i * 2 + 1, glow.r, glow.g, glow.b, al);
    }
    pos.needsUpdate = col.needsUpdate = true;
    tr.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
  } else {
    // stardust: little motes shed as you drift, more when you hurry
    tr.carry += dt * (1.5 + a.speed * 6);
    while (tr.carry >= 1) {
      tr.carry -= 1;
      const m = tr.motes[tr.next];
      tr.next = (tr.next + 1) % tr.motes.length;
      const ang = Math.random() * Math.PI * 2, r = Math.random() * 0.3;
      Object.assign(m, { x: head.x + Math.cos(ang) * r, y: head.y + (Math.random() - 0.5) * 0.4, z: head.z + Math.sin(ang) * r, vx: (Math.random() - 0.5) * 0.3, vy: -0.1 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 0.3, age: 0, life: life * (0.9 + Math.random() * 0.9) });
    }
    const pos = tr.mesh.geometry.attributes.position, col = tr.mesh.geometry.attributes.color;
    tr.motes.forEach((m, i) => {
      m.age += dt;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      const fade = Math.max(0, 1 - m.age / m.life);
      pos.setXYZ(i, m.x, m.y, m.z);
      const tw = 0.55 + 0.45 * Math.sin(m.age * 18 + i);
      const warm = i % 3 === 0 ? 1 : 0; // a few warm-white ones among the colored
      col.setXYZW(i, warm ? 1 : glow.r, warm ? 0.96 : glow.g, warm ? 0.85 : glow.b, fade * tw);
    });
    pos.needsUpdate = col.needsUpdate = true;
  }
}
