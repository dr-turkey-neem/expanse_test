// The temple's moving parts on the page: the great bell (walk up, "Ring the bell": a deep soft bong and a
// ripple of light across the courtyard for everyone; two or more people within 3 s make a chord and the
// whole temple lights up), paper lanterns (5 coins: one rises with your name, drifts out over the block and
// fades after four minutes), and the cushions round the glowing bowl (sit, and the more who sit the brighter
// the bowl and the fuller the hum; sitting with someone pays a little "calm"). The server keeps it all
// (server/temple.js); where things are is in src/world/temple-plan.js; the still parts are src/world/temple.js.
import * as THREE from 'three';
import { TEMPLE, cushionAt, lanternAt, inHall, floorAt } from '../world/temple-plan.js';
import { hallParts } from '../world/temple.js';
import { createSpirit } from './spirit.js';
import { craft } from '../world/craft.js';
import { dotTexture } from '../people/wisp.js';
import { tone, puff, level, whenReady, bus } from '../audio/core.js';
import { wallet } from '../wallet.js';
import { MOVE } from '../config.js';

const WARM = '#ffc777';
const CSS = `
#tp [hidden]{display:none!important}
#tp{position:fixed;inset:0;pointer-events:none;z-index:5;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
.tp-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;
  background:#8e3a33;color:#ffefcf;border:0;border-radius:26px;padding:12px 26px;white-space:nowrap;font-weight:750;font-size:16px;letter-spacing:.01em;
  box-shadow:0 4px 16px #0003;outline:1.5px dashed #f2c452;outline-offset:-6px;animation:tp-in .35s cubic-bezier(.2,.9,.3,1.3)}
.tp-go:active{transform:translateX(-50%) scale(.96)}
.tp-go:disabled{opacity:.6}
.tp-go .coin{display:inline-block;width:.9em;height:.9em;border-radius:50%;background:#f2c452;vertical-align:-1px;margin:0 2px 0 6px;box-shadow:inset 0 -2px 0 #c9962c}
.tp-spirit{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 108px);pointer-events:auto;
  background:#fbf3e1;color:#8e3a33;border:0;border-radius:24px;padding:10px 22px;white-space:nowrap;font-weight:750;font-size:15px;box-shadow:0 0 0 3px #ffd27e88,0 4px 18px #ffb25c88;
  outline:1.5px dashed #d9a85c;outline-offset:-6px;animation:tp-in .35s cubic-bezier(.2,.9,.3,1.3)}
.tp-chip{position:absolute;left:50%;top:calc(max(12px,env(safe-area-inset-top)) + 46px);transform:translateX(-50%);background:#fffaf0f0;border-radius:18px;
  padding:6px 14px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 2px 10px #0002;outline:1.5px dashed #e3b86a;outline-offset:-5px}
.tp-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 108px);background:#fffaf0;border-radius:14px;
  padding:8px 14px;font-weight:650;font-size:14px;box-shadow:0 3px 12px #0003;max-width:calc(100% - 40px);text-align:center;transition:opacity .4s}
body:has(.ld-hint) .tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 130px)} /* above the "plot is free" card (src/build/land.js) */
@keyframes tp-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@media (max-width:640px){.tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)} body:has(.ld-hint) .tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 214px)} .tp-toast{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 152px)} .tp-spirit{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 152px)} .tp-chip{top:calc(max(12px,env(safe-area-inset-top)) + 92px);font-size:13px}}
`;

/** The bell's voice: a deep soft bong with a bell's overtones; `k` lifts the pitch (a chord's other notes). */
function bong(k = 1, g = 1) {
  const at = TEMPLE.bell;
  const v = level(at, 14, 220) * g;
  if (v < 0.01) return;
  const f = 98 * k;
  puff({ f: 420, f2: 160, filter: 'lowpass', q: 0.7, a: 0.004, d: 0.18, g: 0.18 * v });
  for (const [m, gg, d] of [[0.5, 0.07, 6], [1, 0.2, 5], [1.19, 0.06, 2.8], [1.5, 0.05, 2.4], [2, 0.08, 3.2], [2.98, 0.025, 1.4]]) {
    tone({ f: f * m, a: 0.006, d, g: gg * v, detune: (Math.random() - 0.5) * 6 });
  }
}
/** A shimmer over a chord: the temple lighting up. */
function shimmer() {
  const v = level(TEMPLE.bell, 14, 220);
  [523, 659, 784, 1047].forEach((f, i) => tone({ f, a: 0.4, d: 3.2, g: 0.025 * v, t: 0.15 + i * 0.12 }));
}
const CHORD = [1, 1.5, 1.25, 2, 1.875]; // root, fifth, third, octave, seventh: each new ringer in a chord adds the next

