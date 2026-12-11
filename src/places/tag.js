// Wisp tag on the page: the felt tag bell by the fountain ("Start tag" when you walk up), whoever is
// "it" glowing hot pink with sparks and a little crown, the plaza's edge glowing while a round runs,
// a chime when it passes, and a felt trophy for the winner. The server decides everything
// (server/tag.js); this only draws it.
import * as THREE from 'three';
import { THINGS, inPlaza } from './ball-rules.js';
import { plazaOutline, plazaNormal } from '../world/plaza.js';
import { craft } from '../world/craft.js';
import { dotTexture } from '../people/wisp.js';
import { emote } from '../people/kinds.js';

const BELL = THINGS[THINGS.length - 1]; // { x, z }: by the fountain, where people arrive
const NEAR = 3.2; // m from the bell to see "Start tag"
const HOT = '#ff3d6e';

const CSS = `
#tg [hidden]{display:none!important}
#tg{position:fixed;inset:0;pointer-events:none;z-index:5;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
.tg-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;
  background:${HOT};color:#fff;border:0;border-radius:26px;padding:12px 26px;white-space:nowrap;font-weight:750;font-size:16px;letter-spacing:.01em;
  box-shadow:0 4px 16px #0003;outline:1.5px dashed #ffd1dc;outline-offset:-6px;animation:tg-in .35s cubic-bezier(.2,.9,.3,1.3)}
.tg-go:active{transform:translateX(-50%) scale(.96)}
.tg-go:disabled{background:#d9b7c0;color:#5b3a46;outline-color:#fff8}
.tg-chip{position:absolute;left:50%;top:calc(max(12px,env(safe-area-inset-top)) + 46px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;
  background:#fffaf0f0;border-radius:18px;padding:6px 14px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 2px 10px #0002;outline:1.5px dashed #ffb3c4;outline-offset:-5px}
.tg-chip b{font-variant-numeric:tabular-nums;color:${HOT}}
.tg-chip.me{background:${HOT};color:#fff;outline-color:#ffd1dc}
.tg-chip.me b{color:#fff}
.tg-win{position:absolute;left:50%;top:32%;transform:translate(-50%,-50%);text-align:center;background:#ffe08a;border-radius:22px;padding:12px 22px 10px;
  box-shadow:0 8px 30px #0004;outline:2px dashed #d9a43c;outline-offset:-7px;animation:tg-pop .5s cubic-bezier(.2,.9,.3,1.4);max-width:calc(100% - 40px)}
.tg-win b{display:block;font-size:22px;font-weight:800}
.tg-win small{display:block;font-size:13.5px;font-weight:600;color:#6b4a12;margin-top:2px}
body:has(.ld-hint) .tg-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 130px)} /* above the "plot is free" card (src/build/land.js) */
@keyframes tg-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@keyframes tg-pop{from{opacity:0;transform:translate(-50%,-50%) scale(.6)}}
@media (max-width:640px){.tg-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)} body:has(.ld-hint) .tg-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 214px)} .tg-chip{top:calc(max(12px,env(safe-area-inset-top)) + 92px);font-size:13px}}
`;

/** A soft two-note chime, made on the spot (no sound files). */
let audio;
function chime(up = true) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime;
    (up ? [784, 1175] : [1175, 784]).forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.07, t + i * 0.09 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.09 + 0.6);
      o.connect(g).connect(audio.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.65);
    });
  } catch { /* no sound: fine */ }
}

/** The "it" look: a hot pink glow, sparks around it and a little felt crown. */
function makeItFx() {
  const g = new THREE.Group();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: HOT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 }));
  glow.scale.setScalar(3.4);
  const tint = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  const crown = new THREE.Group();
  const gold = craft('felt', '#f2c452');
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.12, 16, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  crown.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 6), gold);
    spike.position.set(Math.cos(a) * 0.19, 0.12, Math.sin(a) * 0.19);
    crown.add(spike);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff6f8e' : '#7fd3ff' }));
    bead.position.set(Math.cos(a) * 0.205, 0.02, Math.sin(a) * 0.205);
    crown.add(bead);
  }
  crown.rotation.z = 0.18;
  crown.scale.setScalar(1.7); // big enough to read from the usual camera
  const sparkGeo = new THREE.BufferGeometry();
  const n = 14, pos = new Float32Array(n * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: dotTexture(), color: '#ffd1dc', size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  g.add(glow, tint, crown, sparks);
  return { g, glow, tint, crown, sparks, n };
}

/** A felt trophy cup. */
function makeTrophy() {
  const g = new THREE.Group();
  const gold = craft('felt', '#f2c452'), clay = craft('clay', '#a0663f');
  const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.06, 0.12], [0.07, 0.2], [0.26, 0.32], [0.3, 0.62], [0.27, 0.64], [0.0, 0.4]].map(([a, b]) => new THREE.Vector2(a, b)), 24), gold);
  cup.material.side = THREE.DoubleSide;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 16), clay);
  base.position.y = -0.04;
  g.add(cup, base);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 16, Math.PI * 1.3), gold);
    h.position.set(s * 0.3, 0.45, 0);
    h.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 0.4 + Math.PI;
    g.add(h);
  }
  const star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: '#fff3c8' }));
  star.position.set(0, 0.42, 0.27);
  g.add(star);
  g.scale.setScalar(1.3);
  return g;
}

