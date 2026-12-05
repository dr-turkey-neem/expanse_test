// Kinds of people. Each kind has its own body and its own way of moving.
// Day 1: grown-up, toy, wisp. Ghosts, lizard people and others slot in here later.
import * as THREE from 'three';
import { MOVE } from '../config.js';

export const KINDS = {
  grownup: { label: 'Grown-up', blurb: 'Sims proportions' },
  toy: { label: 'Toy', blurb: 'big head, short legs' },
  wisp: { label: 'Wisp', blurb: 'a floating glow' },
};

export const COLORS = ['#2f7d6d', '#c9824f', '#b8577a', '#3b5b92', '#e0a43c', '#7a5bb5', '#d9534f', '#5c9b4a'];

const SKIN = ['#f0c8a8', '#d9a07a', '#b97a52', '#8d5a3b', '#5e3a24'];
const HAIR = ['#2b1d14', '#121212', '#b5763a', '#d8b16a', '#8a3b22', '#9aa0a6'];
const PANTS = ['#2f3a4f', '#5b4b3a', '#3a4a5a', '#4a4f3a', '#2a2a2e'];

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const PROPS = {
  grownup: { hip: 0.86, legLen: 0.6, legR: 0.08, torsoR: 0.17, torsoLen: 0.36, torsoY: 1.16, shoulderY: 1.42, shoulderX: 0.23, armLen: 0.5, armR: 0.052, headR: 0.115, headY: 1.63 },
  toy: { hip: 0.42, legLen: 0.22, legR: 0.085, torsoR: 0.2, torsoLen: 0.16, torsoY: 0.63, shoulderY: 0.76, shoulderX: 0.25, armLen: 0.26, armR: 0.065, headR: 0.25, headY: 1.08 },
};

const mats = new Map();
function mat(color, rough = 0.8, extra = {}) {
  const k = color + rough + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  return mats.get(k);
}
function part(parent, geo, m, x, y, z, cast = true) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildHuman(a, P) {
  const h = hash(a.name);
  const look = {
    skin: SKIN[h % SKIN.length], hair: HAIR[(h >> 4) % HAIR.length], pants: PANTS[(h >> 8) % PANTS.length],
    shirt: a.color, shoes: '#3a2a20', broad: (h >> 12) % 2 ? 1.28 : 1,
  };
  const body = a.body;
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * P.legR * 1.25 * look.broad, P.hip, 0);
    body.add(hip);
    part(hip, new THREE.CapsuleGeometry(P.legR, P.legLen, 4, 10), mat(look.pants), 0, -P.hip / 2 + P.legR * 0.3, 0);
    part(hip, new THREE.BoxGeometry(P.legR * 2.1, P.legR * 1.1, P.legR * 3.2), mat(look.shoes, 0.6), 0, -P.hip + P.legR * 0.55, P.legR * 0.5);
    legs.push(hip);
  }
  const torso = part(body, new THREE.CapsuleGeometry(P.torsoR, P.torsoLen, 4, 14), mat(look.shirt), 0, P.torsoY, 0);
  torso.scale.set(look.broad, 1, 0.72 * (look.broad > 1 ? 1.1 : 1));
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * P.shoulderX * look.broad, P.shoulderY, 0);
    body.add(sh);
    part(sh, new THREE.CapsuleGeometry(P.armR, P.armLen, 4, 8), mat(look.shirt), 0, -P.armLen / 2 - P.armR * 0.2, 0);
    part(sh, new THREE.SphereGeometry(P.armR * 1.1, 10, 8), mat(look.skin), 0, -P.armLen - P.armR * 1.4, 0);
    arms.push(sh);
  }
  const head = new THREE.Group();
  head.position.y = P.headY;
  body.add(head);
  part(head, new THREE.SphereGeometry(P.headR, 24, 18), mat(look.skin, 0.7), 0, 0, 0);
  const hair = part(head, new THREE.SphereGeometry(P.headR * 1.07, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(look.hair, 0.9), 0, P.headR * 0.08, -P.headR * 0.08);
  hair.rotation.x = -0.25;
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(P.headR * 0.11, 8, 6), mat('#1d1d1f', 0.4), s * P.headR * 0.36, P.headR * 0.05, P.headR * 0.92, false);
  a.parts = { legs, arms, head };
  a.height = P.headY + P.headR;
}

function animateHuman(a) {
  const { legs, arms, head } = a.parts;
  const sw = Math.sin(a.phase) * (a.kind === 'toy' ? 0.8 : 0.65) * a.move;
  legs[0].rotation.x = sw;
  legs[1].rotation.x = -sw;
  arms[0].rotation.x = -sw * 0.8;
  arms[1].rotation.x = sw * 0.8;
  arms[0].rotation.z = -0.06;
  arms[1].rotation.z = 0.06;
  const bob = a.kind === 'toy' ? 0.06 : 0.045;
  a.body.position.y = Math.abs(Math.cos(a.phase)) * bob * a.move + Math.sin(a.phase * 0.35) * 0.006 * (1 - a.move);
  a.body.rotation.z = a.kind === 'toy' ? Math.sin(a.phase) * 0.08 * a.move : 0; // the toy waddles
  head.rotation.y = Math.sin(a.phase * 0.21) * 0.25 * (1 - a.move);
}

