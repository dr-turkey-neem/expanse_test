// The temple's moving parts on the page: the great bell (walk up, "Ring the bell": a deep soft bong and a
// ripple of light across the courtyard for everyone; two or more people within 3 s make a chord and the
// whole temple lights up), paper lanterns (5 coins: one rises with your name, drifts out over the block and
// fades after four minutes), and the cushions round the glowing bowl (sit, and the more who sit the brighter
// the bowl and the fuller the hum; sitting with someone pays a little "calm"). The server keeps it all
// (server/temple.js); where things are is in src/world/temple-plan.js; the still parts are src/world/temple.js.
import * as THREE from 'three';
import { TEMPLE, cushionAt, lanternAt } from '../world/temple-plan.js';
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
.tp-chip{position:absolute;left:50%;top:calc(max(12px,env(safe-area-inset-top)) + 46px);transform:translateX(-50%);background:#fffaf0f0;border-radius:18px;
  padding:6px 14px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 2px 10px #0002;outline:1.5px dashed #e3b86a;outline-offset:-5px}
.tp-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 108px);background:#fffaf0;border-radius:14px;
  padding:8px 14px;font-weight:650;font-size:14px;box-shadow:0 3px 12px #0003;max-width:calc(100% - 40px);text-align:center;transition:opacity .4s}
body:has(.ld-hint) .tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 130px)} /* above the "plot is free" card (src/build/land.js) */
@keyframes tp-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@media (max-width:640px){.tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)} body:has(.ld-hint) .tp-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 214px)} .tp-toast{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 152px)} .tp-chip{top:calc(max(12px,env(safe-area-inset-top)) + 92px);font-size:13px}}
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
  ui.innerHTML = `<button class="tp-go" hidden></button><div class="tp-chip" hidden></div><div class="tp-toast" hidden></div>`;
  document.body.append(ui);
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
  let seats = new Array(TEMPLE.cushions).fill(null);
  const seatGlow = [];
  for (let i = 0; i < TEMPLE.cushions; i++) {
    const c = cushionAt(i);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.9, 32), rippleMat());
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.x, 0.07, c.z);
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
    for (let i = 0; i < TEMPLE.cushions; i++) {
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
      const c = cushionAt(mySeat());
      you.target = new THREE.Vector3(c.x + (c.x - W.x) * 0.6, 0, c.z + (c.z - W.z) * 0.6);
    }
  };
  function setAction(a) {
    if (a === action) return;
    action = a;
    go.hidden = !a;
    if (!a) return;
    go.innerHTML = a === 'ring' ? 'Ring the bell' : a === 'lantern' ? `Release a lantern ·<i class="coin"></i>${TEMPLE.lanternPrice}` : a === 'sit' ? 'Sit on a cushion' : 'Stand up';
  }

  const person = (id) => (id === net.id ? you : others.get(id));

  return {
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
      }
    },

    update(dt, t) {
      const now = performance.now();
      const pos = you.root.position;
      // the button: whatever's nearest that you can do
      const mine = mySeat();
      let a = null;
      if (!blocked()) {
        if (mine >= 0) a = 'stand';
        else if (near(B, TEMPLE.near)) a = 'ring';
        else if (near(TEMPLE.stand, TEMPLE.near)) a = 'lantern';
        else if (near(W, TEMPLE.cushionR + 2.2) && freeCushion() >= 0) a = 'sit';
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
        const v = sitting ? level(W, 8, 60) : 0;
        hum.gains.forEach((g, i) => {
          const want = sitting > i - (i ? 1 : 0) ? 0.012 * v : 0;
          g.gain.setTargetAtTime(want, hum.ctx.currentTime, 0.8);
        });
      }

      for (const [id, l] of lanterns) if (!place(l, now)) dropLantern(id);
    },
  };
}
