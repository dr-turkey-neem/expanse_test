// Kinds of people. Each kind has its own body and its own way of moving.
// Everyone starts as a wisp (src/people/wisp.js); toy and grown-up are bodies grown with coins.
// Ghosts, lizard people and others slot in here later.
import * as THREE from 'three';
import { MOVE, WISP } from '../config.js';
import { buildWisp, animateWisp, trailWisp, cleanLook, dotTexture } from './wisp.js';

export const KINDS = {
  wisp: { label: 'Wisp', blurb: 'a floating glow' },
  toy: { label: 'Toy', blurb: 'big head, short legs' },
  grownup: { label: 'Grown-up', blurb: 'Sims proportions' },
};

/** Bodies that aren't for players, registered elsewhere (src/people/npcs.js): kind → { build(f, a), animate(f, a, t, dt) }. */
export const EXTRA_FORMS = {};

export const COLORS = ['#2f7d6d', '#c9824f', '#b8577a', '#3b5b92', '#e0a43c', '#7a5bb5', '#d9534f', '#5c9b4a', '#4fb3bf', '#d8e2f0'];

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
  if (!mats.has(k)) mats.set(k, Object.assign(new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }), { userData: { shared: true } }));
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

function buildHuman(f, a, P) {
  const h = hash(a.name);
  const look = {
    skin: SKIN[h % SKIN.length], hair: HAIR[(h >> 4) % HAIR.length], pants: PANTS[(h >> 8) % PANTS.length],
    shirt: a.color, shoes: '#3a2a20', broad: (h >> 12) % 2 ? 1.28 : 1,
  };
  const body = f.body;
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
  f.parts = { legs, arms, head };
  f.height = P.headY + P.headR;
}

function animateHuman(f, a) {
  const { legs, arms, head } = f.parts;
  const toy = f.kind === 'toy';
  const sw = Math.sin(a.phase) * (toy ? 0.8 : 0.65) * a.move;
  legs[0].rotation.x = sw;
  legs[1].rotation.x = -sw;
  arms[0].rotation.x = -sw * 0.8;
  arms[1].rotation.x = sw * 0.8;
  arms[0].rotation.z = -0.06;
  arms[1].rotation.z = 0.06;
  const bob = toy ? 0.06 : 0.045;
  f.body.position.y = Math.abs(Math.cos(a.phase)) * bob * a.move + Math.sin(a.phase * 0.35) * 0.006 * (1 - a.move);
  f.body.rotation.set(0, 0, toy ? Math.sin(a.phase) * 0.08 * a.move : 0); // the toy waddles
  head.rotation.y = Math.sin(a.phase * 0.21) * 0.25 * (1 - a.move);
  // wave: the right arm goes up and waves
  const e = a.emote;
  if (e?.k === 'wave') {
    const p = e.t / e.dur, env = Math.sin(Math.PI * Math.min(1, p));
    arms[0].rotation.x = 0;
    arms[0].rotation.z = -0.06 - env * (2.5 + Math.sin(p * Math.PI * 8) * 0.3);
  }
}

function buildForm(a, kind) {
  const f = { kind, body: new THREE.Group(), parts: null, height: 1.6 };
  if (EXTRA_FORMS[kind]) EXTRA_FORMS[kind].build(f, a);
  else if (kind === 'wisp') buildWisp(f, a, a.look);
  else buildHuman(f, a, PROPS[kind] || PROPS.grownup);
  return f;
}

function animateForm(f, a, t, dt) {
  if (EXTRA_FORMS[f.kind]) return EXTRA_FORMS[f.kind].animate(f, a, t, dt);
  if (f.kind === 'wisp') {
    f.body.position.y = 0;
    f.body.rotation.set(0, 0, 0);
    animateWisp(f, a, t, dt);
  } else animateHuman(f, a);
}

function dispose(obj) {
  obj.removeFromParent();
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.material && !o.material.userData.shared) o.material.dispose();
  });
}

/** A person in the world. `name`, `kind`, `color` and `look` (the wisp's choices) decide how they look. */
export function makePerson(scene, profile, x = 0, z = 0) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const a = { root, vel: new THREE.Vector3(), target: null, heading: 0, move: 0, speed: 0, phase: Math.random() * 6, seed: Math.random() * 10, maxSpeed: MOVE.walk };
  dressPerson(a, profile);
  return a;
}

/**
 * Changes how someone looks. `how`: nothing for a quick pop, 'switch' to morph into another
 * form, 'unlock' for the bigger moment the first time a body is grown.
 */
