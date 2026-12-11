// The block's felt folk who aren't neighbors (server/npcs.js runs them): Mabel the shopkeeper, Biscuit
// the cat, Odo the street musician and Posy the mail carrier. Here: their stitched felt bodies (not
// wisps), their name-tag badge, the cat's purr and the musician's tune when you're near, his bow, and
// the letter Posy brings you.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EXTRA_FORMS } from './kinds.js';
import { craft } from '../world/craft.js';
import { tone, puff } from '../audio/core.js';
import { sound } from '../audio/index.js';

// ---------- bodies ----------

const felt = (c) => { const m = craft('felt', c); m.userData.shared = true; return m; };
const bead = Object.assign(new THREE.MeshStandardMaterial({ color: '#1d1820', roughness: 0.18, metalness: 0.1 }), { userData: { shared: true } });
const geo = new Map();
const G = (k, make) => (geo.has(k) ? geo.get(k) : (geo.set(k, make()), geo.get(k)));
function add(parent, g, m, x, y, z, s = null) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  if (s) mesh.scale.set(...s);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const sphere = (r) => G(`s${r}`, () => new THREE.SphereGeometry(r, 18, 14));

/** A stitched seam: a ring of little dashes round a body part, one mesh. */
function seam(parent, r, y, color = '#fff6e4', n = 14) {
  const g = G(`seam${r}|${n}`, () => mergeGeometries(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return new THREE.BoxGeometry(0.05, 0.014, 0.014).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * r, 0, Math.sin(a) * r);
  })));
  add(parent, g, felt(color), 0, y, 0).castShadow = false;
}

const FOLK = {
  npcKeeper: { skin: '#f0c8a8', hair: '#8a3b22', hat: null, extra: 'apron' },
  npcMusician: { skin: '#b97a52', hair: '#2b1d14', hat: 'beret', extra: 'fiddle' },
  npcMail: { skin: '#d9a07a', hair: '#d8b16a', hat: 'cap', extra: 'satchel' },
};

/** A felt person: a pear of a body with a stitched seam, a round head, bead eyes, little arms. */
function buildFolk(f, a) {
  const st = FOLK[f.kind];
  const root = new THREE.Group();
  f.body.add(root);
  const coat = felt(a.color);
  const body = add(root, sphere(0.34), coat, 0, 0.42, 0, [1, 1.25, 0.9]);
  seam(root, 0.335, 0.44);
  const head = new THREE.Group();
  head.position.y = 0.98;
  root.add(head);
  add(head, sphere(0.21), felt(st.skin), 0, 0, 0);
  add(head, sphere(0.215), felt(st.hair), 0, 0.06, -0.04, [1, 0.8, 0.95]); // hair, a felt cap of it
  for (const s of [-1, 1]) add(head, sphere(0.032), bead, s * 0.075, 0.01, 0.19);
  add(head, sphere(0.025), felt('#e8877a'), 0, -0.06, 0.2, [1.6, 0.7, 1]); // a stitched smile, roughly
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.3, 0.68, 0);
    root.add(arm);
    add(arm, G('arm', () => new THREE.CapsuleGeometry(0.065, 0.26, 4, 8)), coat, 0, -0.17, 0);
    add(arm, sphere(0.06), felt(st.skin), 0, -0.36, 0);
    arms.push(arm);
  }
  for (const s of [-1, 1]) add(root, sphere(0.09), felt('#4a3a30'), s * 0.13, 0.05, 0.04, [1, 0.6, 1.4]); // felt feet
  if (st.hat === 'beret') add(head, G('beret', () => new THREE.CylinderGeometry(0.2, 0.23, 0.07, 16)), felt('#d2493f'), 0.03, 0.18, -0.02).rotation.z = -0.2;
  if (st.hat === 'cap') {
    add(head, G('cap', () => new THREE.CylinderGeometry(0.2, 0.22, 0.12, 16)), felt('#3b5b92'), 0, 0.17, 0);
    add(head, G('brim', () => new THREE.BoxGeometry(0.2, 0.025, 0.14)), felt('#2b3a5a'), 0, 0.12, 0.2);
  }
  if (st.extra === 'apron') {
    add(root, G('apron', () => new THREE.BoxGeometry(0.4, 0.42, 0.04)), felt('#f7efdd'), 0, 0.42, 0.3).rotation.x = -0.12;
    add(head, sphere(0.1), felt(st.hair), 0, 0.12, -0.18); // a bun
  }
  let fiddle = null;
  if (st.extra === 'fiddle') {
    fiddle = new THREE.Group();
    fiddle.position.set(-0.16, 0.78, 0.22);
    fiddle.rotation.set(0.3, 0.5, 0.9);
    root.add(fiddle);
    add(fiddle, sphere(0.1), felt('#a7764c'), 0, 0, 0, [1, 1.5, 0.4]);
    add(fiddle, G('neck', () => new THREE.BoxGeometry(0.04, 0.26, 0.03)), felt('#5a3d2b'), 0, 0.24, 0);
    arms[0].rotation.set(-0.9, 0, -0.5); // holding it up
    arms[1].rotation.set(-1.1, 0, 0.6); // the bow arm
  }
  if (st.extra === 'satchel') {
    add(root, G('satchel', () => new THREE.BoxGeometry(0.26, 0.22, 0.12)), felt('#a7764c'), 0.3, 0.38, 0.05);
    add(root, G('env', () => new THREE.BoxGeometry(0.16, 0.1, 0.02)), felt('#fffaf0'), 0.3, 0.5, 0.08).rotation.z = 0.2;
    add(root, G('strap', () => new THREE.TorusGeometry(0.33, 0.02, 6, 24)), felt('#7a5236'), 0.03, 0.65, 0).rotation.set(0, Math.PI / 2, 0.75);
  }
  f.parts = { root, body, head, arms, fiddle };
  f.height = 1.25;
}