function nameTexture(name) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '700 30px system-ui,-apple-system,"Segoe UI",sans-serif';
  const w = Math.min(244, g.measureText(name).width + 34);
  g.fillStyle = 'rgba(255,248,232,0.92)';
  g.beginPath();
  g.roundRect((256 - w) / 2, 8, w, 48, 24);
  g.fill();
  g.fillStyle = '#5a2f2a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 128, 33, 220);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTemple({ scene, net, you, others, colliders, bubbles, look, blocked = () => false }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const ui = document.createElement('div');
  ui.id = 'tp';
  ui.innerHTML = `<button class="tp-spirit" hidden>Speak with the spirit</button><button class="tp-go" hidden></button><div class="tp-chip" hidden></div><div class="tp-toast" hidden></div>`;
  document.body.append(ui);
  const speakBtn = ui.querySelector('.tp-spirit');
  const go = ui.querySelector('.tp-go'), chip = ui.querySelector('.tp-chip'), toast = ui.querySelector('.tp-toast');
  let toastTimer;
  function say(text) {
    toast.textContent = text;
    toast.hidden = false;
    toast.style.opacity = 1;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.style.opacity = 0; setTimeout(() => (toast.hidden = true), 400); }, 3200);
  }

  // ---------- the great bell, hanging in its pavilion, and the log that strikes it ----------
  const B = TEMPLE.bell;
  const bell = new THREE.Group();
  bell.position.set(B.x, 3.95, B.z);
  const bronze = craft('clay', '#a77a3e');
  const prof = [[0.0, -1.5], [0.86, -1.62], [0.82, -1.55], [0.66, -1.1], [0.6, -0.5], [0.42, -0.08], [0.12, 0]].map(([a, b]) => new THREE.Vector2(a, b));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), bronze);
  body.material.side = THREE.DoubleSide;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.045, 6, 24), craft('felt', '#f2c452'));
  band.rotation.x = Math.PI / 2;
  band.position.y = -1.0;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), craft('felt', '#f2c452'));
  bell.add(body, band, knob);
  for (const m of [body, band]) m.castShadow = true;
  const log = new THREE.Group(); // the striker swings on two ropes
  log.position.set(B.x - 1.6, 3.9, B.z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 10), craft('wood', '#a06c44'));
  beam.rotation.z = Math.PI / 2;
  beam.position.set(0.2, -1.2, 0);
  const ropeM = craft('knit', '#d8c49a');
  for (const s of [-0.35, 0.35]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 4), ropeM);
    r.position.set(0.2 + s, -0.6, 0);
    log.add(r);
  }
  log.add(beam);
  scene.add(bell, log);
  let swing = 0, strike = 0;

  // ---------- light: ripples across the courtyard, the hall's glow, the bowl's glow ----------
  const rippleMat = () => new THREE.MeshBasicMaterial({ color: WARM, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const ripples = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), rippleMat());
    m.rotation.x = -Math.PI / 2;
    m.position.set(B.x, 0.08, B.z);
    m.visible = false;
    m.userData.t = 9;
    scene.add(m);
    return m;
  });
  let nextRipple = 0;
  function ripple(strong) {
    const m = ripples[nextRipple++ % ripples.length];
    m.userData.t = 0;
    m.userData.strong = strong;
    m.visible = true;
  }
  const glowSprite = (x, y, z, s, color = WARM) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.position.set(x, y, z);
    sp.scale.setScalar(s);
    sp.visible = false;
    scene.add(sp);
    return sp;
  };
  const H = TEMPLE.hall, W = TEMPLE.bowl;
  const hallGlow = glowSprite(H.x, 4.5, H.z + 6.5, 22);
  const roofGlow = glowSprite(H.x, 12, H.z + 2, 26, '#ffd9a0');
  const bowlGlow = glowSprite(W.x, 1.2, W.z, 3.5, '#ffb661');
  let flare = 0; // a chord lights the whole temple for a few seconds

  // ---------- cushions: a soft ring of light under each one that's taken ----------
  let seats = new Array(TEMPLE.seats).fill(null);
  const seatGlow = [];
  for (let i = 0; i < TEMPLE.seats; i++) {
    const c = cushionAt(i);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.9, 32), rippleMat());
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.x, floorAt(c.x, c.z) + 0.07, c.z);
    m.visible = false;
    scene.add(m);
    seatGlow.push(m);
  }
  let sitGoal = -1, sitT = 0, sitting = 0, sitLevel = 0;
  const mySeat = () => seats.indexOf(net.id);

  // ---------- the hum while people sit: a soft open chord that fills out with more sitters ----------
  const hum = { gains: [] };
  whenReady((c) => {
    for (const f of [130.8, 196, 261.6, 329.6]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 8;
      g.gain.value = 0;
      o.connect(g).connect(bus.amb);
      o.start();
      hum.gains.push(g);
    }
    hum.ctx = c;
  });
  let humT = 0;

  // ---------- lanterns ----------
  const lanterns = new Map(); // id → { g, body, glow, tag, at (performance.now at release), seed }
  const lanternGeo = new THREE.CylinderGeometry(0.42, 0.34, 0.85, 12);
  const capGeo = new THREE.CylinderGeometry(0.2, 0.44, 0.08, 12);
  const capMat = craft('clay', '#8e3a33');
  function addLantern(l) {
    if (lanterns.has(l.id)) return;
    const g = new THREE.Group();
    const col = new THREE.Color('#ffd28a').lerp(new THREE.Color(l.color || WARM), 0.25);
    const body = new THREE.Mesh(lanternGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true }));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.46;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffb35c', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(3.2);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture(l.name || 'Someone'), transparent: true, depthWrite: false }));
    tag.scale.set(2.4, 0.6, 1);
    tag.position.y = -0.95;
    g.add(body, cap, glow, tag);
    scene.add(g);
    const a = { g, body, glow, tag, at: performance.now() - (l.age || 0), seed: l.seed };
    lanterns.set(l.id, a);
    place(a, performance.now());
  }
  function dropLantern(id) {
    const a = lanterns.get(id);
    if (!a) return;
    a.g.removeFromParent();
    a.body.material.dispose();
    a.glow.material.dispose();
    a.tag.material.map.dispose();
    a.tag.material.dispose();
    lanterns.delete(id);
  }
  const lp = { x: 0, y: 0, z: 0 };
  function place(a, now) {
    const age = now - a.at;
    lanternAt(age, a.seed, lp);
    a.g.position.set(lp.x, lp.y, lp.z);
    const fade = Math.min(1, age / 1500) * Math.min(1, (TEMPLE.lanternLife - age) / 30e3);
    a.body.material.opacity = fade;
    a.glow.material.opacity = 0.85 * fade;
    a.tag.material.opacity = fade;
    a.g.rotation.y = age * 0.0002 + a.seed;
    return age < TEMPLE.lanternLife;
  }

  // ---------- what you can do here ----------
  let action = null, waiting = false;
  const near = (p, d) => Math.hypot(you.root.position.x - p.x, you.root.position.z - p.z) < d;
  function freeCushion() {
    let best = -1, bd = 1e9;
    for (let i = 0; i < TEMPLE.seats; i++) {
      if (seats[i] && seats[i] !== net.id) continue;
      const c = cushionAt(i), d = Math.hypot(you.root.position.x - c.x, you.root.position.z - c.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  go.onclick = () => {
    if (waiting) return;
    if (action === 'ring') {
      net.send({ t: 'temple', a: 'ring' });
      waiting = true;
      go.disabled = true;
      setTimeout(() => { waiting = false; go.disabled = false; }, 1800);
    } else if (action === 'lantern') {
      if (wallet.balance() < TEMPLE.lanternPrice) return say(`A lantern is ${TEMPLE.lanternPrice} coins. You have ${wallet.balance()}.`);
      waiting = true;
      go.disabled = true;
      net.send({ t: 'temple', a: 'lantern', req: Date.now() });
      setTimeout(() => { waiting = false; go.disabled = false; }, 2500);
    } else if (action === 'sit') {
      const i = freeCushion();
      if (i < 0) return say('Every cushion is taken. Wait a moment.');
      const c = cushionAt(i);
      you.target = new THREE.Vector3(c.x, 0, c.z);
      you.maxSpeed = MOVE.walk;
      sitGoal = i;
      sitT = performance.now();
      net.send({ t: 'temple', a: 'sit', i });
    } else if (action === 'stand') {
      net.send({ t: 'temple', a: 'stand' });
      const i = mySeat(), c = cushionAt(i);
      you.target = i >= TEMPLE.cushions ? new THREE.Vector3(c.x, 0, c.z + 1.3) : new THREE.Vector3(c.x + (c.x - W.x) * 0.6, 0, c.z + (c.z - W.z) * 0.6);
    }
  };
  function setAction(a) {
    if (a === action) return;
    action = a;
    go.hidden = !a;
    if (!a) return;
    go.innerHTML = a === 'ring' ? 'Ring the bell' : a === 'lantern' ? `Release a lantern ·<i class="coin"></i>${TEMPLE.lanternPrice}` : a === 'sit' ? 'Sit on a cushion' : 'Stand up';
  }


  // ---------- the hall: sliding paper doors, the roof lifting while you're in, felt motes, the spirit's light ----------
  const R = TEMPLE.room, D = TEMPLE.dais, top = R.floor, fz = R.z + R.d / 2 + 0.17;
  const doorMat = craft('paper', '#f6ead2'), frameMat = craft('clay', '#8e3a33');
  const doors = [-1, 1].map((s) => {
    const d = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(R.door, 3.5, 0.06), doorMat);
    panel.position.y = 1.75;
    d.add(panel);
    for (const y of [0.06, 1.2, 2.35, 3.46]) { const b = new THREE.Mesh(new THREE.BoxGeometry(R.door, 0.08, 0.1), frameMat); b.position.y = y; d.add(b); }
    for (const x of [-R.door / 2 + 0.04, 0, R.door / 2 - 0.04]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.5, 0.1), frameMat); b.position.set(x, 1.75, 0); d.add(b); }
    d.position.set(R.x + s * R.door / 2, top, fz);
    scene.add(d);
    return { d, s };
  });
  let doorOpen = 0, lift = 0;
  const floorY = new WeakMap(); // person → their eased height on the hall's plinth
  // drifting felt motes, like incense in the warm air
  const MOTES = 46, moteSeed = Array.from({ length: MOTES }, () => [Math.random(), Math.random(), Math.random()]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MOTES * 3), 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: dotTexture(), color: '#ffd9a0', size: 0.16, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  motes.visible = false;
  scene.add(motes);
  // the spirit: a large, gentle light that breathes behind a paper screen on the dais
  const spiritAt = new THREE.Vector3(D.x, top + D.h + 1.1, D.z - 0.4);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7), new THREE.MeshBasicMaterial({ color: '#f3dfbd', transparent: true, opacity: 0.9, depthWrite: false }));
  screen.position.set(D.x, top + D.h + 1.38, D.z + 0.05);
  screen.renderOrder = 1;
  scene.add(screen);
  for (const [w, h, x, y] of [[4.8, 0.12, 0, 1.38], [4.8, 0.12, 0, -1.38], [0.12, 2.8, -2.36, 0], [0.12, 2.8, 2.36, 0], [0.06, 2.7, -0.8, 0], [0.06, 2.7, 0.8, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), frameMat);
    b.position.set(D.x + x, screen.position.y + y, D.z + 0.08);
    scene.add(b);
  }
  const spiritPart = (y, sx, sy, color, op) => {
    const sp = glowSprite(spiritAt.x, spiritAt.y + y, spiritAt.z, 1, color);
    sp.scale.set(sx, sy, 1);
    sp.userData = { sx, sy, op };
    sp.renderOrder = 2; // drawn after the paper, so it shines through it
    sp.visible = true;
    return sp;
  };
  const spirit = [spiritPart(0.55, 2.1, 2.1, '#fff1cc', 1), spiritPart(-0.3, 3.6, 2.8, '#ffd08a', 0.9), spiritPart(0, 6, 4.8, '#ffb86a', 0.5)];
  let spiritBoost = 0, humDeep = 0;
  // the ring that fills while you sit: one coin of calm when it closes
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd27e', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const calmRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 48, 1, Math.PI / 2, 0.001), ringMat);
  calmRing.rotation.x = -Math.PI / 2;
  calmRing.visible = false;
  scene.add(calmRing);
  const calmBack = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 48), new THREE.MeshBasicMaterial({ color: '#fff6e0', transparent: true, opacity: 0.25, depthWrite: false }));
  calmBack.rotation.x = -Math.PI / 2;
  calmBack.visible = false;
  scene.add(calmBack);
  let calm = null, ringStep = -1; // { s, every, capped, at }
  let spiritOk = false;
  const blessed = new Map(); // conn id → { sp, until }
  const talk = createSpirit({
    net,
    onMood(mood) {
      spiritBoost = mood === 'bless' ? 1.4 : mood === 'glad' ? 0.8 : 0.4;
      if (mood === 'quiet') {
        humDeep = 1;
        const v = level(spiritAt, 10, 60);
        tone({ f: 65.4, a: 1.6, d: 8, g: 0.07 * v });
        tone({ f: 98, a: 2.2, d: 7, g: 0.035 * v, t: 0.4 });
      } else if (mood === 'bless') {
        [523, 659, 784].forEach((f, i) => tone({ f, a: 0.3, d: 2.6, g: 0.03 * level(spiritAt, 10, 60), t: i * 0.15 }));
      }
    },
  });
  speakBtn.onclick = () => { talk.open(); speakBtn.hidden = true; };

  const person = (id) => (id === net.id ? you : others.get(id));

  return {
    get active() { return talk.active; },
    /** A tap on the ground near the hall: aim at its raised floor instead (src/main.js). */
    tapFloor(ray, hit) {
      if (!(Math.abs(hit.x) < 16 && hit.z < -98 && hit.z > -130) || Math.abs(ray.direction.y) < 1e-3) return;
      const k = (TEMPLE.room.floor - ray.origin.y) / ray.direction.y;
      if (k <= 0) return;
      const x = ray.origin.x + ray.direction.x * k, z = ray.origin.z + ray.direction.z * k;
      if (floorAt(x, z) >= 1.4) hit.set(x, 0, z);
    },
    onMessage(m) {
      if (m.t !== 'temple') return;
      if (m.a === 'state') {
        for (const id of [...lanterns.keys()]) dropLantern(id);
        for (const l of m.lanterns || []) addLantern(l);
        seats = m.seats || seats;
      } else if (m.a === 'ring') {
        swing = 1;
        strike = 1;
        const k = CHORD[Math.min(CHORD.length, Math.max(1, m.n)) - 1];
        bong(k);
        ripple(m.chord);
        if (m.chord) {
          flare = 1;
          shimmer();
          bubbles.say(person(m.id), m.n >= 3 ? `A ${m.n}-bell chord!` : 'Together!', { cls: 'cheer', ms: 2600 });
        }
      } else if (m.a === 'lantern') {
        addLantern(m.l);
        tone({ f: 784, a: 0.05, d: 1.4, g: 0.05 * level(TEMPLE.stand, 10, 120) });
        tone({ f: 1175, a: 0.05, d: 1.6, g: 0.04 * level(TEMPLE.stand, 10, 120), t: 0.12 });
      } else if (m.a === 'reply') {
        waiting = false;
        go.disabled = false;
        if (m.ok) say('Your lantern is rising. Everyone on the block will see it.');
        else say(m.msg || 'The lantern didn’t light. Try again.');
      } else if (m.a === 'seats') {
        seats = m.seats;
      } else if (m.a === 'calm') {
        calm = { s: m.s, every: m.every, capped: m.capped, at: performance.now() };
      } else if (m.a === 'spirit-ok') {
        if (!spiritOk) say('The light behind the hall’s screen stirs. The spirit will speak with you.');
        spiritOk = true;
      } else if (m.a === 'spirit') {
        talk.onMessage(m);
      } else if (m.a === 'blessed') {
        const p = person(m.id);
        if (!p) return;
        blessed.get(m.id)?.sp.removeFromParent();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.scale.setScalar(2.4);
        sp.position.y = 0.85;
        p.root.add(sp);
        blessed.set(m.id, { sp, until: performance.now() + (m.ms || 240e3) });
        if (m.id === net.id) say('A warm glow settles on you. Everyone can see it for a while.');
      }
    },

    update(dt, t) {
      const now = performance.now();
      const pos = you.root.position;
      // the button: whatever's nearest that you can do
      const mine = mySeat();
      let a = null;
      if (!blocked() && !talk.active) {
        if (mine >= 0) a = 'stand';
        else if (near(B, TEMPLE.near)) a = 'ring';
        else if (near(TEMPLE.stand, TEMPLE.near)) a = 'lantern';
        else if ((near(W, TEMPLE.cushionR + 2.2) || inHall(pos.x, pos.z)) && freeCushion() >= 0) a = 'sit';
      }
      setAction(a);
      // you got up: walked away from your cushion
      if (mine >= 0 && now - sitT > 3500) {
        const c = cushionAt(mine);
        if (Math.hypot(pos.x - c.x, pos.z - c.z) > 1.6) {
          net.send({ t: 'temple', a: 'stand' });
          seats[mine] = null;
        }
      }
      if (sitGoal >= 0 && now - sitT > 6000) sitGoal = -1;


      // the hall: doors part as anyone floats near, the roof lifts while you're inside, motes drift, the spirit breathes
      const nearHall = pos.z < -98 && Math.abs(pos.x) < 20;
      let byDoor = false;
      for (const p of [you, ...others.values()]) {
        const rp = p.root.position;
        if (Math.abs(rp.x - R.x) < 3 && Math.abs(rp.z - fz) < 3.2) byDoor = true;
        if (rp.z < -100 && rp.z > -125 && Math.abs(rp.x) < 14) { // up the stairs, onto the floor (kept here: other places ease y back to 0)
          const y = (floorY.get(p) ?? rp.y) + (floorAt(rp.x, rp.z) - (floorY.get(p) ?? rp.y)) * Math.min(1, dt * 8);
          floorY.set(p, y);
          rp.y = y;
        } else floorY.delete(p);
      }
      doorOpen += ((byDoor ? 1 : 0) - doorOpen) * Math.min(1, dt * 4);
      for (const { d, s } of doors) d.position.x = R.x + s * (R.door / 2 + doorOpen * (R.door - 0.1));
      const inside = inHall(pos.x, pos.z, 0.4);
      lift += ((inside ? 1 : 0) - lift) * Math.min(1, dt * 3);
      if (hallParts.upper) {
        hallParts.upper.position.y = lift * lift * 26;
        hallParts.upper.visible = lift < 0.97;
      }
      for (const { d } of doors) d.visible = lift < 0.5;
      motes.visible = nearHall && lift > 0.05;
      if (motes.visible) {
        motes.material.opacity = 0.75 * lift;
        const arr = moteGeo.attributes.position.array;
        for (let i = 0; i < MOTES; i++) {
          const [a, b, c] = moteSeed[i], k = (t * 0.035 + c) % 1;
          arr[i * 3] = R.x + (a - 0.5) * (R.w - 1) + Math.sin(t * 0.3 + c * 9) * 0.5;
          arr[i * 3 + 1] = top + 0.3 + k * 3.6;
          arr[i * 3 + 2] = R.z + (b - 0.5) * (R.d - 1) + Math.cos(t * 0.25 + a * 9) * 0.4;
        }
        moteGeo.attributes.position.needsUpdate = true;
      }
      spiritBoost = Math.max(0, spiritBoost - dt * 0.25);
      const breathe = 1 + 0.08 * Math.sin((t * Math.PI * 2) / 5.5);
      for (const sp of spirit) {
        sp.visible = nearHall;
        sp.scale.set(sp.userData.sx * breathe * (1 + spiritBoost * 0.12), sp.userData.sy * breathe * (1 + spiritBoost * 0.12), 1);
        sp.material.opacity = sp.userData.op * (0.75 + 0.25 * Math.sin((t * Math.PI * 2) / 5.5)) * (1 + spiritBoost * 0.5) * (talk.active ? 1.2 : 1);
      }
      // the calm ring: fills toward the next coin while you sit
      const sat = mine >= 0 && calm;
      calmRing.visible = calmBack.visible = !!sat;
      if (sat) {
        const k = calm.capped ? 1 : Math.min(1, (calm.s + (now - calm.at) / 1000) / calm.every);
        const step = Math.round(k * 48);
        if (step !== ringStep) {
          ringStep = step;
          calmRing.geometry.dispose();
          calmRing.geometry = new THREE.RingGeometry(0.72, 0.84, 48, 1, Math.PI / 2, Math.max(0.001, (step / 48) * Math.PI * 2));
        }
        ringMat.opacity = calm.capped ? 0.3 : 0.85;
        calmRing.position.set(pos.x, pos.y + 0.09, pos.z);
        calmBack.position.set(pos.x, pos.y + 0.085, pos.z);
      }
      if (mine < 0 && calm && now - calm.at > 8000) calm = null;
      // the spirit: its button after a minute's sitting (for this visit), whenever you're at the temple
      const atTemple = pos.z < -86 && Math.abs(pos.x) < 22;
      speakBtn.hidden = !(spiritOk && atTemple && !talk.active && !blocked());
      if (talk.active && !atTemple) talk.close();
      for (const [id, b] of blessed) {
        const left = b.until - now;
        if (left <= 0 || !person(id)) { b.sp.removeFromParent(); b.sp.material.dispose(); blessed.delete(id); continue; }
        b.sp.material.opacity = Math.min(1, left / 4000) * (0.55 + 0.2 * Math.sin(t * 2.2));
      }

      // the bell swings, the log draws back and strikes
      swing *= Math.exp(-dt * 0.7);
      bell.rotation.z = Math.sin(t * 2.6) * 0.07 * swing;
      strike = Math.max(0, strike - dt * 1.4);
      log.rotation.z = -Math.sin((1 - strike) * Math.PI) * 0.45 * (strike > 0 ? 1 : 0);

      for (const m of ripples) {
        if (!m.visible) continue;
        m.userData.t += dt;
        const k = m.userData.t / (m.userData.strong ? 3.2 : 2.6);
        if (k >= 1) { m.visible = false; continue; }
        m.scale.setScalar(1 + k * (m.userData.strong ? 24 : 16));
        m.material.opacity = (m.userData.strong ? 0.75 : 0.5) * (1 - k) * Math.min(1, k * 8);
      }

      // how many sit, and the glow and hum that follow
      sitting = seats.filter(Boolean).length;
      sitLevel += (Math.min(sitting, 4) / 4 - sitLevel) * (1 - Math.exp(-dt * 1.2));
      for (let i = 0; i < seatGlow.length; i++) {
        const m = seatGlow[i];
        m.visible = !!seats[i];
        if (m.visible) m.material.opacity = 0.3 + 0.15 * Math.sin(t * 1.4 + i);
      }
      chip.hidden = !(sitting >= 2 && near(W, 22));
      if (!chip.hidden) chip.textContent = `${sitting} sitting together · the temple glows`;
      flare = Math.max(0, flare - dt / 5);
      const dusk = look?.st.time === 'dusk' ? 1 : 0;
      const hg = Math.min(1, 0.22 * dusk + 0.35 * sitLevel + 0.9 * flare);
      hallGlow.visible = hg > 0.01;
      hallGlow.material.opacity = hg;
      roofGlow.visible = flare > 0.01 || (dusk > 0 && sitLevel > 0.05); // a boolean: three draws anything whose visible isn't exactly false
      roofGlow.material.opacity = 0.7 * flare + 0.25 * sitLevel * dusk;
      bowlGlow.visible = true;
      bowlGlow.material.opacity = 0.35 + 0.15 * dusk + 0.5 * sitLevel + 0.1 * Math.sin(t * 1.7);
      bowlGlow.scale.setScalar(3.5 + sitLevel * 4 + flare * 3);
      humT += dt;
      if (hum.ctx && humT > 0.25) {
        humT = 0;
        humDeep = Math.max(0, humDeep - 0.25 / 10);
        const v = sitting || humDeep ? Math.max(level(W, 8, 60), level(spiritAt, 8, 40)) : 0;
        hum.gains.forEach((g, i) => {
          const want = sitting > i - (i ? 1 : 0) || (humDeep && i < 2) ? (0.012 + (i < 2 ? 0.02 * humDeep : 0)) * v : 0;
          g.gain.setTargetAtTime(want, hum.ctx.currentTime, 0.8);
        });
      }

      for (const [id, l] of lanterns) if (!place(l, now)) dropLantern(id);
    },
  };
}