export function createTag({ scene, net, you, others, colliders, bubbles, blocked = () => false }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const ui = document.createElement('div');
  ui.id = 'tg';
  ui.innerHTML = `<button class="tg-go" hidden>Start tag</button><div class="tg-chip" hidden></div>`;
  document.body.append(ui);
  const go = ui.querySelector('.tg-go'), chip = ui.querySelector('.tg-chip');

  // ---------- the bell: a toy-wood post with a felt bell and a little pink flag ----------
  const bell = new THREE.Group();
  bell.position.set(BELL.x, 0, BELL.z);
  bell.rotation.y = 0.5;
  const wood = craft('wood', '#cf9558');
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.3, 10), wood);
  post.position.y = 1.15;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), wood);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.32, 2.2, 0);
  const swing = new THREE.Group(); // the bell swings from here
  swing.position.set(0.58, 2.18, 0);
  const cup = new THREE.Mesh(new THREE.LatheGeometry([[0.02, 0], [0.12, -0.05], [0.17, -0.25], [0.26, -0.46], [0.27, -0.5], [0, -0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 20), craft('felt', HOT));
  cup.material.side = THREE.DoubleSide;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), craft('felt', '#f2c452'));
  clapper.position.y = -0.48;
  swing.add(cup, clapper);
  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 3), craft('felt', '#ffd1dc'));
  flag.rotation.z = -Math.PI / 2;
  flag.scale.z = 0.12;
  flag.position.set(0.27, 2.55, 0);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), craft('felt', '#f2c452'));
  tip.position.y = 2.36;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 16), craft('clay', '#c4b8a6'));
  foot.position.y = 0.07;
  for (const m of [post, arm, cup, clapper, flag, tip, foot]) m.castShadow = true;
  bell.add(post, arm, swing, flag, tip, foot);
  scene.add(bell);
  colliders.push({ x: BELL.x, z: BELL.z, r: BELL.r });
  let ring = 0; // the bell's swing after a round starts or a tag

  // ---------- the plaza's edge glows while a round runs ----------
  const edgeMat = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const edge = new THREE.Group();
  { // a band 0.7 m wide just inside the paving's edge (src/world/plaza.js)
    const line = plazaOutline(256), pos = [], idx = [];
    for (const [x, z] of line) {
      const [nx, nz] = plazaNormal(x, z);
      pos.push(x - nx * 0.15, 0.17, z - nz * 0.15, x - nx * 0.85, 0.17, z - nz * 0.85);
    }
    for (let i = 0, n = line.length; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, edgeMat);
    edgeMat.side = THREE.DoubleSide;
    edge.add(m);
  }
  edge.visible = false;
  scene.add(edge);

  const fx = makeItFx();
  const trophy = makeTrophy();
  trophy.visible = false;
  scene.add(trophy);
  let round = null; // { it, ids:Set, out:Set, ends (performance.now ms) }
  let itPerson = null, trophyT = 99, trophyOn = null, banner = null;
  const person = (id) => (id === net.id ? you : others.get(id));
  const nameOf = (id) => (id === net.id ? 'You' : others.get(id)?.name || 'Someone');

  function setIt(id) {
    round.it = id;
    const a = person(id);
    fx.g.removeFromParent();
    itPerson = a || null;
    if (a) a.root.add(fx.g);
  }
  function end() {
    round = null;
    fx.g.removeFromParent();
    itPerson = null;
    edge.visible = false;
    chip.hidden = true;
  }
  function showBanner(title, sub) {
    banner?.remove();
    banner = document.createElement('div');
    banner.className = 'tg-win';
    banner.innerHTML = `<b></b><small></small>`;
    banner.querySelector('b').textContent = title;
    banner.querySelector('small').textContent = sub;
    ui.append(banner);
    const el = banner;
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = 0; setTimeout(() => el.remove(), 600); }, 4200);
  }

  go.onclick = () => {
    net.send({ t: 'tag', a: 'start' });
    go.disabled = true;
    go.textContent = 'Starting…';
    setTimeout(() => { go.disabled = false; }, 1500);
  };

  const api = {
    get active() { return !!round; },
    onMessage(m) {
      if (m.t !== 'tag') return;
      const now = performance.now();
      if (m.a === 'state' || m.a === 'start') {
        if (!m.on) return end();
        round = { ids: new Set(m.ids), out: new Set(m.out || []), ends: now + (m.left || 0) };
        setIt(m.it);
        edge.visible = true;
        if (m.a === 'start') {
          ring = 1;
          chime(true);
          bubbles.say(itPerson, m.it === net.id ? "You're it!" : `${nameOf(m.it)} is it!`, { cls: 'hot', ms: 2600 });
        }
      } else if (m.a === 'it' && round) {
        setIt(m.id);
        ring = 0.6;
        chime(m.id !== net.id);
        bubbles.say(itPerson, m.id === net.id ? "Tag! You're it!" : 'Tag!', { cls: 'hot', ms: 1800 });
      } else if (m.a === 'out' && round) {
        round.out.add(m.id);
        if (m.id === net.id) bubbles.say(you, 'Out this round', { ms: 2400 });
      } else if (m.a === 'end') {
        const was = round;
        end();
        if (!was) return;
        const w = person(m.id);
        if (w) {
          trophy.visible = true;
          trophyT = 0;
          trophyOn = w;
          if (w === you) emote(you, 'spin');
          bubbles.say(w, m.id === net.id ? 'You win tag!' : `${m.name} wins tag!`, { cls: 'cheer', ms: 4200 });
        }
        chime(true);
        if (m.id) showBanner(m.id === net.id ? 'You win!' : `${m.name} wins!`, `only "it" for ${m.secs} second${m.secs === 1 ? '' : 's'}`);
      } else if (m.a === 'need') {
        go.textContent = 'Tag needs 2 people in the plaza';
        go.disabled = true;
        setTimeout(() => { go.disabled = false; go.textContent = 'Start tag'; }, 2200);
      }
    },

    update(dt, t) {
      const now = performance.now();
      // the button by the bell
      const near = Math.hypot(you.root.position.x - BELL.x, you.root.position.z - BELL.z) < NEAR;
      const show = near && !round && !blocked();
      if (go.hidden === show) go.hidden = !show;
      if (show && !go.disabled) {
        let n = inPlaza(you.root.position.x, you.root.position.z) ? 1 : 0;
        for (const a of others.values()) if (a.neighbor || inPlaza(a.root.position.x, a.root.position.z)) n++;
        const label = n >= 2 ? 'Start tag' : 'Tag needs 2 people';
        if (go.textContent !== label) go.textContent = label;
        go.style.opacity = n >= 2 ? '' : '0.75';
      }
      // the round: who's it, how long is left, the edge
      if (round) {
        const left = Math.max(0, Math.ceil((round.ends - now) / 1000));
        const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        const mine = round.it === net.id, inn = round.ids.has(net.id) && !round.out.has(net.id);
        const text = mine ? `You're it! Touch someone · <b>${time}</b>` : inn ? `Tag · ${esc(nameOf(round.it))} is it · <b>${time}</b>` : `Tag · watching · <b>${time}</b>`;
        if (chip.dataset.t !== text) { chip.innerHTML = text; chip.dataset.t = text; }
        chip.classList.toggle('me', mine);
        chip.hidden = false;
        edgeMat.opacity = 0.32 + Math.sin(t * 3.2) * 0.12;
        if (itPerson && !itPerson.root.parent) itPerson = null;
      }
      // the it look follows the body's height and twinkles
      if (itPerson) {
        const h = itPerson.height || 1.6, wisp = itPerson.kind === 'wisp';
        const y = wisp ? 1.15 + Math.sin(t * 2.1 + (itPerson.seed || 0)) * 0.08 : h * 0.6;
        fx.glow.position.y = fx.tint.position.y = y;
        fx.tint.visible = wisp;
        fx.glow.material.opacity = 0.75 + Math.sin(t * 9) * 0.15;
        fx.crown.position.y = wisp ? y + 0.5 : h + 0.12;
        fx.crown.rotation.y = t * 1.4;
        const pos = fx.sparks.geometry.attributes.position;
        for (let i = 0; i < fx.n; i++) {
          const a = t * (1.6 + (i % 3) * 0.5) + i * 2.4, rr = 0.55 + 0.2 * Math.sin(t * 3 + i);
          pos.setXYZ(i, Math.cos(a) * rr, y + Math.sin(t * 4 + i * 1.7) * 0.45, Math.sin(a) * rr);
        }
        pos.needsUpdate = true;
      }
      // the bell swings
      ring = Math.max(0, ring - dt * 0.7);
      swing.rotation.x = Math.sin(t * 13) * 0.5 * ring * ring;
      // the trophy rises over the winner, turns, and goes
      if (trophy.visible) {
        trophyT += dt;
        const k = Math.min(1, trophyT / 0.6);
        const p = trophyOn?.root.parent ? trophyOn.root.position : null;
        if (!p || trophyT > 4.6) trophy.visible = false;
        else {
          trophy.position.set(p.x, (trophyOn.height || 1.6) + 0.5 + k * 0.7 + Math.sin(trophyT * 3) * 0.06, p.z);
          trophy.rotation.y = trophyT * 2.4;
          trophy.scale.setScalar(1.3 * (trophyT > 4.2 ? Math.max(0.001, (4.6 - trophyT) / 0.4) : 1 - (1 - k) ** 3));
        }
      }
    },
  };
  return api;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
