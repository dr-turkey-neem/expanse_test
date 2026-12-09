// A little poof when something is removed: the piece squashes away and felt bits puff out.
import * as THREE from 'three';
import { craft } from '../world/craft.js';

const BALL = new THREE.IcosahedronGeometry(1, 1);

export function createPoof(scene) {
  const dying = []; // { g, t, s0 }
  const bits = []; // { m, t, life, v, size }
  const mats = ['#fff4e0', '#f6e9cf', '#ffffff', '#ead9bb'].map((c) => craft('felt', c));

  /** A removed piece's group: it pops up a touch and shrinks to nothing. */
  function piece(g) {
    if (!g) return;
    g.updateWorldMatrix(true, true);
    scene.attach(g);
    dying.push({ g, t: 0, s0: g.scale.clone(), y0: g.position.y });
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    puff(c.x, Math.min(c.y, 1.2), c.z, Math.max(0.6, Math.min(2.2, Math.max(size.x, size.z) * 0.6)));
  }
  /** Felt bits puff out around a point. */
  function puff(x, y, z, r = 1, n = 9) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(BALL, mats[i % mats.length]);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      m.position.set(x + Math.cos(a) * r * 0.3, y, z + Math.sin(a) * r * 0.3);
      m.scale.setScalar(0.001);
      scene.add(m);
      bits.push({ m, t: 0, life: 0.45 + Math.random() * 0.25, v: new THREE.Vector3(Math.cos(a) * r * 2.2, 1.2 + Math.random() * 1.6, Math.sin(a) * r * 2.2), size: 0.12 + Math.random() * 0.14 * r });
    }
  }
  function update(dt) {
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i];
      d.t += dt;
      const k = Math.min(1, d.t / 0.24);
      const up = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.18;
      const s = Math.max(0.001, 1 - k * k);
      d.g.scale.set(d.s0.x * s * (1 + up), d.s0.y * s * (1 + up * 1.6), d.s0.z * s * (1 + up));
      d.g.position.y = d.y0 + up;
      if (k >= 1) {
        d.g.parent?.remove(d.g);
        d.g.traverse((o) => o.geometry?.dispose());
        dying.splice(i, 1);
      }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) { scene.remove(b.m); bits.splice(i, 1); continue; }
      b.m.position.addScaledVector(b.v, dt);
      b.v.multiplyScalar(Math.exp(-dt * 4));
      b.v.y -= dt * 2;
      b.m.scale.setScalar(b.size * Math.sin(Math.min(1, k * 1.3) * Math.PI) + 0.001);
    }
  }
  return { piece, puff, update };
}
