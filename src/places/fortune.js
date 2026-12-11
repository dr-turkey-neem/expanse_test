// The fortune teller: a small table in front of the tent. Walk up, "Have your fortune read",
// the camera eases in, three cards are dealt face down; tap each to turn it; a short reading
// ties them together; "Thanks" eases you back out. Everyone nearby sees the cards dealt and turned.
// The server side is server/fortune.js; the pictures are card-art.js; the words cards.js and reading.js.
import * as THREE from 'three';
import { DECK } from './cards.js';
import { drawCard, drawBack, drawCloth, CARD_W, CARD_H } from './card-art.js';
import { compose } from './reading.js';
import { MOVE } from '../config.js';
import { sound } from '../audio/index.js';

export const PLACE = {
  table: 3.2, // the table's distance in front of the tent's middle
  seat: 1.25, // the reader's distance from the table's middle
  near: 3.6, // walk this close to the table to see the button
  tableR: 0.85,
  tableH: 0.76,
  card: [0.33, 0.33 * (CARD_H / CARD_W)],
  gap: 0.44, // between card centers
  labels: ['past', 'present', 'to come'],
  sitDip: -0.3, // a seated wisp floats a little lower
  camPhi: [0.3, 0.75], // how far from straight down the camera looks while reading: steep enough to see over your own glow
  camEase: 2.6,
  deal: 0.55, // seconds for one card to land
  dealGap: 0.18,
  flip: 0.75, // seconds for one card to turn
  sheetDelay: 0.9, // after the third card turns, the reading appears
};

const CSS = `
#fx{position:fixed;inset:0;pointer-events:none;z-index:5;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#fx [hidden]{display:none!important}
#fx button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.fx-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;
  background:#5b3a6e;color:#fbf1dc;border:0;border-radius:26px;padding:12px 26px;white-space:nowrap;font-weight:700!important;font-size:16px!important;letter-spacing:.01em;
  box-shadow:0 4px 16px #0003;outline:1.5px dashed #f2c65a99;outline-offset:-6px;animation:fx-in .35s cubic-bezier(.2,.9,.3,1.3)}
.fx-go:active{transform:translateX(-50%) scale(.96)}
.fx-go:disabled{opacity:.75}
.fx-note{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 56px);max-width:calc(100% - 32px);
  background:#fbf3e0f0;border-radius:18px;padding:8px 16px;font-size:14px;font-weight:600;text-align:center;box-shadow:0 2px 10px #0002;animation:fx-in .3s ease-out}
.fx-top{position:absolute;left:12px;right:12px;top:max(12px,env(safe-area-inset-top));display:flex;align-items:center;gap:8px}
.fx-hint{margin:0 auto;background:#fbf3e0e8;border-radius:16px;padding:7px 14px;font:italic 600 15px/1.3 Georgia,serif;color:#5b3a6e;box-shadow:0 2px 8px #0002;transition:opacity .4s}
.fx-hint.gone{opacity:0}
.fx-x{position:absolute;right:0;pointer-events:auto;background:#fffef9e6;border:1px solid #0000001a;border-radius:20px;padding:7px 14px;font-weight:650;font-size:13px;color:#2b2233}
.fx-sheet{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));width:min(560px,calc(100% - 24px));pointer-events:auto;
  background:#f6ecd6;border-radius:20px;padding:16px 18px 14px;box-shadow:0 10px 40px #0004;transform:translate(-50%,0);
  outline:1.5px dashed #b59a72;outline-offset:-7px;animation:fx-up .5s cubic-bezier(.2,.9,.3,1.15)}
.fx-names{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;margin-bottom:10px}
.fx-names small{display:block;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#8a6f8f}
.fx-names b{display:block;font:600 16px/1.15 Georgia,serif;color:#3a2a3e}
.fx-names i{display:block;font-size:11.5px;color:#8a6f8f}
.fx-text{margin:0;font:17px/1.45 Georgia,serif;color:#2b2233}
.fx-foot{display:flex;align-items:center;gap:10px;margin-top:12px}
.fx-paid{flex:1;font-weight:650;font-size:14px;color:#8a5f12}
.fx-thanks{background:#5b3a6e;color:#fbf1dc;border:0;border-radius:22px;padding:10px 24px;font-weight:700!important;outline:1.5px dashed #f2c65a99;outline-offset:-5px}
body.fortune-on #hud{display:none!important}
@keyframes fx-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@keyframes fx-up{from{opacity:0;transform:translate(-50%,40px)}}
@media (max-width:640px){
  .fx-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)}
  .fx-note{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 100px)}
  .fx-sheet{padding:14px 14px 12px}
  .fx-names b{font-size:14px}
  .fx-text{font-size:15.5px}
}`;

