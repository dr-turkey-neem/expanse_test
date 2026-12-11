// How the Felt Market's special pieces look (src/build/catalog.js, tab 'market'). Same rules as
// draw.js: each builder takes a piece and returns a group in the piece's own space. These have a
// little life: a part marked `userData.dynamic` stays out of the static merge, and its
// `userData.anim(t, dt, root)` runs every frame from view.js (root is the placed piece's group).
import * as THREE from 'three';
import { add, box, cyl, ball } from '../world/props.js';
import { craft, glowing } from '../world/craft.js';
import { sound } from '../audio/index.js';

const felt = (c, o) => craft('felt', c, o);
const clay = (c) => craft('clay', c);
const wood = (c = '#8a6446') => craft('wood', c);
// lit things: pale by day, glowing at dusk (craft.js lightGlows). Cached: one material per color.
const glows = new Map();
const glow = (color, day = '#f3ead6') => glows.get(color + day) || glows.set(color + day, glowing(color, day)).get(color + day);
const live = (o, anim) => { o.userData.dynamic = true; o.userData.anim = anim; return o; };
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const seed = (p) => { let h = 7; for (const ch of String(p.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

/** A thin cord from a to b (Vector3s). */
function cord(parent, a, b, m, r = 0.012) {
  const d = new THREE.Vector3().subVectors(b, a);
  const c = add(parent, new THREE.CylinderGeometry(r, r, d.length(), 5), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { cast: false });
  c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return c;
}

export const MARKET_DRAW = {
  fairyLights(p) {
    const g = new THREE.Group();
    const post = wood(p.color), cordM = craft('knit', '#4b3b30', { tile: 0.2 });
    for (const x of [-1.15, 1.15]) {
      box(g, 0.2, 0.08, 0.2, post, x, 0.04, 0);
      cyl(g, 0.045, 0.055, 1.85, post, x, 0.95, 0, 8);
      ball(g, 0.07, felt('#e0a43c'), x, 1.9, 0, 1);
    }
    // two sagging strands of round felt bulbs, swaying a touch
    const BULBS = ['#ffd27a', '#ff9fb2', '#9ee6c9', '#a9c8ff', '#ffe9a8'];
    const sway = live(group(g, 0, 1.82, 0), (t) => { sway.rotation.x = Math.sin(t * 1.3 + seed(p) * 6) * 0.05; });
    for (const [sag, top, n] of [[0.42, 0, 9], [0.26, -0.28, 7]]) {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16, x = -1.15 + u * 2.3; pts.push(new THREE.Vector3(x, top - sag * 4 * u * (1 - u), 0)); }
      for (let i = 0; i < 16; i++) cord(sway, pts[i], pts[i + 1], cordM);
      for (let i = 1; i <= n; i++) {
        const u = i / (n + 1), x = -1.15 + u * 2.3, y = top - sag * 4 * u * (1 - u);
        ball(sway, 0.065, glow(BULBS[(i + (top ? 2 : 0)) % BULBS.length]), x, y - 0.07, 0, 1, { cast: false });
      }
    }
    return g;
  },

  windChimes(p) {
    const g = new THREE.Group();
    const w = wood('#6e4b33'), c = clay(p.color), cordM = craft('knit', '#e9e1d0', { tile: 0.2 });
    box(g, 0.34, 0.08, 0.34, clay('#b5ae9f'), 0, 0.04, 0);
    cyl(g, 0.04, 0.05, 2.2, w, 0, 1.1, 0, 8);
    box(g, 0.75, 0.05, 0.06, w, 0.3, 2.15, 0); // the arm
    ball(g, 0.06, felt('#e0a43c'), 0, 2.24, 0, 1);
    const hang = live(group(g, 0.5, 2.12, 0), (t, dt, root) => {
      hang.rotation.z = Math.sin(t * 0.9 + s) * 0.06;
      for (let i = 0; i < tubes.length; i++) { tubes[i].rotation.x = Math.sin(t * (1.6 + i * 0.23) + i) * 0.16; tubes[i].rotation.z = Math.cos(t * (1.3 + i * 0.17) + i * 2) * 0.12; }
      // now and then a soft ring, if you're near
      next -= dt;
      if (next < 0) { next = 6 + Math.random() * 8; const at = root.getWorldPosition(new THREE.Vector3()); const v = sound.near?.(at) ?? 0; if (v > 0.04) sound.play('chime', v); }
    });
    const s = seed(p) * 6;
    let next = 2 + seed(p) * 6;
    cyl(hang, 0.16, 0.16, 0.04, w, 0, -0.06, 0, 14);
    const tubes = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, len = 0.38 + i * 0.07;
      const tg = group(hang, Math.cos(a) * 0.12, -0.08, Math.sin(a) * 0.12);
      cord(tg, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.1, 0), cordM, 0.006);
      cyl(tg, 0.022, 0.022, len, c, 0, -0.1 - len / 2, 0, 8);
      tubes.push(tg);
    }
    const clapper = group(hang, 0, -0.3, 0);
    cord(clapper, new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, -0.25, 0), cordM, 0.006);
    box(clapper, 0.14, 0.18, 0.01, felt('#b8577a'), 0, -0.36, 0); // the felt sail that catches the wind
    tubes.push(clapper);
    return g;
  },

  wispStatue(p) {
    const g = new THREE.Group();
    const stone = clay('#d9d2c4'), dark = clay('#b5ae9f');
    cyl(g, 0.55, 0.6, 0.2, dark, 0, 0.1, 0, 20);
    cyl(g, 0.38, 0.45, 0.7, stone, 0, 0.55, 0, 16);
    cyl(g, 0.48, 0.42, 0.12, dark, 0, 0.96, 0, 20);
    // the wisp: a clay teardrop with a heart in your glow color, floating a little
    const wisp = live(group(g, 0, 1.55, 0), (t) => { wisp.position.y = 1.55 + Math.sin(t * 1.4 + s) * 0.06; heart.scale.setScalar(1 + Math.sin(t * 2.2 + s) * 0.08); });
    const s = seed(p) * 6;
    const body = ball(wisp, 0.34, stone, 0, 0, 0, 3);
    body.scale.set(1, 1.05, 1);
    const tip = add(wisp, new THREE.ConeGeometry(0.24, 0.55, 16), stone, 0, 0.42, -0.06);
    tip.rotation.x = -0.35;
    for (const x of [-0.11, 0.11]) ball(wisp, 0.045, clay('#3a3330'), x, 0.06, 0.3, 1);
    const heart = ball(wisp, 0.15, glow(p.color || '#9ad9ff', ''), 0, -0.05, 0.22, 2, { cast: false });
    // three little clay sparks round its feet
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; ball(g, 0.05, glow(p.color || '#9ad9ff', '#e9e3d6'), Math.cos(a) * 0.42, 1.06, Math.sin(a) * 0.42, 1, { cast: false }); }
    return g;
  },

  windmill(p) {
    const g = new THREE.Group();
    const body = craft('painted', p.color), roof = craft('painted', '#b8577a'), w = wood('#6e4b33');
    cyl(g, 0.7, 0.95, 3.2, body, 0, 1.6, 0, 8);
    const cap = add(g, new THREE.ConeGeometry(0.9, 1.1, 8), roof, 0, 3.75, 0);
    cap.rotation.y = Math.PI / 8;
    box(g, 0.5, 0.95, 0.06, w, 0, 0.48, 0.9); // door
    for (const y of [1.7, 2.6]) add(g, new THREE.CircleGeometry(0.16, 14), glow('#ffc878'), 0, y, 0.82 - (y - 1.7) * 0.08, { cast: false });
    cyl(g, 0.08, 0.08, 0.5, w, 0, 3.4, 0.75, 8).rotation.x = Math.PI / 2;
    const sails = live(group(g, 0, 3.4, 1.02), (t, dt) => { sails.rotation.z -= dt * 0.9; });
    sails.rotation.z = seed(p) * 6;
    ball(sails, 0.12, felt('#e0a43c'), 0, 0, 0.02, 1);
    for (let i = 0; i < 4; i++) {
      const arm = group(sails);
      arm.rotation.z = (i * Math.PI) / 2;
      box(arm, 0.07, 1.6, 0.05, w, 0, 0.85, 0);
      box(arm, 0.42, 1.25, 0.02, felt(i % 2 ? '#f4f0e6' : '#e86f6f'), 0.24, 1.0, 0.03);
    }
    return g;
  },

  blossomTree(p) {
    const g = new THREE.Group();
    const bark = wood('#6b4a3a'), pink = felt(p.color, { respond: 0.5, stir: 0.1 }), pale = felt('#f8cfdc', { respond: 0.5, stir: 0.1 });
    cyl(g, 0.16, 0.26, 2.2, bark, 0, 1.1, 0, 10);
    const b1 = cyl(g, 0.08, 0.12, 1.2, bark, 0.35, 2.4, 0, 8); b1.rotation.z = -0.6;
    const b2 = cyl(g, 0.08, 0.12, 1.1, bark, -0.3, 2.45, 0.1, 8); b2.rotation.z = 0.55;
    for (const [x, y, z, r, m] of [[0, 3.4, 0, 1.05, pink], [0.85, 3.0, 0.2, 0.75, pale], [-0.8, 3.05, -0.1, 0.75, pink], [0.2, 3.0, -0.75, 0.7, pale], [-0.2, 2.95, 0.75, 0.7, pink], [0.1, 4.0, 0.1, 0.6, pale]]) ball(g, r, m, x, y, z, 2);
    // petals drifting down and starting over, each on its own path
    const petalM = felt('#f7b8cb');
    const petals = live(group(g), (t) => {
      for (const q of petals.children) {
        const d = q.userData, u = (t * d.speed + d.phase) % 1;
        q.position.set(d.x + Math.sin(t * 1.3 + d.phase * 9) * 0.3 * u, 3.0 - u * 2.95, d.z + Math.cos(t * 1.1 + d.phase * 7) * 0.3 * u);
        q.rotation.set(t * 2 + d.phase * 6, t * 1.5, t + d.phase);
        q.visible = u < 0.985;
      }
    });
    const geo = new THREE.CircleGeometry(0.06, 5);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = 0.4 + ((i * 37) % 10) / 10;
      const q = add(petals, geo, petalM, 0, 0, 0, { cast: false });
      q.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, speed: 0.07 + ((i * 13) % 7) * 0.012, phase: (i * 0.37 + seed(p)) % 1 };
    }
    return g;
  },

  koiPond(p) {
    const g = new THREE.Group();
    const rim = clay(p.color);
    // a clay ring of stones round glowing water
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const st = ball(g, 0.26 + ((i * 7) % 3) * 0.03, rim, Math.cos(a) * 1.3, 0.12, Math.sin(a) * 1.3, 1);
      st.scale.set(1.2, 0.55, 1);
    }
    cyl(g, 1.3, 1.3, 0.06, clay('#3f5f66'), 0, 0.04, 0, 28);
    const water = add(g, new THREE.CircleGeometry(1.22, 32), Object.assign(glowing('#5fd6c9', '#4f9fb0'), { transparent: true, opacity: 0.82 }), 0, 0.16, 0, { cast: false });
    water.rotation.x = -Math.PI / 2;
    // lily pads, and one felt flower
    for (const [x, z, r] of [[0.6, -0.4, 0.2], [-0.5, 0.55, 0.16], [0.2, 0.75, 0.13]]) {
      const pad = add(g, new THREE.CircleGeometry(r, 12, 0.3, Math.PI * 1.8), felt('#5f8a4a'), x, 0.18, z, { cast: false });
      pad.rotation.x = -Math.PI / 2;
    }
    ball(g, 0.07, felt('#f2a7bf'), 0.6, 0.22, -0.4, 1);
    // slow koi, round and round
    const koi = live(group(g, 0, 0.13, 0), (t) => {
      for (const f of koi.children) {
        const d = f.userData, a = t * d.speed + d.phase;
        f.position.set(Math.cos(a) * d.r, 0, Math.sin(a) * d.r);
        f.rotation.y = -a + (d.speed > 0 ? Math.PI : 0) + Math.sin(t * 4 + d.phase) * 0.15;
      }
    });
    const KOI = [['#f0803c', '#fff4e6'], ['#fff4e6', '#e2493c'], ['#e9b13c', '#fff4e6']];
    KOI.forEach(([a, b], i) => {
      const f = group(koi);
      const body = ball(f, 0.11, felt(a), 0, 0, 0, 2); body.scale.set(0.55, 0.4, 1.3);
      ball(f, 0.05, felt(b), 0, 0.03, 0.02, 1);
      const tail = add(f, new THREE.ConeGeometry(0.07, 0.14, 6), felt(b), 0, 0, -0.18); tail.rotation.x = -Math.PI / 2;
      f.userData = { r: 0.45 + i * 0.22, speed: (i % 2 ? -1 : 1) * (0.25 + i * 0.06), phase: i * 2.1 + seed(p) * 6 };
    });
    return g;
  },

  mushroomHouse(p) {
    const g = new THREE.Group();
    const stem = felt('#f2e8d5'), cap = felt(p.color), dot = felt('#fbf6ea'), door = craft('painted', '#5e7f6a');
    cyl(g, 1.0, 1.25, 2.3, stem, 0, 1.15, 0, 20);
    const top = add(g, new THREE.SphereGeometry(1.7, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, 2.15, 0);
    top.scale.set(1, 0.95, 1);
    cyl(g, 1.7, 1.55, 0.18, felt('#e9d9bd'), 0, 2.12, 0, 28); // the gills under the rim
    // white felt spots on the cap
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, el = 0.35 + ((i * 5) % 7) / 10;
      const v = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el) * 0.95, Math.sin(a) * Math.cos(el)).multiplyScalar(1.7);
      const sp = ball(g, 0.2, dot, v.x, 2.15 + v.y, v.z, 1);
      sp.lookAt(0, -2, 0); sp.scale.set(1, 1, 0.3);
    }
    // a round-topped door, a step, lit round windows, a little lantern
    box(g, 0.62, 0.9, 0.08, door, 0, 0.5, 1.19);
    const arch = cyl(g, 0.31, 0.31, 0.08, door, 0, 0.95, 1.19, 16); arch.rotation.x = Math.PI / 2;
    ball(g, 0.04, felt('#e0a43c'), 0.2, 0.55, 1.25, 1);
    box(g, 0.8, 0.08, 0.35, clay('#bdb3a2'), 0, 0.04, 1.35);
    for (const [a, y] of [[0.75, 1.5], [-0.75, 1.5], [2.4, 1.2]]) {
      const x = Math.sin(a) * 1.1, z = Math.cos(a) * 1.1;
      const win = add(g, new THREE.CircleGeometry(0.2, 16), glow('#ffc878'), x * 1.005, y, z * 1.005, { cast: false });
      win.lookAt(x * 3, y, z * 3);
      const ring = add(g, new THREE.TorusGeometry(0.21, 0.035, 6, 18), wood('#6e4b33'), x, y, z);
      ring.lookAt(x * 3, y, z * 3);
    }
    const lamp = live(group(g, 0.55, 1.35, 1.25), (t) => { lamp.rotation.z = Math.sin(t * 1.5) * 0.12; });
    cord(lamp, new THREE.Vector3(0, 0.15, 0), new THREE.Vector3(0, -0.05, 0), wood('#3a3330'), 0.008);
    ball(lamp, 0.08, glow('#ffd27a'), 0, -0.12, 0, 1, { cast: false });
    return g;
  },

  balloon(p) {
    const g = new THREE.Group();
    const ropeM = craft('knit', '#d8cbb0', { tile: 0.2 });
    // the peg and coil it's tied to
    cyl(g, 0.14, 0.18, 0.3, wood('#6e4b33'), 0, 0.15, 0, 8);
    const coil = add(g, new THREE.TorusGeometry(0.2, 0.04, 6, 16), ropeM, 0, 0.05, 0.25); coil.rotation.x = Math.PI / 2;
    const s = seed(p) * 6;
    const BASE = 4.3; // where the basket floats
    const tether = live(add(g, new THREE.CylinderGeometry(0.018, 0.018, 1, 5), ropeM, 0, 0, 0, { cast: false }), () => {
      tether.scale.y = Math.max(0.1, up.position.y - 0.25);
      tether.position.y = 0.3 + tether.scale.y / 2;
    });
    const up = live(group(g, 0, BASE, 0), (t) => {
      up.position.y = BASE + Math.sin(t * 0.7 + s) * 0.3;
      up.rotation.z = Math.sin(t * 0.5 + s) * 0.04;
      up.rotation.x = Math.cos(t * 0.45 + s) * 0.035;
      up.rotation.y += 0.0015;
    });
    // a wicker basket
    box(up, 0.7, 0.5, 0.7, craft('cork', '#b98a58'), 0, 0.25, 0);
    box(up, 0.78, 0.07, 0.78, wood('#6e4b33'), 0, 0.5, 0);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) cord(up, new THREE.Vector3(x, 0.5, z), new THREE.Vector3(x * 1.4, 1.35, z * 1.4), ropeM, 0.012);
    // the envelope: felt gores in two colors, a felt skirt narrowing to the basket
    const gores = 10;
    for (let i = 0; i < gores; i++) {
      const m = felt(i % 2 ? '#f4f0e6' : p.color);
      add(up, new THREE.SphereGeometry(1.25, 4, 16, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores), m, 0, 2.55, 0).scale.set(1, 1.15, 1);
    }
    add(up, new THREE.CylinderGeometry(1.08, 0.45, 0.85, gores, 1, true), felt(p.color, { side: THREE.DoubleSide }), 0, 1.55, 0);
    ball(up, 0.12, felt('#b8577a'), 0, 4.0, 0, 1);
    add(up, new THREE.TorusGeometry(1.15, 0.05, 6, 24), felt('#b8577a'), 0, 2.15, 0).rotation.x = Math.PI / 2;
    return g;
  },
};

