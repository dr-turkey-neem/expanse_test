// Avatars from simple shapes, in two proportions and two body shapes.
import * as THREE from 'three';
import { M } from './world.js';

export const PROPORTIONS = {
  // ~7 heads tall, like The Sims
  grownup: { hip: 0.86, legLen: 0.6, legR: 0.08, torsoR: 0.17, torsoLen: 0.36, torsoY: 1.16, shoulderY: 1.42, shoulderX: 0.23, armLen: 0.5, armR: 0.052, headR: 0.115, headY: 1.63 },
  // ~3 heads tall, like Animal Crossing or Club Penguin
  toy: { hip: 0.42, legLen: 0.22, legR: 0.085, torsoR: 0.2, torsoLen: 0.16, torsoY: 0.63, shoulderY: 0.76, shoulderX: 0.25, armLen: 0.26, armR: 0.065, headR: 0.25, headY: 1.08 },
};

const skinMats = new Map();
function mat(color, rough = 0.8) {
  const k = color + rough;
  if (!skinMats.has(k)) skinMats.set(k, M('avatar', { color, roughness: rough }));
  return skinMats.get(k);
}

function part(parent, geo, m, x, y, z) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Builds the body inside `root`, replacing what was there. */
export function dress(avatar, proportions) {
  const { root, look } = avatar;
  for (const c of [...root.children]) root.remove(c);
  const P = PROPORTIONS[proportions];
  const broad = look.body === 'broad' ? 1.28 : 1;
  const body = new THREE.Group();
  root.add(body);
  avatar.body = body;

  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * P.legR * 1.25 * broad, P.hip, 0);
    body.add(hip);
    part(hip, new THREE.CapsuleGeometry(P.legR, P.legLen, 4, 10), mat(look.pants), 0, -P.hip / 2 + P.legR * 0.3, 0);
    part(hip, new THREE.BoxGeometry(P.legR * 2.1, P.legR * 1.1, P.legR * 3.2), mat(look.shoes, 0.6), 0, -P.hip + P.legR * 0.55, P.legR * 0.5);
    legs.push(hip);
  }
  const torso = part(body, new THREE.CapsuleGeometry(P.torsoR, P.torsoLen, 4, 14), mat(look.shirt), 0, P.torsoY, 0);
  torso.scale.set(broad, 1, 0.72 * (broad > 1 ? 1.1 : 1));
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * (P.shoulderX * broad), P.shoulderY, 0);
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
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(P.headR * 0.11, 8, 6), mat('#1d1d1f', 0.4), s * P.headR * 0.36, P.headR * 0.05, P.headR * 0.92);
  avatar.parts = { legs, arms, head, torso };
  avatar.height = P.headY + P.headR;
}

export function makeAvatar(scene, look, proportions, x, z) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const avatar = { root, look, vel: new THREE.Vector3(), target: null, phase: Math.random() * 6, heading: 0, move: 0 };
  dress(avatar, proportions);
  return avatar;
}

/** Walks toward `target` with eased acceleration and turning. */
export function stepAvatar(a, dt, speed) {
  const want = new THREE.Vector3();
  if (a.target) {
    want.subVectors(a.target, a.root.position).setY(0);
    const d = want.length();
    if (d < 0.05) a.target = null;
    else want.multiplyScalar(Math.min(speed, d * 3) / d);
  }
  a.vel.lerp(want, 1 - Math.exp(-dt * 7));
  a.root.position.addScaledVector(a.vel, dt);
  const sp = a.vel.length();
  if (sp > 0.05) {
    const h = Math.atan2(a.vel.x, a.vel.z);
    let dh = h - a.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    a.heading += dh * (1 - Math.exp(-dt * 12));
    a.root.rotation.y = a.heading;
  }
  a.move += ((sp > 0.1 ? 1 : 0) - a.move) * (1 - Math.exp(-dt * 8));
  a.phase += dt * (4 + sp * 2.6);
  const { legs, arms, head } = a.parts;
  const sw = Math.sin(a.phase) * 0.65 * a.move;
  legs[0].rotation.x = sw;
  legs[1].rotation.x = -sw;
  arms[0].rotation.x = -sw * 0.8;
  arms[1].rotation.x = sw * 0.8;
  arms[0].rotation.z = -0.06;
  arms[1].rotation.z = 0.06;
  a.body.position.y = Math.abs(Math.cos(a.phase)) * 0.045 * a.move + Math.sin(a.phase * 0.35) * 0.006 * (1 - a.move);
  head.rotation.y = Math.sin(a.phase * 0.21) * 0.25 * (1 - a.move);
}