function buildWisp(a) {
  const c = new THREE.Color(a.color);
  const glow = new THREE.Color(a.color).lerp(new THREE.Color('#ffffff'), 0.2);
  const body = a.body;
  const float = new THREE.Group();
  float.position.y = 1.15;
  body.add(float);
  const core = part(float, new THREE.SphereGeometry(0.36, 28, 20), new THREE.MeshStandardMaterial({ color: glow, emissive: c, emissiveIntensity: 1.6, roughness: 0.3 }), 0, 0, 0);
  const halo = part(float, new THREE.SphereGeometry(0.56, 24, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.22, depthWrite: false }), 0, 0, 0, false);
  const tail = part(float, new THREE.ConeGeometry(0.24, 0.9, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.35, depthWrite: false }), 0, -0.05, -0.5, false);
  tail.rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) {
    const eye = part(float, new THREE.SphereGeometry(0.045, 10, 8), mat('#1d1d1f', 0.3), s * 0.12, 0.06, 0.33, false);
    eye.scale.y = 1.5;
  }
  const sparks = [];
  for (let i = 0; i < 4; i++) sparks.push(part(float, new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff8e0' }), 0, 0, 0, false));
  a.parts = { float, core, halo, tail, sparks };
  a.height = 1.6;
}

function animateWisp(a, t) {
  const { float, halo, tail, sparks } = a.parts;
  float.position.y = 1.15 + Math.sin(t * 2.1 + a.seed) * 0.08;
  float.rotation.x = a.move * 0.35; // leans into the drift
  tail.scale.set(1, 1 + a.speed * 0.25, 1);
  tail.position.z = -0.5 - a.speed * 0.08;
  halo.scale.setScalar(1 + Math.sin(t * 3 + a.seed) * 0.06);
  sparks.forEach((s, i) => {
    const ang = t * (1.4 + i * 0.3) + i * 1.7 + a.seed;
    s.position.set(Math.cos(ang) * 0.55, Math.sin(ang * 1.3) * 0.25, Math.sin(ang) * 0.55);
  });
}

/** A person in the world. `name`, `kind` and `color` decide how they look. */
export function makePerson(scene, { name, kind, color }, x = 0, z = 0) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const a = { root, name, kind, color, vel: new THREE.Vector3(), target: null, heading: 0, move: 0, speed: 0, phase: Math.random() * 6, seed: Math.random() * 10, maxSpeed: MOVE.walk };
  dressPerson(a, { name, kind, color });
  return a;
}

export function dressPerson(a, { name = a.name, kind = a.kind, color = a.color }) {
  Object.assign(a, { name, kind, color });
  for (const c of [...a.root.children]) a.root.remove(c);
  a.body = new THREE.Group();
  a.root.add(a.body);
  if (kind === 'wisp') buildWisp(a);
  else buildHuman(a, PROPS[kind] || PROPS.grownup);
}

/** Moves toward `a.target` with eased acceleration and turning, then animates the body. */
export function stepPerson(a, dt, t, colliders = []) {
  const want = new THREE.Vector3();
  if (a.target) {
    want.subVectors(a.target, a.root.position).setY(0);
    const d = want.length();
    if (d < 0.05) a.target = null;
    else want.multiplyScalar(Math.min(a.maxSpeed, d * 3) / d);
  }
  a.vel.lerp(want, 1 - Math.exp(-dt * MOVE.accel));
  a.root.position.addScaledVector(a.vel, dt);
  for (const c of colliders) {
    const dx = a.root.position.x - c.x, dz = a.root.position.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d < c.r + 0.3 && d > 1e-4) {
      a.root.position.x = c.x + (dx / d) * (c.r + 0.3);
      a.root.position.z = c.z + (dz / d) * (c.r + 0.3);
    }
  }
  a.speed = a.vel.length();
  if (a.speed > 0.05) {
    const h = Math.atan2(a.vel.x, a.vel.z);
    let dh = h - a.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    a.heading += dh * (1 - Math.exp(-dt * MOVE.turn));
    a.root.rotation.y = a.heading;
  }
  a.move += ((a.speed > 0.1 ? 1 : 0) - a.move) * (1 - Math.exp(-dt * 8));
  a.phase += dt * (4 + a.speed * 2.2);
  if (a.kind === 'wisp') animateWisp(a, t);
  else animateHuman(a);
}
