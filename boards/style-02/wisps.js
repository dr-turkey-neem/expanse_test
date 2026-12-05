// The wisps: day 1's shape and motion (src/people/kinds.js), drawn in each direction's language.
// They drift between a few spots each, and their light is fed to the small-lights loop.
import * as THREE from 'three';
import { tex, glowTex, rampTex } from './textures.js';
import { FX, TRAIL } from './lightfx.js';

const CAST = [
  { color: '#3fd0b0', spots: [[-27, -29.5], [-21.5, -24], [-29.5, -19.5], [-31.5, -25.5], [-24, -38], [-28, -41], [-22, -35]] },
  { color: '#ffa94a', spots: [[-33.5, -31], [-30, -28.5], [-37.5, -30.5], [-40, -34], [-31, -34], [-36, -27]] },
  { color: '#ff7fb2', spots: [[-8, -0.5], [-5, -6], [3.5, -5], [-6.5, 4.5], [-9.5, -6.5], [-3, -3.5]] },
  { color: '#a08cff', spots: [[-33.4, -28.6], [-24.4, -24.6], [-17.5, -17.6], [-9.6, -9.4], [-4, -8], [-21.5, -20.6]] },
];

const MOVE = { accel: 4, turn: 10 };

function coreMaterial(S, c, glow) {
  switch (S.wisp.core) {
    case 'felt':
      return new THREE.MeshStandardMaterial({ color: glow, emissive: c, emissiveIntensity: 1.15, roughness: 1, map: tex('felt', 2), bumpMap: tex('feltBump', 2), bumpScale: 2 });
    case 'toon':
      if (S.name === 'Gouache') return new THREE.MeshBasicMaterial({ color: glow, map: tex('brushDab', 1.5) });
      return new THREE.MeshToonMaterial({ color: glow, emissive: c, emissiveIntensity: 0.7, gradientMap: rampTex([0.6, 1]) });
    default:
      return new THREE.MeshBasicMaterial({ color: glow });
  }
}

function makeWisp(S, scene, spec, i, outlineMat) {
  const c = new THREE.Color(spec.color);
  const glow = c.clone().lerp(new THREE.Color('#ffffff'), 0.25);
  const root = new THREE.Group();
  const [x, z] = spec.spots[0];
  root.position.set(x, 0, z);
  scene.add(root);
  const float = new THREE.Group();
  float.position.y = 1.15;
  root.add(float);

  const add = (geo, m, px = 0, py = 0, pz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(px, py, pz);
    float.add(mesh);
    return mesh;
  };
  const core = add(new THREE.SphereGeometry(0.36, 28, 20), coreMaterial(S, c, glow));
  core.castShadow = true;
  if (S.wisp.outline && outlineMat) add(new THREE.SphereGeometry(0.36, 20, 14), outlineMat);
  const halo = S.wisp.halo === 'rings' ? null : add(new THREE.SphereGeometry(0.56, 24, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.22, depthWrite: false }));
  let tail;
  if (S.wisp.outline) {
    tail = add(new THREE.ConeGeometry(0.22, 0.8, 14), core.material, 0, -0.05, -0.48);
    if (outlineMat) {
      const tl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.8, 14), outlineMat);
      tail.add(tl);
    }
  } else {
    tail = add(new THREE.ConeGeometry(0.24, 0.9, 16), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: S.wisp.tail, depthWrite: false }), 0, -0.05, -0.5);
  }
  tail.rotation.x = -Math.PI / 2;
  const eyeMat = S.wisp.core === 'felt' ? new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.12 }) : new THREE.MeshBasicMaterial({ color: S.outline ? S.outline.color : '#1d1d1f' });
  for (const s of [-1, 1]) {
    const eye = add(new THREE.SphereGeometry(0.045, 10, 8), eyeMat, s * 0.12, 0.06, 0.33);
    eye.scale.y = 1.5;
  }
  if (S.wisp.outline) add(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), -0.15, 0.2, 0.26); // a drawn highlight
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fff8e0' });
  const sparks = [];
  for (let k = 0; k < S.wisp.sparks; k++) sparks.push(add(new THREE.SphereGeometry(S.name === 'Spirit garden' ? 0.03 : 0.035, 8, 6), sparkMat));
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(S.wisp.halo), color: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  aura.scale.setScalar(S.wisp.haloSize);
  float.add(aura);

  return {
    root, float, core, halo, tail, sparks, aura, color: c, spots: spec.spots,
    vel: new THREE.Vector3(), target: null, wait: 0.5 + i * 0.7, heading: 0, move: 0, speed: 0,
    seed: i * 2.3, maxSpeed: 1.3 + (i % 3) * 0.35, trail: [], trailT: 0,
  };
}

