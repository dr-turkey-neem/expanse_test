// Found coins on the page: felt coins the block's server drops now and then (server/coin-drops.js). Each one
// falls in with a little bounce and a puff of sparkles, then spins and bobs, twinkling, until a wisp floats
// over it. The server says who got there first; the coin then hops to that wisp and pops, for everyone.
// At most three are out at once, so each coin is a few small meshes of its own and nothing is made per frame.
import * as THREE from 'three';
import { rng, canvas, fibers, sew, shade } from './felt.js';
import { sound } from '../audio/index.js';
import '../audio/finds.js'; // the coin and toy sounds

const FLOAT = 0.75; // how high a coin hovers
const SPARKS = 12;
const LOOKS = {
  plain: { color: '#efbd45', rim: '#c98f22', star: '#fff1b8', size: 1, glow: 0.12 },
  gold: { color: '#ffd24a', rim: '#e09a14', star: '#fffbe6', size: 1.45, glow: 0.55 },
};

function faceTexture(k) {
  const L = LOOKS[k], S = 256, c = canvas(S, S), ctx = c.getContext('2d'), r = rng(k === 'gold' ? 9 : 4);
  ctx.fillStyle = L.color;
  ctx.fillRect(0, 0, S, S);
  fibers(ctx, 0, 0, S, S, L.color, r, 1, 2);
  ctx.fillStyle = shade(L.color, -0.12);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
  ctx.fill();
  sew(ctx, (p) => p.arc(S / 2, S / 2, S * 0.42, 0, Math.PI * 2), L.star, 5, [12, 9]);
  ctx.fillStyle = L.star; // a little felt star in the middle
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? S * 0.11 : S * 0.24;
    ctx.lineTo(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr);
  }
  ctx.fill();
  sew(ctx, (p) => p.arc(S / 2, S / 2, S * 0.3, 0, Math.PI * 2), shade(L.color, -0.35), 3, [6, 6]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sparkTexture() {
  const S = 64, c = canvas(S, S), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.25, 'rgba(255,236,160,0.9)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(255,255,245,0.95)'; // a four-point twinkle
  ctx.fillRect(S / 2 - 1.5, 4, 3, S - 8);
  ctx.fillRect(4, S / 2 - 1.5, S - 8, 3);
  return new THREE.CanvasTexture(c);
}

/** Bounces in from above: 0 → 1, like a ball dropped on felt. */
function bounceOut(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}

export function createCoins({ scene, net, you, others, bubbles }) {
  const geo = new THREE.CylinderGeometry(0.36, 0.36, 0.1, 28);
  geo.rotateX(Math.PI / 2); // stands up, face toward z
  const shadowGeo = new THREE.CircleGeometry(0.42, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#2a2418', transparent: true, opacity: 0.22, depthWrite: false });
  const spark = sparkTexture();
  const mats = {};
  for (const k of Object.keys(LOOKS)) {
    const L = LOOKS[k], face = faceTexture(k);
    const side = new THREE.MeshStandardMaterial({ color: L.rim, roughness: 0.85, emissive: L.rim, emissiveIntensity: L.glow * 0.6 });
    const front = new THREE.MeshStandardMaterial({ map: face, roughness: 0.9, emissive: '#ffcf5a', emissiveIntensity: L.glow, emissiveMap: face });
    mats[k] = [side, front, front];
  }

  const coins = new Map(); // id → coin
  const person = (id) => (id === net.id ? you : others.get(id));

  function make(c, fresh) {
    if (coins.has(c.id)) return;
    const k = c.gold ? 'gold' : 'plain', L = LOOKS[k];
    const root = new THREE.Group();
    root.position.set(c.x, 0, c.z);
    const disc = new THREE.Mesh(geo, mats[k].map((m) => m.clone())); // its own materials, so it can fade alone
    disc.scale.setScalar(L.size);
    disc.castShadow = true;
    root.add(disc);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat.clone());
    shadow.position.y = 0.04;
    shadow.scale.setScalar(L.size);
    root.add(shadow);
    const pos = new Float32Array(SPARKS * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ map: spark, size: c.gold ? 0.42 : 0.3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: c.gold ? '#ffe9a0' : '#fff4c8' });
    const pts = new THREE.Points(pg, pm);
    pts.frustumCulled = false;
    root.add(pts);
    scene.add(root);
    const seeds = Array.from({ length: SPARKS }, (_, i) => ({ a: (i / SPARKS) * Math.PI * 2, r: 0.45 + Math.random() * 0.4, y: Math.random(), s: 0.6 + Math.random() * 1.2 }));
    const coin = { ...c, root, disc, shadow, pts, pos, seeds, t: fresh ? 0 : 5, left: c.left / 1000, size: L.size, burst: fresh ? 1 : 0, taken: null, phase: Math.random() * 6 };
    coins.set(c.id, coin);
    if (fresh) setTimeout(() => sound.play('coinDrop', sound.near(root.position, 6, 40), c.gold), 380); // as it lands
  }

  function remove(coin) {
    coin.root.removeFromParent();
    coin.pts.geometry.dispose();
    coin.pts.material.dispose();
    for (const m of new Set(coin.disc.material)) m.dispose();
    coin.shadow.material.dispose();
    coins.delete(coin.id);
  }

  function take(m) {
    const coin = coins.get(m.id);
    if (!coin) return;
    const who = person(m.by);
    coin.taken = { who, t: 0, from: coin.root.position.clone().setY(coin.disc.position.y) };
    coin.burst = 1;
    const mine = m.by === net.id;
    sound.play('found', mine ? 1 : sound.near(coin.root.position, 6, 30), m.gold);
    if (who && bubbles) {
      if (m.gold) bubbles.say(who, mine ? 'A golden coin!' : `${m.name} found a golden coin!`, { cls: 'cheer', ms: 3200 });
      else if (!mine && who !== you) bubbles.say(who, `+${m.n}`, { ms: 1400 });
    }
  }

  return {
    get count() { return coins.size; },
    /** Where each coin is: [{ id, x, z, gold }] (for checking by hand). */
    list: () => [...coins.values()].map((c) => ({ id: c.id, x: c.x, z: c.z, gold: c.gold })),

    onMessage(m) {
      if (m.t !== 'coin') return;
      if (m.a === 'all') {
        for (const c of [...coins.values()]) if (!m.coins.some((x) => x.id === c.id)) remove(c);
        for (const c of m.coins) make(c, false);
      } else if (m.a === 'drop') make(m.c, true);
      else if (m.a === 'take') take(m);
      else if (m.a === 'gone') { const c = coins.get(m.id); if (c) c.left = Math.min(c.left, 0.6); }
    },

    update(dt, t) {
      for (const c of coins.values()) {
        c.t += dt;
        c.left -= dt;
        const d = c.disc, base = FLOAT + 0.12 * Math.sin(t * 2.1 + c.phase);
        if (c.taken) {
          // hops to whoever got it, shrinking, then pops
          const q = Math.min(1, (c.taken.t += dt) / 0.42), w = c.taken.who;
          const to = w ? w.root.position : c.taken.from;
          const ty = w ? (w.root.position.y || 0) + (w.height || 1.2) * 0.8 : c.taken.from.y + 1;
          const e = q * q * (3 - 2 * q);
          c.root.position.x = c.taken.from.x + (to.x - c.taken.from.x) * e;
          c.root.position.z = c.taken.from.z + (to.z - c.taken.from.z) * e;
          d.position.y = c.taken.from.y + (ty - c.taken.from.y) * e + Math.sin(q * Math.PI) * 1.1;
          d.rotation.y += dt * 22;
          d.scale.setScalar(c.size * (q < 0.75 ? 1 + q * 0.5 : (1 - q) * 5.5));
          c.shadow.material.opacity = 0.22 * (1 - q);
          if (q >= 1) { remove(c); continue; }
        } else {
          if (c.t < 0.95) d.position.y = base + 6 * (1 - bounceOut(c.t / 0.95)); // falls in, bouncing
          else d.position.y = base;
          d.rotation.y += dt * (c.gold ? 2.8 : 2.2);
          d.scale.setScalar(c.size);
          const fade = Math.max(0, Math.min(1, c.left / 6)); // the last few seconds: it fades
          const blink = c.left < 6 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 7)) : 1;
          for (const m of d.material) { m.transparent = fade < 1; m.opacity = fade * blink; }
          c.shadow.material.opacity = 0.22 * fade * Math.min(1, c.t);
          if (c.left <= 0) { remove(c); continue; }
        }
        // sparkles: a slow twinkling ring, and a burst when it lands or is taken
        c.burst = Math.max(0, c.burst - dt * 1.6);
        const out = 1 + (1 - c.burst) * (c.burst > 0 ? 1.6 : 0);
        for (let i = 0; i < SPARKS; i++) {
          const s = c.seeds[i], a = s.a + t * 0.9 * s.s;
          const rr = s.r * (c.burst > 0 ? out : 1) * c.size;
          c.pos[i * 3] = Math.cos(a) * rr;
          c.pos[i * 3 + 1] = d.position.y - 0.4 + ((s.y + t * 0.25 * s.s) % 1) * 0.9 * c.size;
          c.pos[i * 3 + 2] = Math.sin(a) * rr;
        }
        c.pts.geometry.attributes.position.needsUpdate = true;
        c.pts.material.opacity = (c.taken ? 1 - c.taken.t / 0.42 : 0.55 + 0.45 * Math.sin(t * 3 + c.phase)) * Math.min(1, c.left / 6 + (c.taken ? 1 : 0));
      }
    },
  };
}