export function dressPerson(a, { name = a.name, kind = a.kind, color = a.color, look = a.look }, how = null) {
  Object.assign(a, { name, kind: KINDS[kind] || EXTRA_FORMS[kind] ? kind : 'wisp', color, look: cleanLook(look) });
  const next = buildForm(a, a.kind);
  const old = a.form;
  if (old && how) {
    if (a.prev) dispose(a.prev.body);
    if (a.morph) dispose(a.morph.fx);
    a.prev = old;
    a.morph = { t: 0, dur: WISP.morph[how] || WISP.morph.switch, big: how === 'unlock', fx: morphFx(a, how === 'unlock'), burst: false };
    a.root.add(a.morph.fx);
    a.emote = null;
    next.body.scale.setScalar(0.001);
  } else if (old) {
    dispose(old.body);
    if (a.morph) next.body.scale.copy(old.body.scale);
    else a.pop = 0;
  }
  a.form = next;
  a.root.add(next.body);
  a.height = next.height;
}

/** Takes someone out of the world for good. */
export function removePerson(a) {
  for (const o of [a.form?.body, a.prev?.body, a.morph?.fx]) if (o) dispose(o);
  a.root.removeFromParent();
}

/** Plays an emote: 'bounce', 'spin', 'wave' or 'brighten'. Ignored mid-morph. */
export function emote(a, k) {
  if (a.morph || !WISP.emote[k]) return;
  a.emote = { k, t: 0, dur: WISP.emote[k] };
  if (k === 'brighten' && a.kind !== 'wisp') {
    // bodies don't glow, so they get a little shower of sparkles instead
    const fx = burstFx(a, 18, 0.9);
    a.root.add(fx);
    a.sparkle = { fx, t: 0 };
  }
}

// ---------- the morph: a wisp grows into a body, a body folds back into a wisp ----------

function burstFx(a, n, y) {
  const c = new THREE.Color(a.color).lerp(new THREE.Color('#fff4d8'), 0.45);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  pts.userData.motes = Array.from({ length: n }, (_, i) => {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4, up = 1.2 + Math.random() * 2.2, out = 1.4 + Math.random() * 1.8;
    return { x: 0, y, z: 0, vx: Math.cos(ang) * out, vy: up, vz: Math.sin(ang) * out };
  });
  pts.userData.color = c;
  return pts;
}

function stepBurst(pts, dt, q) {
  const pos = pts.geometry.attributes.position, col = pts.geometry.attributes.color, c = pts.userData.color;
  pts.userData.motes.forEach((m, i) => {
    m.vy -= 3.2 * dt;
    m.vx *= Math.exp(-1.5 * dt); m.vz *= Math.exp(-1.5 * dt);
    m.x += m.vx * dt; m.y = Math.max(0.05, m.y + m.vy * dt); m.z += m.vz * dt;
    pos.setXYZ(i, m.x, m.y, m.z);
    col.setXYZW(i, c.r, c.g, c.b, (1 - q) * (0.6 + 0.4 * Math.sin(q * 30 + i)));
  });
  pos.needsUpdate = col.needsUpdate = true;
}

function morphFx(a, big) {
  const fx = new THREE.Group();
  const c = new THREE.Color(a.color).lerp(new THREE.Color('#fff4d8'), 0.5);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  flash.position.y = 0.95;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  const burst = burstFx(a, big ? 30 : 14, 0.95);
  burst.visible = false;
  fx.add(flash, ring, burst);
  fx.userData = { flash, ring, burst };
  return fx;
}

const ss = (e0, e1, x) => THREE.MathUtils.smoothstep(x, e0, e1);
const backOut = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