export function makeWisps(S, scene, outlineMat) {
  return CAST.map((spec, i) => makeWisp(S, scene, spec, i, outlineMat));
}

export function disposeWisps(list, scene) {
  for (const w of list) {
    scene.remove(w.root);
    w.root.traverse((o) => { o.geometry?.dispose(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
  }
}

/** Drift, lean, bob; then hand the light to the shader loop. `L` is the time's light, `mode` the wisps' light pick. */
export function stepWisps(list, dt, t, S, L, mode, firstLight) {
  const want = new THREE.Vector3();
  list.forEach((a, i) => {
    if (!a.target) {
      a.wait -= dt;
      if (a.wait <= 0) {
        const [x, z] = a.spots[Math.floor(Math.random() * a.spots.length)];
        a.target = new THREE.Vector3(x, 0, z);
        a.wait = 0.6 + Math.random() * 2.6;
      }
    }
    want.set(0, 0, 0);
    if (a.target) {
      want.subVectors(a.target, a.root.position).setY(0);
      const d = want.length();
      if (d < 0.08) a.target = null;
      else want.multiplyScalar(Math.min(a.maxSpeed, d * 2) / d);
    }
    a.vel.lerp(want, 1 - Math.exp(-dt * MOVE.accel));
    a.root.position.addScaledVector(a.vel, dt);
    a.speed = a.vel.length();
    if (a.speed > 0.05) {
      const h = Math.atan2(a.vel.x, a.vel.z);
      let dh = h - a.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      a.heading += dh * (1 - Math.exp(-dt * MOVE.turn));
      a.root.rotation.y = a.heading;
    }
    a.move += ((a.speed > 0.1 ? 1 : 0) - a.move) * (1 - Math.exp(-dt * 8));

    // day 1's motion
    a.float.position.y = 1.15 + Math.sin(t * 2.1 + a.seed) * 0.08;
    a.float.rotation.x = a.move * 0.35;
    a.tail.scale.set(1, 1 + a.speed * 0.25, 1);
    a.tail.position.z = -0.5 - a.speed * 0.08;
    if (a.halo) a.halo.scale.setScalar(1 + Math.sin(t * 3 + a.seed) * 0.06);
    const wide = S.name === 'Spirit garden' ? 0.75 : 0.55;
    a.sparks.forEach((s, k) => {
      const ang = t * (1.4 + k * 0.3) + k * 1.7 + a.seed;
      s.position.set(Math.cos(ang) * wide, Math.sin(ang * 1.3) * 0.25, Math.sin(ang) * wide);
    });
    const level = Math.min(1, L.wisp);
    const pulse = 1 + Math.sin(t * 3 + a.seed) * 0.06;
    a.aura.material.opacity = S.wisp.haloOpacity * (0.35 + 0.65 * level);
    a.aura.scale.setScalar(S.wisp.haloSize * pulse * (0.8 + 0.2 * level));

    // light on the world
    const strength = mode === 'glow' ? 0 : L.wisp * (S.name === 'Spirit garden' ? 1.25 : 1);
    const slot = firstLight + i;
    FX.uLightPos.value[slot].set(a.root.position.x, 1.2, a.root.position.z, S.name === 'Spirit garden' ? 7 : 5.5);
    FX.uLightCol.value[slot].copy(a.color).multiplyScalar(strength * 0.9);

    // a fading trail for "the world answers"
    a.trailT -= dt;
    if (a.trailT <= 0) {
      a.trailT = 0.5;
      a.trail.unshift({ x: a.root.position.x, z: a.root.position.z, age: 0 });
      a.trail.length = Math.min(a.trail.length, TRAIL / list.length);
    }
    for (const p of a.trail) p.age += dt;
    a.trail.forEach((p, k) => {
      const w = Math.max(0, 1 - p.age / 3.2);
      FX.uTrail.value[i * (TRAIL / list.length) + k].set(p.x, 0, p.z, w * (0.55 + 0.45 * level));
    });
  });
}