/** A felt cat: a long oval of a body, a round head with pointed ears, bead eyes, a curled tail. */
function buildCat(f, a) {
  const root = new THREE.Group();
  f.body.add(root);
  const fur = felt(a.color), belly = felt('#f7efdd');
  add(root, sphere(0.2), fur, 0, 0.24, 0, [1, 0.95, 1.7]);
  add(root, sphere(0.15), belly, 0, 0.19, 0.08, [1, 0.8, 1.4]);
  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.34);
  root.add(head);
  add(head, sphere(0.15), fur, 0, 0, 0, [1.1, 0.95, 1]);
  const ear = G('ear', () => new THREE.ConeGeometry(0.06, 0.11, 4));
  for (const s of [-1, 1]) add(head, ear, fur, s * 0.08, 0.13, -0.01).rotation.z = -s * 0.25;
  const eyes = [-1, 1].map((s) => add(head, sphere(0.024), bead, s * 0.055, 0.02, 0.135));
  add(head, sphere(0.02), felt('#e89ab4'), 0, -0.03, 0.15);
  const tail = new THREE.Group();
  tail.position.set(0, 0.3, -0.32);
  root.add(tail);
  const tg = G('tail', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.14, -0.1), new THREE.Vector3(0.04, 0.3, -0.08), new THREE.Vector3(0.1, 0.36, 0.02)]), 12, 0.035, 6));
  add(tail, tg, fur, 0, 0, 0);
  const legs = [];
  for (const [x, z] of [[-0.1, 0.18], [0.1, 0.18], [-0.1, -0.18], [0.1, -0.18]]) legs.push(add(root, G('paw', () => new THREE.CapsuleGeometry(0.045, 0.12, 4, 6)), fur, x, 0.08, z));
  seam(root, 0.2, 0.24, '#fff6e4', 12);
  f.parts = { root, head, eyes, tail, legs, nap: 0 };
  f.height = 0.7;
}