function stepMorph(a, dt) {
  const m = a.morph;
  m.t += dt;
  const p = Math.min(1, m.t / m.dur);
  const H = m.big ? 0.5 : 0.42; // the moment the old form is gone and the new one starts to grow
  const { flash, ring, burst } = m.fx.userData;

  // the old form: a big moment swells and spins up first, then folds into the light
  if (a.prev) {
    const b = a.prev.body;
    const swell = m.big ? 0.35 * ss(0, H * 0.7, p) : 0;
    const s = Math.max(0.001, (1 + swell) * (1 - ss(m.big ? H * 0.6 : 0, H, p)));
    b.scale.setScalar(s);
    m.spin = (m.spin || 0) + (m.big ? 2 + 40 * p * p : 14 * p) * dt;
    b.rotation.y += m.spin;
    b.position.y += (m.big ? 0.4 : 0.15) * ss(0, H, p);
    if (p >= H) { dispose(b); a.prev = null; }
  }

  // the light in between
  const fs = 0.3 + 1.0 * ss(0.05, H, p) + 0.9 * ss(H, H + 0.25, p);
  flash.scale.setScalar(fs * (m.big ? 1.15 : 1));
  flash.material.opacity = 0.85 * ss(0.05, H, p) * (1 - ss(H, H + 0.2, p));

  // the new form grows out of it
  const q = Math.max(0, (p - H) / (1 - H));
  const b = a.form.body;
  b.scale.setScalar(Math.max(0.001, q <= 0 ? 0 : backOut(Math.min(1, q / 0.7))));
  b.rotation.y += (1 - ss(0, 1, q)) * Math.PI * (m.big ? 2 : 1);
  if (q > 0) {
    if (!m.burst) { m.burst = true; burst.visible = true; }
    stepBurst(burst, dt, q);
    ring.scale.setScalar(1 + 7 * (1 - (1 - q) ** 3) * (m.big ? 1.3 : 0.8));
    ring.material.opacity = 0.65 * (1 - q);
  }
  if (p >= 1) {
    b.scale.setScalar(1);
    dispose(m.fx);
    a.morph = null;
  }
}

/**
 * Moves toward `a.target` with eased acceleration and turning, then animates the body.
 * `solid` (src/build/solid.js) stops people at walls; `a.path` is a way round them, corner by corner.
 */
export function stepPerson(a, dt, t, colliders = [], solid = null) {
  // following a path: aim at the next corner, and don't slow down until the last one
  if (a.path) {
    if (a.target !== a.wp) a.path = null; // someone sent you somewhere else
    else if (a.path.length > 1 && Math.hypot(a.wp.x - a.root.position.x, a.wp.z - a.root.position.z) < 0.45) { a.path.shift(); a.target = a.wp = a.path[0]; }
  }
  const want = new THREE.Vector3();
  if (a.target) {
    want.subVectors(a.target, a.root.position).setY(0);
    const d = want.length();
    if (d < 0.05) { a.target = null; a.path = null; }
    else want.multiplyScalar(Math.min(a.maxSpeed, a.path?.length > 1 ? a.maxSpeed : d * 3) / d);
  }
  a.vel.lerp(want, 1 - Math.exp(-dt * MOVE.accel));
  const px = a.root.position.x, pz = a.root.position.z;
  a.root.position.addScaledVector(a.vel, dt);
  for (const c of colliders) {
    const dx = a.root.position.x - c.x, dz = a.root.position.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d < c.r + 0.3 && d > 1e-4) {
      a.root.position.x = c.x + (dx / d) * (c.r + 0.3);
      a.root.position.z = c.z + (dz / d) * (c.r + 0.3);
    }
  }
  if (solid) solid.collide(a, px, pz, dt);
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

  if (a.emote) a.emote.t += dt;
  animateForm(a.form, a, t, dt);
  if (a.prev) animateForm(a.prev, a, t, dt);

  // emotes every form can do
  const e = a.emote;
  if (e) {
    const p = Math.min(1, e.t / e.dur), b = a.form.body;
    if (e.k === 'bounce') b.position.y += Math.abs(Math.sin(p * Math.PI * 2)) * (a.kind === 'wisp' ? 0.5 : 0.35) * (1 - p * 0.35);
    if (e.k === 'spin') b.rotation.y += ss(0, 1, p) * Math.PI * 2;
    if (p >= 1) a.emote = null;
  }
  if (a.sparkle) {
    a.sparkle.t += dt;
    const q = Math.min(1, a.sparkle.t / WISP.emote.brighten);
    stepBurst(a.sparkle.fx, dt, q);
    if (q >= 1) { dispose(a.sparkle.fx); a.sparkle = null; }
  }

  if (a.morph) stepMorph(a, dt);
  else if (a.pop !== undefined && a.pop < 1) {
    a.pop = Math.min(1, a.pop + dt / WISP.pop);
    a.form.body.scale.setScalar(1 + Math.sin(Math.PI * a.pop) * 0.14 * (1 - a.pop * 0.5));
  }
  if (a.morph && a.prev) a.height = a.prev.height;
  else a.height = a.form.height;

  for (const f of [a.form, a.prev]) if (f?.kind === 'wisp') trailWisp(f, a, t, dt);
}