function makeUI() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'fx';
  el.innerHTML = `
    <button class="fx-go" hidden>Have your fortune read</button>
    <div class="fx-note" hidden></div>
    <div class="fx-top" hidden><span class="fx-hint">Tap a card to turn it</span><button class="fx-x">Leave</button></div>
    <div class="fx-sheet" hidden role="dialog" aria-label="Your reading">
      <div class="fx-names"></div>
      <p class="fx-text"></p>
      <div class="fx-foot"><span class="fx-paid"></span><button class="fx-thanks">Thanks</button></div>
    </div>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  return { el, go: $('.fx-go'), note: $('.fx-note'), top: $('.fx-top'), hint: $('.fx-hint'), x: $('.fx-x'), sheet: $('.fx-sheet'), names: $('.fx-names'), text: $('.fx-text'), paid: $('.fx-paid'), thanks: $('.fx-thanks') };
}

const POS = ['Past', 'Present', 'What\'s coming'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ease = (x) => 1 - (1 - x) ** 3;
const backOut = (x, s = 1.9) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The place. `tent` is the tent's group from buildBlock (its position and turn place the table);
 * `blocked()` says when the button should stay away (building, say).
 */
export function createFortune({ scene, camera, controls, renderer, net, you, others, colliders, tent, blocked = () => false }) {
  const ui = makeUI();

  // ---------- the table, in the tent's own frame: +z is out of the tent's front ----------
  const place = new THREE.Group();
  tent.getWorldPosition(place.position);
  place.rotation.y = tent.rotation.y;
  scene.add(place);
  const T = PLACE.table, H = PLACE.tableH, R = PLACE.tableR;
  const at = (x, y, z) => place.localToWorld(new THREE.Vector3(x, y, z));
  const felt = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.97, ...extra });
  const part = (geo, m, x, y, z, cast = true) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    place.add(mesh);
    return mesh;
  };
  const clay = felt('#a0663f', { roughness: 0.85 });
  part(new THREE.CylinderGeometry(0.34, 0.4, 0.06, 20), clay, 0, 0.03, T);
  part(new THREE.CylinderGeometry(0.07, 0.1, H, 12), clay, 0, H / 2, T);
  part(new THREE.CylinderGeometry(R, R * 0.97, 0.05, 40), felt('#4a2f5c'), 0, H, T);
  const drape = part(new THREE.CylinderGeometry(R + 0.015, R + 0.07, 0.26, 40, 1, true), felt('#5b3a6e', { side: THREE.DoubleSide }), 0, H - 0.12, T);
  drape.castShadow = false;
  const clothTex = new THREE.CanvasTexture(drawCloth(PLACE.labels));
  clothTex.colorSpace = THREE.SRGBColorSpace;
  clothTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const cloth = part(new THREE.CircleGeometry(R * 0.995, 48), felt('#ffffff', { map: clothTex }), 0, H + 0.026, T, false);
  cloth.rotation.x = -Math.PI / 2;
  // a small crystal ball on a clay stand, at the far side
  part(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 14), clay, 0, H + 0.055, T - R * 0.72);
  const orb = part(new THREE.SphereGeometry(0.1, 24, 16), new THREE.MeshStandardMaterial({ color: '#d9c8f0', emissive: '#a68bc4', emissiveIntensity: 0.6, roughness: 0.15, transparent: true, opacity: 0.9 }), 0, H + 0.16, T - R * 0.72, false);
  // a felt cushion where the reader sits
  const cushion = part(new THREE.SphereGeometry(0.42, 24, 12), felt('#c9824f'), 0, 0.12, T + PLACE.seat);
  cushion.scale.set(1, 0.34, 1);
  part(new THREE.TorusGeometry(0.3, 0.025, 6, 32), felt('#f2c65a'), 0, 0.24, T + PLACE.seat, false).rotation.x = Math.PI / 2;

  const tableW = at(0, 0, T), seatW = at(0, 0, T + PLACE.seat);
  colliders.push({ x: tableW.x, z: tableW.z, r: R });
  const faceTable = Math.atan2(tableW.x - seatW.x, tableW.z - seatW.z); // the heading that looks at the table

  // ---------- cards ----------
  const [CW, CH] = PLACE.card;
  const tex = new Map();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texture = (key, draw) => {
    if (!tex.has(key)) {
      const t = new THREE.CanvasTexture(draw());
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      tex.set(key, t);
    }
    return tex.get(key);
  };
  const cardMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 });
  const backMat = cardMat(texture('back', drawBack));
  const edgeMat = felt('#efe2c4');
  const faceGeo = new THREE.PlaneGeometry(CW, CH).rotateX(-Math.PI / 2);
  const edgeGeo = new THREE.BoxGeometry(CW * 0.985, 0.004, CH * 0.985);
  const hitGeo = new THREE.PlaneGeometry(CW * 1.3, CH * 1.15).rotateX(-Math.PI / 2);
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,236,170,1)');
    grd.addColorStop(0.4, 'rgba(255,214,120,0.45)');
    grd.addColorStop(1, 'rgba(255,214,120,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const slot = (n) => new THREE.Vector3((n - 1) * PLACE.gap, H + 0.034, T + 0.03);
  const from = new THREE.Vector3(0, H + 0.2, T - R * 0.72); // cards come out of (and go back into) the crystal ball

  function makeCard(n, i, rev) {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.add(inner);
    const front = new THREE.Mesh(faceGeo, cardMat(texture(i, () => drawCard(i, DECK[i]))));
    front.position.y = 0.0025;
    const back = new THREE.Mesh(faceGeo, backMat);
    back.rotation.z = Math.PI;
    back.position.y = -0.0025;
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    for (const m of [front, back, edge]) { m.receiveShadow = true; inner.add(m); }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2.6, CH * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = -0.006;
    g.add(glow);
    const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.n = n;
    g.add(hit);
    g.rotation.y = rev ? Math.PI : 0; // upside down: the card's top points at the reader
    inner.rotation.z = Math.PI; // face down
    place.add(g);
    return { n, i, rev, g, inner, glow, hit, front, dealT: -n * PLACE.dealGap, flipT: null, up: false, burst: 0, home: slot(n) };
  }

  // ---------- state ----------
  let seat = null; // { id, name, cards, flipped, done } as the server tells it
  let cards = [];
  let leaving = []; // cards on their way back into the ball
  let mode = 'off'; // off · in (walking over, camera easing in) · seated · out (easing back)
  let reading = null, sheetAt = null, paid = 0, modeT = 0;
  const saved = {};
  const mine = () => seat && seat.id === net.id;
  const drop = (c) => {
    // the shared geometries and the cached card faces stay; this card's own materials go
    c.g.removeFromParent();
    for (const m of [c.front.material, c.glow.material, c.hit.material]) m.dispose();
    c.glow.geometry.dispose();
  };

  function clearCards(animate) {
    for (const c of cards) {
      if (animate) { c.goT = 0; c.goFrom = c.g.position.clone(); leaving.push(c); }
      else drop(c);
    }
    cards = [];
  }

  function setSeat(s, instant = false) {
    clearCards(!instant);
    seat = s;
    if (!s) return;
    cards = s.cards.map(([i, rev], n) => makeCard(n, i, !!rev));
    for (const c of cards) {
      if (instant) c.dealT = PLACE.deal;
      if (s.flipped[c.n]) { c.up = true; c.inner.rotation.z = 0; }
    }
    if (mine()) begin();
  }

  // ---------- you at the table ----------
  function begin() {
    if (mode === 'in' || mode === 'seated') return;
    mode = 'in';
    modeT = 0;
    reading = null;
    sheetAt = null;
    paid = 0;
    const off = new THREE.Vector3().subVectors(camera.position, controls.target);
    Object.assign(saved, { sph: new THREE.Spherical().setFromVector3(off), min: controls.minDistance, rotate: controls.enableRotate, zoom: controls.enableZoom });
    controls.minDistance = 0.5;
    controls.enableRotate = controls.enableZoom = false;
    you.target = seatW.clone();
    you.maxSpeed = MOVE.walk;
    document.body.classList.add('fortune-on');
    ui.go.hidden = ui.note.hidden = true;
    ui.top.hidden = false;
    ui.hint.classList.remove('gone');
    ui.hint.textContent = 'Tap a card to turn it';
  }

  function finish() {
    if (mode === 'off' || mode === 'out') return;
    mode = 'out';
    modeT = 0;
    ui.top.hidden = ui.sheet.hidden = true;
    document.body.classList.remove('fortune-on');
    if (mine()) {
      net.send({ t: 'fortune', a: 'leave' });
      setSeat(null);
    }
  }

  function flip(c) {
    if (c.up || c.flipT !== null) return;
    c.flipT = 0;
    if (seat) seat.flipped[c.n] = 1;
    sound.play('flip', sound.near(c.g.getWorldPosition(new THREE.Vector3()), 6, 20));
  }

  function showReading() {
    ui.names.innerHTML = cards.map((c) => `<div><small>${POS[c.n]}</small><b>${esc(DECK[c.i].name)}</b>${c.rev ? '<i>upside down</i>' : ''}</div>`).join('');
    ui.text.textContent = reading;
    ui.paid.innerHTML = paid ? `<i class="coin"></i>+${paid} coins` : '';
    if (ui.sheet.hidden) sound.play('reading'); // once, not again when the coins arrive
    ui.sheet.hidden = false;
    ui.top.hidden = true;
  }

  ui.go.onclick = () => {
    ui.go.disabled = true;
    ui.go.textContent = 'Shuffling…';
    net.send({ t: 'fortune', a: 'sit' });
    setTimeout(() => { ui.go.disabled = false; ui.go.textContent = 'Have your fortune read'; }, 1500);
  };
  ui.thanks.onclick = finish;
  ui.x.onclick = finish;

  // tapping a card
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || mode !== 'seated' || !mine()) return (down = null);
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 12) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(cards.filter((c) => !c.up && c.flipT === null && c.dealT >= PLACE.deal).map((c) => c.hit), false);
    if (hits.length) turn(cards[hits[0].object.userData.n]);
  });

  /** You turn a card: it flips here at once, and the server tells everyone else. */
  function turn(c) {
    if (!c || c.up || c.flipT !== null || mode !== 'seated' || !mine()) return;
    flip(c);
    net.send({ t: 'fortune', a: 'flip', n: c.n });
    ui.hint.classList.add('gone');
    if (cards.every((k) => k.up || k.flipT !== null)) {
      reading = compose(cards.map((k) => [k.i, k.rev]));
      sheetAt = PLACE.flip + PLACE.sheetDelay;
    }
  }

  // ---------- messages ----------
  function onMessage(m) {
    if (m.t === 'world') {
      // (re)connected: the server has forgotten any reading this tab was in, so ask what's on the table
      if (mode === 'in' || mode === 'seated') finish();
      net.send({ t: 'fortune', a: 'look' });
      return;
    }
    if (m.t !== 'fortune') return;
    if (m.a === 'state') setSeat(m.seat, true);
    else if (m.a === 'sit') setSeat(m.seat);
    else if (m.a === 'busy') note(`${m.name} is at the table. Come close and watch!`, 3);
    else if (m.a === 'flip' && seat?.id === m.id) { const c = cards[m.n]; if (c) flip(c); }
    else if (m.a === 'done' && seat?.id === m.id) {
      seat.done = true;
      if (mine()) { paid = m.paid || 0; if (!ui.sheet.hidden) showReading(); }
    } else if (m.a === 'leave' && seat?.id === m.id) {
      const a = others.get(m.id);
      if (a) a.root.position.y = 0;
      setSeat(null);
    }
  }

  let noteUntil = 0;
  function note(text, secs) {
    ui.note.textContent = text;
    ui.note.hidden = false;
    noteUntil = performance.now() + secs * 1000;
  }

  // ---------- every frame ----------
  const goalT = new THREE.Vector3(), sph = new THREE.Spherical(), goal = new THREE.Spherical(), off = new THREE.Vector3();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  function cameraGoal() {
    // look at the table from behind the seat, close enough that the three cards fill the view;
    // with the reading up, the cards slide into the space above it
    const vh = renderer.domElement.clientHeight || innerHeight;
    const cover = ui.sheet.hidden ? 0.08 : Math.min(0.6, (ui.sheet.offsetHeight + 24) / vh);
    const aspect = camera.aspect;
    const needH = 1.3 / (1 - cover), needW = 1.9;
    goal.radius = Math.max(needH, needW / aspect) / (2 * tanHalf());
    // stand the camera just behind your wisp, so you look down past it at the cards
    goal.phi = THREE.MathUtils.clamp(Math.asin(Math.min(1, (PLACE.seat + 0.15) / goal.radius)), ...PLACE.camPhi);
    goal.theta = Math.atan2(seatW.x - tableW.x, seatW.z - tableW.z);
    goalT.set(tableW.x, H, tableW.z);
    // slide down-screen by the covered half so the cards sit in the open part
    fwd.setFromSpherical(goal).negate().normalize();
    right.crossVectors(fwd, Y).normalize();
    upv.crossVectors(right, fwd);
    goalT.addScaledVector(upv, -cover * goal.radius * tanHalf());
  }

  function easeCamera(dt) {
    const k = 1 - Math.exp(-dt * PLACE.camEase);
    controls.target.lerp(goalT, k);
    sph.setFromVector3(off.subVectors(camera.position, controls.target));
    sph.radius += (goal.radius - sph.radius) * k;
    sph.phi += (goal.phi - sph.phi) * k;
    sph.theta += wrap(goal.theta - sph.theta) * k;
    camera.position.setFromSpherical(sph).add(controls.target);
    return Math.abs(goal.radius - sph.radius) < 0.04 && Math.abs(goal.phi - sph.phi) < 0.004 && Math.abs(wrap(goal.theta - sph.theta)) < 0.004 && controls.target.distanceTo(goalT) < 0.02;
  }

  function settle(a, dt, on) {
    // a reader turns to the table and sinks a little, as if sitting on the cushion
    const k = 1 - Math.exp(-dt * 4);
    const still = !a.target && a.speed < 0.25 && Math.hypot(a.root.position.x - seatW.x, a.root.position.z - seatW.z) < 0.6;
    if (on && still) {
      a.heading += wrap(faceTable - a.heading) * k;
      a.root.rotation.y = a.heading;
    }
    a.root.position.y += ((on && still ? PLACE.sitDip : 0) - a.root.position.y) * k;
  }

  function update(dt, t) {
    modeT += dt;
    // the button, or a note about who's reading
    const d = Math.hypot(you.root.position.x - tableW.x, you.root.position.z - tableW.z);
    const near = d < PLACE.near && mode === 'off' && !blocked();
    ui.go.hidden = !near || !!seat;
    if (performance.now() > noteUntil) {
      const watching = near && seat && !mine();
      ui.note.hidden = !watching;
      if (watching) ui.note.textContent = seat.flipped.every(Boolean)
        ? `${seat.name} drew ${cards.map((c) => DECK[c.i].name).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`
        : `${seat.name} is having a reading.`;
    }

    // you, while reading
    if (mode === 'in' || mode === 'seated') {
      cameraGoal();
      const there = easeCamera(dt);
      if (mode === 'in' && (there || modeT > 2.2) && !you.target) mode = 'seated';
      if (sheetAt !== null) {
        sheetAt -= dt;
        if (sheetAt <= 0) { sheetAt = null; showReading(); }
      }
    } else if (mode === 'out') {
      goalT.copy(you.root.position).setY(you.height * 0.5);
      goal.copy(saved.sph);
      if (easeCamera(dt) || modeT > 2.5) {
        mode = 'off';
        controls.minDistance = saved.min;
        controls.enableRotate = saved.rotate;
        controls.enableZoom = saved.zoom;
      }
    }
    settle(you, dt, mode === 'in' || mode === 'seated');
    if (seat && !mine()) { const a = others.get(seat.id); if (a) settle(a, dt, true); }

    // cards: dealt out of the crystal ball, turned with a little bounce, gathered back in
    for (const c of cards) {
      if (c.dealT < PLACE.deal) {
        c.dealT += dt;
        const p = Math.max(0, Math.min(1, c.dealT / PLACE.deal));
        c.g.visible = c.dealT > 0;
        c.g.position.lerpVectors(from, c.home, ease(p));
        c.g.position.y += Math.sin(p * Math.PI) * 0.22;
        c.g.scale.setScalar(0.3 + 0.7 * ease(p));
        c.inner.rotation.y = (1 - ease(p)) * Math.PI * 1.5;
      } else {
        c.g.position.copy(c.home);
        c.g.scale.setScalar(1);
        c.inner.rotation.y = 0;
      }
      let y = 0;
      if (c.flipT !== null) {
        c.flipT += dt;
        const p = Math.min(1, c.flipT / PLACE.flip);
        c.inner.rotation.z = Math.PI * (1 - backOut(Math.min(1, p / 0.8)));
        y = Math.sin(Math.min(1, p / 0.7) * Math.PI) * 0.2; // up…
        if (p > 0.7) y += Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.03; // …and a little hop on landing
        if (p >= 1) { c.flipT = null; c.up = true; c.inner.rotation.z = 0; c.burst = 1; }
      } else if (!c.up && mine() && mode === 'seated' && c.dealT >= PLACE.deal) {
        y = 0.012 + Math.sin(t * 3 + c.n * 1.3) * 0.01; // waiting to be turned
      }
      c.inner.position.y = y;
      // the glow: a soft pulse under cards waiting for you, a bloom when one lands face up
      const waiting = !c.up && c.flipT === null && mine() && mode === 'seated' && c.dealT >= PLACE.deal;
      c.burst = Math.max(0, c.burst - dt * 1.4);
      c.glow.material.opacity = (waiting ? 0.25 + Math.sin(t * 3 + c.n) * 0.12 : 0) + c.burst * 0.9;
      c.glow.scale.setScalar(1 + (1 - c.burst) * 0.4 * (c.burst > 0 ? 1 : 0));
    }
    for (const c of leaving) {
      c.goT += dt;
      const p = Math.min(1, c.goT / 0.6);
      c.g.position.lerpVectors(c.goFrom, from, ease(p));
      c.g.position.y += Math.sin(p * Math.PI) * 0.15;
      c.g.scale.setScalar(Math.max(0.01, 1 - ease(p)));
      if (p >= 1) drop(c);
    }
    leaving = leaving.filter((c) => c.goT < 0.6);
    orb.material.emissiveIntensity = 0.5 + Math.sin(t * 1.7) * 0.15 + (seat ? 0.5 : 0);
  }

  if (import.meta.env.DEV) window.fortune = { get mode() { return mode; }, get seat() { return seat; }, get cards() { return cards; }, turn: (n) => turn(cards[n]) }; // for poking around while developing
  return {
    onMessage,
    update,
    get active() { return mode !== 'off'; },
  };
}
