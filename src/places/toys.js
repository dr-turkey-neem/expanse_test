// Toys on the shared edges and the paths: things you bump with your wisp, no buttons.
//   · Bouncy mushrooms (in the grass of the east and west edges): float onto one and you spring up, boing.
//   · Musical stepping stones (on the paths in from the north and south edges): each plays a note of a
//     pentatonic row as a wisp floats over it; walk the row and it's a little tune.
//   · Pinwheels (along the north and south edges' paths): they spin up as wisps pass, then wind down.
// Shared without the server: every page sees every wisp move (the same poses), and each toy reacts to any
// wisp by the same simple rule, so everyone sees the same mushroom boing under the same wisp. The toys are
// instanced meshes (a draw call or two each), and nothing is made per frame.
import * as THREE from 'three';
import { CELL } from '../world/layout.js';
import { rng, canvas, fibers, shade } from './felt.js';
import { sound } from '../audio/index.js';
import '../audio/finds.js';

const E = CELL; // the shared edges' middles: north (0,-E), east (E,0), south (0,E), west (-E,0)
// [x, z, size]: two little clusters of three, in the edges' grass short of the flowers and trees
const MUSHROOMS = [[27, -7.3, 1], [29.7, -6.3, 0.8], [28.3, -9.5, 1.15], [-27, 7.3, 1], [-29.7, 6.3, 0.8], [-28.3, 9.5, 1.15]];
const HOP = { h: 2.1, dur: 0.95, r: 0.95 };
// stones: a row on each path in to the plaza (north and south), from the plaza outward, low note to high
const STONE_ROW = [21, 22.5, 24, 25.5, 27, 28.5, 30];
const STONES = [];
for (const s of [-1, 1]) STONE_ROW.forEach((d, i) => STONES.push({ x: (i % 2 ? 0.32 : -0.32) * s, z: s * d, i }));
const STONE = { r: 0.55, reach: 0.78 };
const STONE_COLORS = ['#e8604c', '#f2b84b', '#6cae5a', '#4fa3a5', '#3b6aa8', '#8e6cc9', '#e98fb0'];
// pinwheels: a few on each side of the north and south edges' long paths
const PINWHEELS = [];
for (const s of [-1, 1]) for (const [x, side] of [[-11, 1], [-6.5, -1], [6.5, 1], [11, -1]]) PINWHEELS.push({ x, z: s * E + side * 2.2 * s });
const WIND = { base: 0.7, near: 3, kick: 16, max: 26, ease: 0.7 };

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function capTexture() {
  const S = 256, c = canvas(S, S), ctx = c.getContext('2d'), r = rng(31);
  ctx.fillStyle = '#d94a3a';
  ctx.fillRect(0, 0, S, S);
  fibers(ctx, 0, 0, S, S, '#d94a3a', r, 1, 2);
  for (let i = 0; i < 14; i++) { // cream felt spots
    const x = r() * S, y = r() * S * 0.7, rr = 9 + r() * 12;
    ctx.fillStyle = '#fbf1dc';
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade('#fbf1dc', -0.2);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, rr * 0.78, 0, Math.PI * 2);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Four felt blades, each its own color, around the middle (in the xy plane, facing +z). */
function bladesGeometry() {
  const cols = ['#e8604c', '#f2b84b', '#4fa3a5', '#8e6cc9'];
  const pos = [], col = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, c = new THREE.Color(cols[i]);
    const p = (r, b) => [Math.cos(a + b) * r, Math.sin(a + b) * r];
    const tri = [[0, 0], p(0.48, 0), p(0.36, 0.62)];
    for (const [x, y] of tri) { pos.push(x, y, x === 0 && y === 0 ? 0 : 0.04); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createToys({ scene, net, you, others }) {
  const root = new THREE.Group();
  scene.add(root);

  // ---------- mushrooms ----------
  const capGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  capGeo.scale(0.85, 0.55, 0.85);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ map: capTexture(), roughness: 0.95 }), MUSHROOMS.length);
  const stemGeo = new THREE.CylinderGeometry(0.26, 0.34, 0.7, 14);
  stemGeo.translate(0, 0.35, 0);
  const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: '#f3e7cf', roughness: 1 }), MUSHROOMS.length);
  caps.castShadow = stems.castShadow = true;
  const mush = MUSHROOMS.map(([x, z, s], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    return { x, z, s, sq: 0, v: 0 }; // sq: how squashed (springs back)
  });
  root.add(caps, stems);

  // ---------- stepping stones ----------
  const stoneGeo = new THREE.CylinderGeometry(STONE.r, STONE.r * 1.08, 0.12, 20);
  const stones = new THREE.InstancedMesh(stoneGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), STONES.length);
  stones.receiveShadow = true;
  const stoneState = STONES.map((s, i) => { stones.setColorAt(i, tmpColor.set(STONE_COLORS[s.i])); return { ...s, lit: 0 }; });
  root.add(stones);

  // ---------- pinwheels ----------
  const stickGeo = new THREE.CylinderGeometry(0.045, 0.06, 1.9, 6);
  stickGeo.translate(0, 0.95, 0);
  const sticks = new THREE.InstancedMesh(stickGeo, new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 1 }), PINWHEELS.length);
  const blades = new THREE.InstancedMesh(bladesGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), PINWHEELS.length);
  blades.castShadow = true;
  const wheels = PINWHEELS.map((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sticks.setMatrixAt(i, dummy.matrix);
    return { ...p, a: i, w: WIND.base, face: Math.sign(p.z) * (i % 2 ? 0.5 : -0.5) }; // face: turned a little toward the path
  });
  root.add(sticks, blades);

  const everyone = []; // reused every frame

  /** A wisp's own toy state lives on it (a.toy): which toy it's over, and its hop. */
  function hop(a, g) {
    a.toy ||= { on: null, hop: -1 };
    if (a.toy.hop >= 0) return;
    a.toy.hop = 0;
    sound.play('boing', g);
  }

  return {
    update(dt, t) {
      everyone.length = 0;
      everyone.push(you);
      for (const a of others.values()) everyone.push(a);

      // ---- who is over what: a toy reacts as a wisp arrives on it ----
      for (const a of everyone) {
        const p = a.root.position;
        const st = (a.toy ||= { on: null, hop: -1 });
        let on = null;
        for (let i = 0; i < mush.length && !on; i++) {
          const m = mush[i];
          if (Math.hypot(p.x - m.x, p.z - m.z) < HOP.r * m.s) on = `m${i}`;
        }
        for (let i = 0; i < stoneState.length && !on; i++) {
          const s = stoneState[i];
          if (Math.abs(p.z - s.z) < 2 && Math.hypot(p.x - s.x, p.z - s.z) < STONE.reach) on = `s${i}`;
        }
        if (on !== st.on) {
          st.on = on;
          if (on) {
            const g = a === you ? 1 : sound.near(p, 5, 28);
            const i = +on.slice(1);
            if (on[0] === 'm') { const m = mush[i]; m.v -= 5.5; hop(a, g); }
            else { stoneState[i].lit = 1; sound.play('stone', stoneState[i].i, g * 0.9); }
          }
        }
        // the hop: up and back down softly
        if (st.hop >= 0) {
          st.hop += dt / HOP.dur;
          const q = Math.min(1, st.hop);
          p.y = HOP.h * 4 * q * (1 - q) * (q < 0.5 ? 1 : 0.92 + 0.08 * (1 - q));
          if (q >= 1) { p.y = 0; st.hop = -1; sound.play('plopSoft', a === you ? 0.8 : sound.near(p, 5, 28) * 0.8); }
        }
        // pinwheels: a wisp passing close gives them a push, more the faster it goes
        for (const w of wheels) {
          const d = Math.hypot(p.x - w.x, p.z - w.z);
          if (d < WIND.near) {
            const push = (a.speed || 0) * (1 - d / WIND.near) * WIND.kick * dt * 3;
            if (push > 0.01) {
              if (w.w < 4 && push > 0.2) sound.play('whirr', a === you ? 0.8 : sound.near(p, 4, 22) * 0.8);
              w.w = Math.min(WIND.max, w.w + push);
            }
          }
        }
      }

      // ---- mushrooms: the cap squashes and springs back ----
      for (let i = 0; i < mush.length; i++) {
        const m = mush[i];
        m.v += (-m.sq * 90 - m.v * 9) * dt;
        m.sq += m.v * dt;
        const k = Math.max(-0.45, Math.min(0.35, m.sq));
        dummy.position.set(m.x, 0.66 * m.s * (1 + k * 0.6), m.z);
        dummy.rotation.set(0, i, 0);
        dummy.scale.set(m.s * (1 - k * 0.5), m.s * (1 + k), m.s * (1 - k * 0.5));
        dummy.updateMatrix();
        caps.setMatrixAt(i, dummy.matrix);
      }
      caps.instanceMatrix.needsUpdate = true;

      // ---- stones: dip and glow, then settle ----
      for (let i = 0; i < stoneState.length; i++) {
        const s = stoneState[i];
        s.lit = Math.max(0, s.lit - dt * 1.4);
        const e = s.lit * s.lit;
        dummy.position.set(s.x, 0.07 - e * 0.05, s.z);
        dummy.rotation.set(0, s.i * 0.7, 0);
        dummy.scale.set(1 + e * 0.12, 1, 1 + e * 0.12);
        dummy.updateMatrix();
        stones.setMatrixAt(i, dummy.matrix);
        stones.setColorAt(i, lift(STONE_COLORS[s.i], e, tmpColor));
      }
      stones.instanceMatrix.needsUpdate = true;
      stones.instanceColor.needsUpdate = true;

      // ---- pinwheels: spin, winding down to a lazy turn in the breeze ----
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i];
        w.w += (WIND.base - w.w) * (1 - Math.exp(-dt * WIND.ease));
        w.a += w.w * dt;
        dummy.position.set(w.x, 1.9, w.z);
        dummy.rotation.set(0, w.face, w.a);
        dummy.scale.setScalar(1.8);
        dummy.updateMatrix();
        blades.setMatrixAt(i, dummy.matrix);
      }
      blades.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A stone's color, lifted toward a bright warm white as it glows (e: 0–1), into `out`. */
const white = new THREE.Color('#fff6d8');
function lift(hex, e, out) {
  out.set(hex).lerp(white, e * 0.75);
  return out.setRGB(out.r + e * 0.8, out.g + e * 0.8, out.b + e * 0.5);
}