function animateFolk(f, a, t, dt) {
  const { root, head, arms, fiddle } = f.parts;
  const w = a.move;
  root.position.y = Math.abs(Math.sin(a.phase * 1.6)) * 0.07 * w; // a little bob as they walk
  root.rotation.z = Math.sin(a.phase * 1.6) * 0.07 * w;
  root.rotation.x = 0;
  if (!fiddle) for (const [i, arm] of arms.entries()) arm.rotation.x = Math.sin(a.phase * 1.6 + i * Math.PI) * 0.6 * w;
  else if (a.playing) { // sway with the tune, bow arm going
    root.rotation.z = Math.sin(t * 2.2) * 0.06;
    arms[1].rotation.z = 0.6 + Math.sin(t * 5) * 0.25;
    head.rotation.z = Math.sin(t * 2.2 + 0.6) * 0.12;
  }
  if (a.bowT !== undefined) { // a slow bow
    a.bowT += dt;
    const k = Math.min(1, a.bowT / 1.6);
    root.rotation.x = Math.sin(k * Math.PI) * 0.55;
    if (k >= 1) a.bowT = undefined;
  }
}

function animateCat(f, a, t, dt) {
  const p = f.parts, w = a.move;
  a.stillT = w > 0.3 ? 0 : (a.stillT || 0) + dt;
  const nap = a.stillT > 3 && !a.following; // curls up when it's been still a while
  p.nap += ((nap ? 1 : 0) - p.nap) * (1 - Math.exp(-dt * 2));
  p.root.position.y = Math.abs(Math.sin(a.phase * 2)) * 0.04 * w - p.nap * 0.06;
  p.root.scale.set(1 + p.nap * 0.1, 1 - p.nap * 0.2, 1 - p.nap * 0.15);
  p.head.position.y = 0.42 - p.nap * 0.14;
  p.head.rotation.y = p.nap * 0.5;
  for (const e of p.eyes) e.scale.y = 1 - p.nap * 0.85 * (Math.sin(t * 0.7) > -0.95 ? 1 : 0.3);
  p.tail.rotation.y = Math.sin(t * (nap ? 0.8 : 2.6)) * (nap ? 0.2 : 0.5);
  p.tail.rotation.x = p.nap * 0.9;
  for (const [i, l] of p.legs.entries()) l.rotation.x = Math.sin(a.phase * 2 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.7 * w;
}

for (const k of Object.keys(FOLK)) EXTRA_FORMS[k] = { build: buildFolk, animate: animateFolk };
EXTRA_FORMS.npcCat = { build: buildCat, animate: animateCat };

// ---------- name tag ----------

const css = document.createElement('style');
css.textContent = `
.label .npc-badge{font-size:9.5px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:#7a4a22;background:#f6e3c8;border-radius:7px;padding:1px 5px 0}
#npc-letter{position:fixed;left:50%;top:calc(max(12px,env(safe-area-inset-top)) + 58px);transform:translateX(-50%) translateY(-12px) scale(.9);opacity:0;z-index:8;width:min(320px,calc(100% - 32px));
  transition:opacity .3s,transform .4s cubic-bezier(.3,1.5,.5,1);pointer-events:none;font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#npc-letter.on{opacity:1;transform:translateX(-50%) translateY(0) scale(1);pointer-events:auto}
#npc-letter .env{position:relative;background:#f7efdd;border-radius:10px;padding:26px 16px 14px;box-shadow:0 8px 28px #0003;outline:1.5px dashed #c9a87a;outline-offset:-6px;cursor:pointer}
#npc-letter .flap{position:absolute;left:0;right:0;top:0;height:30px;background:#e8d6b6;clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:50% 0;transition:transform .5s .35s}
#npc-letter.on .flap{transform:rotateX(180deg)}
#npc-letter .seal{position:absolute;left:50%;top:18px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:#d2493f;transition:opacity .3s .35s}
#npc-letter.on .seal{opacity:0}
#npc-letter small{display:block;color:#7a6a58;font-weight:650;margin-bottom:4px}
#npc-letter p{margin:0;font:16px/1.35 Georgia,serif;opacity:0;transition:opacity .4s .7s}
#npc-letter.on p{opacity:1}
`;
document.head.append(css);

const ROLE = { keeper: 'Keeps the market hall', cat: 'The block’s cat', musician: 'Plays by the fountain', mail: 'Brings the post' };
/** A name tag with a small "npc" badge: run by the block, like a neighbor's, but not a plot holder. */
export function markNpc(a, p) {
  a.neighbor = true; // paced by the block, and not counted as a person here (src/main.js)
  a.npc = p.npc;
  a.label.classList.add('nb-tag');
  a.label.textContent = '';
  const name = document.createElement('span');
  name.textContent = p.name;
  const badge = document.createElement('span');
  badge.className = 'npc-badge';
  badge.textContent = 'npc';
  badge.title = `${ROLE[p.npc] || 'Part of the block'}: run by the block`;
  a.label.append(name, badge);
}

// ---------- what they do on this page ----------

let letterEl = null, letterTimer = 0;
function letter(m) {
  if (!letterEl) {
    letterEl = document.createElement('div');
    letterEl.id = 'npc-letter';
    letterEl.innerHTML = '<div class="env"><div class="flap"></div><div class="seal"></div><small></small><p></p></div>';
    letterEl.onclick = () => letterEl.classList.remove('on');
    document.body.append(letterEl);
  }
  letterEl.querySelector('small').textContent = `A letter from ${m.from || 'the post'} · from the Block Paper`;
  letterEl.querySelector('p').textContent = String(m.text || '').slice(0, 160);
  letterEl.classList.remove('on');
  void letterEl.offsetWidth;
  letterEl.classList.add('on');
  sound.play('pop');
  clearTimeout(letterTimer);
  letterTimer = setTimeout(() => letterEl.classList.remove('on'), 9000);
}

/** { t: 'npc' } messages: a bow, a letter. True if it was one. */
export function npcMessage(m, others) {
  if (m.t !== 'npc') return false;
  const a = others.get(m.id);
  if (m.do === 'bow' && a) a.bowT = 0;
  if (m.do === 'letter') letter(m);
  return true;
}

// the tune: a slow pentatonic wander, a note every beat, only for pages near Odo
const SCALE = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
const TUNE = [2, 4, 5, 4, 2, 1, 2, -1, 0, 2, 4, 2, 1, 0, 1, -1, 4, 5, 6, 5, 4, 2, 4, -1, 2, 1, 0, 1, 2, 0, 0, -1];
let beat = 0, nextBeat = 0, nextPurr = 0;

/** Once a frame from main.js: the purr and the music, by how close you are. */
export function stepNpcs(you, others, t) {
  for (const a of others.values()) {
    if (!a.npc) continue;
    const d = Math.hypot(a.root.position.x - you.root.position.x, a.root.position.z - you.root.position.z);
    if (a.npc === 'cat') {
      a.following = a.move > 0.3;
      if (d < 1.8 && t >= nextPurr) { // a tiny purr when you're close
        nextPurr = t + 1.1;
        const g = 0.05 * (1 - d / 1.8) + 0.01;
        for (let i = 0; i < 16; i++) puff({ f: 140, f2: 110, q: 0.8, filter: 'lowpass', a: 0.012, d: 0.035, g: g * (0.6 + 0.4 * Math.sin(i * 0.4)), t: i * 0.05 });
      }
    }
    if (a.npc === 'musician') {
      a.playing = d < 16;
      if (!a.playing || t < nextBeat) continue;
      nextBeat = t + 0.42;
      const n = TUNE[beat++ % TUNE.length];
      if (n < 0) continue;
      const g = 0.06 * sound.near(a.root.position, 3, 16);
      const pan = Math.max(-0.6, Math.min(0.6, (a.root.position.x - you.root.position.x) / 10));
      tone({ f: SCALE[n], type: 'triangle', a: 0.015, d: 0.55, g, pan });
      if (beat % 4 === 1) tone({ f: SCALE[n] / 2, type: 'sine', a: 0.03, d: 0.9, g: g * 0.6, pan });
    }
  }
}
