// Player shops: a felt-and-cardboard market hall on the path south of the block, its open fronts facing
// north up the path to the plaza. Seven units under one striped awning: four stalls (a counter for
// pictures), two shops (a small open room) and a big store (with a back room). Walk up to one: an empty
// one says "Rent this shop · 60 coins" (yours for the rest of the day); a rented one shows its renter's
// hanging sign and the felt drawings they sell. A shop or big store's floor is its renter's land to build
// on (src/build/rules.js). Buy a picture and it's yours to frame: stand on your own land (or in your
// store) and tap "Hang 'Sunset' here". The server keeps it all (server/shops.js).
import * as THREE from 'three';
import { box, cyl, ball, add, bench, mergeStatic } from '../world/props.js';
import { craft, plain, glowing } from '../world/craft.js';
import { addLamp } from '../world/lightfx.js';
import { label } from '../world/textures.js';
import { canPlace } from '../build/rules.js';
import { wallet } from '../wallet.js';
import { toast } from '../panel.js';
import { sound } from '../audio/index.js';
import { HALL, KINDS, RANK, UNITS } from './pic-rules.js';
import { picStore, picTexture, picURL } from './pics.js';
import { openDrawpad } from './drawpad.js';
import './sculptures.js'; // the sculpture pieces stores show off (registers their drawers)

const F = HALL.front; // the line the open fronts stand on (z); the plaza is north (-z)
const STRIPES = ['#d2493f', '#3f7d4f', '#3b5b92', '#e0a43c', '#b8577a', '#2f7d6d', '#8a5fb0'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const kindOf = (i) => KINDS[UNITS[i].kind];
const word = (i) => kindOf(i).label.toLowerCase();
/** Is a point at unit `u`'s front, or inside it? */
const at = (u, x, z) => x > u.x0 - 0.2 && x < u.x1 + 0.2 && z > F - 2.4 && z < u.z1;

const LOW = 1.0; // back walls are low, a cutaway: the usual camera looks north, from behind the hall
/** Where a unit's pictures for sale hang: its side walls first (the camera sees them), then propped on
 *  the low back wall's ledge. [x, y, z, turn] each. */
function slots(u) {
  const out = [], k = KINDS[u.kind];
  for (let z = F + (u.kind === 'stall' ? 1.25 : 0.9); z < u.z1 - 0.5; z += 1.0) {
    if (k.back && Math.abs(z - (F + k.back)) < 0.55) continue; // not across the back room's wall
    out.push([u.x0 + 0.12, 1.7, z, Math.PI / 2], [u.x1 - 0.12, 1.7, z, -Math.PI / 2]);
  }
  const n = Math.floor((u.x1 - u.x0 - 0.2) / 1.0);
  for (let j = 0; j < n; j++) out.push([u.x + (j - (n - 1) / 2) * 1.0, LOW + 0.47, u.z1 - 0.06, Math.PI]);
  return out;
}

const CSS = `
#sx{position:fixed;inset:0;pointer-events:none;z-index:7;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#sx [hidden]{display:none!important}
#sx button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;color:inherit;border:0}
.sx-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;white-space:nowrap;
  background:#2f7d6d;color:#fbf1dc!important;border-radius:26px;padding:12px 26px;font-weight:700!important;font-size:16px!important;box-shadow:0 4px 16px #0003;outline:1.5px dashed #f4ead299;outline-offset:-6px}
.sx-go.hang{background:#a7764c}
body.sx-open #hud,body.sx-open #bx,body.sx-open #ld,body.sx-open #nx{visibility:hidden}
body.sx-near .bx-main,body.sx-near .bx-buy,body.sx-near .ld-hint,body.sx-near .nx-go{display:none!important}
.sx-back{position:absolute;inset:0;pointer-events:auto;background:#2b223366;backdrop-filter:blur(2px)}
.sx-mat{position:absolute;left:50%;top:50%;width:min(640px,calc(100% - 28px));max-height:calc(100% - 28px);transform:translate(-50%,-50%);box-sizing:border-box;pointer-events:auto;overflow:auto;
  background:#a7764c;border-radius:24px;padding:12px;box-shadow:0 16px 60px #0006;outline:2px dashed #f1d9b899;outline-offset:-7px}
.sx-in{background:#f7efdd;border-radius:14px;padding:14px 16px 16px;position:relative}
.sx-x{position:absolute;right:10px;top:10px;width:34px;height:34px;border-radius:50%;background:#fffaf0;font-size:20px!important;line-height:1;box-shadow:0 1px 4px #0003}
.sx-sign{display:inline-block;background:var(--c,#3f7d4f);color:#fff7e6;border-radius:10px;padding:6px 16px 7px;font:700 20px/1.2 Georgia,serif;outline:1.5px dashed #fff8;outline-offset:-5px;box-shadow:0 2px 6px #0003;transform:rotate(-1.5deg);margin:2px 40px 4px 0}
.sx-sub{font-size:13px;color:#7a6a58;font-weight:600;margin-bottom:10px}
.sx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:12px}
.sx-item{background:#fffaf0;border-radius:12px;padding:8px;box-shadow:0 1px 4px #0002;display:flex;flex-direction:column;gap:4px;text-align:left}
.sx-item img{width:100%;aspect-ratio:1;border-radius:3px;box-shadow:0 0 0 5px #a7764c,0 0 0 7px #5a3d2b;margin:7px 0 8px;image-rendering:pixelated;cursor:pointer}
.sx-item b{font:600 15px/1.2 Georgia,serif}
.sx-item small{color:#7a6a58;font-weight:600}
.sx-item .sx-buy,.sx-item .sx-down,.sx-rent,.sx-draw{border-radius:16px;padding:8px 10px;font-weight:700;background:#2f7d6d;color:#fbf1dc!important;margin-top:2px}
.sx-item .sx-down{background:#e8dcc4;color:#5c4a3a!important}
.sx-draw{background:#fffaf0;color:#2f7d6d!important;border:2px dashed #2f7d6d!important;min-height:150px;font-size:15px}
.sx-empty{padding:18px 6px;font:italic 16px/1.45 Georgia,serif;color:#6b5c4c;text-align:center}
.sx-rent{padding:12px 22px;font-size:16px}
.sx-build{display:block;margin:0 0 12px;background:#a7764c}
.sx-msg{color:#a3392f;font-weight:600;font-size:13px;margin-top:8px;min-height:1em}
@media (max-width:720px){
  .sx-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)}
  .sx-mat{top:auto;bottom:0;width:100%;max-height:calc(100% - 24px);border-radius:22px 22px 0 0;transform:translate(-50%,0)}
  .sx-grid{grid-template-columns:repeat(2,1fr)}
}
`;

export function createShops({ scene, net, you, colliders, builder, blocked }) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const ui = document.createElement('div');
  ui.id = 'sx';
  ui.innerHTML = `<button class="sx-go" hidden></button><div class="sx-back" hidden></div><div class="sx-mat" hidden><div class="sx-in"></div></div>`;
  document.body.append(ui);
  const go = ui.querySelector('.sx-go'), back = ui.querySelector('.sx-back'), mat = ui.querySelector('.sx-mat'), inner = ui.querySelector('.sx-in');

  let stalls = UNITS.map(() => ({ owner: null, name: '', until: 0, items: [] }));
  let near = -1, open = -1, hangId = null, seq = 0;
  const pending = new Map();
  const ask = (m) => new Promise((resolve) => {
    const req = ++seq;
    pending.set(req, resolve);
    net.send({ t: 'shop', ...m, req });
    setTimeout(() => { if (pending.delete(req)) resolve({ ok: false, msg: 'The block didn’t answer. Try again.' }); }, 8000);
  });
  picStore.setAsk((ids) => net.send({ t: 'shop', a: 'pics', ids }));

  // ---------- the hall ----------
  const root = new THREE.Group();
  scene.add(root);
  const card = craft('cardboard', '#c99a66'), wood = craft('wood', '#8a6446'), dark = craft('wood', '#5a3d2b');
  const cream = craft('felt', '#f7f1e3'), wallFelt = craft('felt', '#efe3cb'), wains = craft('felt', '#c98e5e');
  const pot = craft('clay', '#c9824f'), leaf = craft('felt', '#5f8a4a'), leaf2 = craft('felt', '#7aa65a');
  const X0 = UNITS[0].x0 - 0.2, X1 = UNITS[UNITS.length - 1].x1 + 0.2;
  const wallLine = (x0, z0, x1, z1, r = 0.22) => { // colliders along a wall
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4));
    for (let j = 0; j <= n; j++) colliders.push({ x: x0 + ((x1 - x0) * j) / n, z: z0 + ((z1 - z0) * j) / n, r });
  };
  const flat = (w, d, m, x, z, y = 0.03) => { const f = add(root, new THREE.PlaneGeometry(w, d), m, x, y, z, { cast: false }); f.rotation.x = -Math.PI / 2; return f; };

  // a cobble forecourt joining the south path, from the block's edge to the hall's fronts
  const cob = craft('clay', '#d9ccb4', { tile: 2.2 });
  flat(X1 - X0 + 1.2, F - 47, cob, HALL.x, (47 + F) / 2, 0.028);
  const stones = [craft('clay', '#c8b89c'), craft('clay', '#e3d7c1'), craft('clay', '#bfae92')];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 150; k++) {
    const x = X0 + rnd() * (X1 - X0), z = 47.6 + rnd() * (F - 48.4);
    const st = cyl(root, 0.26 + rnd() * 0.14, 0.3 + rnd() * 0.14, 0.05, stones[k % 3], x, 0.045, z, 7, { cast: false });
    st.rotation.y = rnd() * 3;
  }
  // the hall's name over the path, where it meets the forecourt; seen from the plaza
  for (const sx of [-1.9, 1.9]) { box(root, 0.26, 4.4, 0.26, dark, HALL.x + sx, 2.2, 49.2); colliders.push({ x: HALL.x + sx, z: 49.2, r: 0.2 }); }
  const archM = new THREE.MeshStandardMaterial({ map: label('Market Hall', { sub: 'stalls · shops · a big store', w: 640, h: 160, bg: '#f3ead8' }), roughness: 0.9 });
  add(root, new THREE.BoxGeometry(4.8, 1.2, 0.14), [card, card, card, card, archM, archM], HALL.x, 4.5, 49.2);
  for (const sx of [-1, 1]) { const t = box(root, 0.5, 0.5, 0.5, craft('felt', '#d2493f'), HALL.x + sx * 2.45, 5.0, 49.2); t.rotation.z = Math.PI / 4; }

  // floors, walls between the units, back walls
  const floorOf = { stall: craft('felt', '#d6bf98', { tile: 2.2 }), shop: craft('felt', '#cfb08a', { tile: 2.2 }), big: craft('felt', '#c7a27c', { tile: 2.2 }) };
  for (const u of UNITS) {
    flat(u.x1 - u.x0, u.z1 - F, floorOf[u.kind], u.x, (F + u.z1) / 2, 0.03);
    box(root, u.x1 - u.x0 + 0.4, LOW, 0.2, wallFelt, u.x, LOW / 2, u.z1 + 0.1); // back wall, low
    box(root, u.x1 - u.x0 + 0.42, 0.5, 0.06, wains, u.x, 0.25, u.z1 - 0.02);
    box(root, u.x1 - u.x0 + 0.5, 0.08, 0.34, dark, u.x, LOW + 0.04, u.z1 + 0.1); // a ledge
    wallLine(u.x0, u.z1 + 0.1, u.x1, u.z1 + 0.1);
    const k = KINDS[u.kind];
    if (k.back) { // the big store's partition, a doorway in the middle to the back room
      const z = F + k.back;
      for (const sx of [-1, 1]) {
        const w = (u.x1 - u.x0) / 2 - 0.8, cx = u.x + sx * (0.8 + w / 2);
        box(root, w, LOW, 0.16, wallFelt, cx, LOW / 2, z);
        box(root, w + 0.06, 0.08, 0.26, dark, cx, LOW + 0.04, z);
        wallLine(cx - w / 2, z, cx + w / 2, z);
      }
      for (const sx of [-1, 1]) box(root, 0.14, 2.4, 0.18, dark, u.x + sx * 0.86, 1.2, z); // a doorway, its felt curtain drawn aside
      box(root, 1.86, 0.18, 0.2, dark, u.x, 2.45, z);
      const cur = craft('felt', '#b8577a');
      for (const sx of [-1, 1]) box(root, 0.24, 2.15, 0.06, cur, u.x + sx * 0.66, 1.25, z - 0.1);
    }
    if (u.kind === 'stall') { // a counter across the front
      box(root, u.x1 - u.x0 - 0.5, 1.0, 0.7, card, u.x, 0.5, F + 0.55);
      box(root, u.x1 - u.x0 - 0.3, 0.08, 0.9, wood, u.x, 1.04, F + 0.55);
      wallLine(u.x0 + 0.4, F + 0.55, u.x1 - 0.4, F + 0.55, 0.4);
    }
  }
  // walls between units (as deep as the deeper of the two), and the two ends
  for (let j = 0; j <= UNITS.length; j++) {
    const a = UNITS[j - 1], b = UNITS[j];
    const x = a ? a.x1 + 0.1 : b.x0 - 0.1, d = Math.max(a?.z1 || F, b?.z1 || F) - F;
    box(root, 0.2, 2.6, d, card, x, 1.3, F + d / 2);
    box(root, 0.28, 0.1, d + 0.1, dark, x, 2.65, F + d / 2);
    wallLine(x, F + 0.2, x, F + d);
  }

  // the arcade: a post at every wall, a striped felt awning sloping out over the forecourt
  const posts = [];
  for (let j = 0; j <= UNITS.length; j++) posts.push(UNITS[j] ? UNITS[j].x0 - 0.1 : UNITS[j - 1].x1 + 0.1);
  for (const x of posts) {
    box(root, 0.22, 3.3, 0.22, dark, x, 1.65, F - 0.15);
    box(root, 0.22, 0.12, 2.1, dark, x, 3.25, F - 0.55); // a bracket out to the awning's edge
    colliders.push({ x, z: F - 0.15, r: 0.18 });
  }
  box(root, X1 - X0 + 0.4, 0.14, 0.16, dark, HALL.x, 3.32, F - 0.15);
  UNITS.forEach((u, i) => {
    const stripe = craft('felt', STRIPES[i % STRIPES.length]);
    const w = u.x1 - u.x0 + 0.2, n = Math.max(4, Math.round(w / 0.6));
    for (let k = 0; k < n; k++) {
      const aw = box(root, w / n, 0.06, 2.3, k % 2 ? cream : stripe, u.x0 - 0.1 + ((k + 0.5) * w) / n, 3.05, F - 0.85);
      aw.rotation.x = -0.32;
    }
    // a scalloped valance along the awning's edge
    for (let k = 0; k < n; k++) { const sc = cyl(root, 0.18, 0.18, 0.05, k % 2 ? stripe : cream, u.x0 - 0.1 + ((k + 0.5) * w) / n, 2.62, F - 1.98, 10); sc.rotation.x = Math.PI / 2; sc.scale.set(w / n / 0.38, 1, 1); }
  });
  // bunting strung along the front, between the posts
  const flags = ['#d2493f', '#f0c64a', '#5fb3c9', '#8cbf5a', '#e89ab4', '#f7f1e3'].map((c) => craft('felt', c));
  const flagGeo = new THREE.ConeGeometry(0.17, 0.34, 3);
  let fl = 0;
  for (let j = 0; j < posts.length - 1; j++) {
    const xa = posts[j], xb = posts[j + 1], n = Math.max(3, Math.round((xb - xa) / 0.5));
    for (let k = 1; k < n; k++) {
      const t = k / n, y = 3.55 - Math.sin(t * Math.PI) * 0.35;
      const f = add(root, flagGeo, flags[fl++ % flags.length], xa + (xb - xa) * t, y - 0.17, F - 2.05, { cast: false });
      f.rotation.x = Math.PI; f.scale.z = 0.2;
    }
    const cord = add(root, new THREE.CylinderGeometry(0.012, 0.012, xb - xa, 4), dark, (xa + xb) / 2, 3.42, F - 2.05, { cast: false });
    cord.rotation.z = Math.PI / 2;
  }
  // lanterns hanging under the awning's edge; they glow at dusk
  const lampGlow = glowing('#ffc878', '#efe2c8');
  posts.forEach((x, j) => {
    if (j === 0 || j === posts.length - 1) return;
    cyl(root, 0.008, 0.008, 0.5, dark, x, 2.45, F - 1.6, 4, { cast: false });
    cyl(root, 0.13, 0.13, 0.06, dark, x, 2.2, F - 1.6, 8);
    ball(root, 0.17, lampGlow, x, 2.02, F - 1.6, 1, { cast: false });
    cyl(root, 0.1, 0.13, 0.06, dark, x, 1.84, F - 1.6, 8);
    if (j % 2 === 0) addLamp(x, 1.9, F - 1.9, '#ffc878', 7, 'lamp');
  });
  // potted plants by the posts, and two benches on the forecourt
  posts.forEach((x, j) => {
    const z = F - 0.75, side = j === 0 ? -0.5 : j === posts.length - 1 ? 0.5 : 0;
    cyl(root, 0.26, 0.2, 0.42, pot, x + side, 0.21, z, 10);
    ball(root, 0.3, j % 2 ? leaf : leaf2, x + side, 0.62, z, 1);
    ball(root, 0.2, j % 2 ? leaf2 : leaf, x + side + 0.12, 0.86, z + 0.05, 1);
    colliders.push({ x: x + side, z, r: 0.3 });
  });
  for (const sx of [-1, 1]) { bench(root, HALL.x + sx * 8.5, 50.6, 0); colliders.push({ x: HALL.x + sx * 8.5, z: 50.6, r: 0.8 }); }
  const dyns = UNITS.map(() => { const g = new THREE.Group(); g.userData.dynamic = true; root.add(g); return g; });
  mergeStatic(root); // the hall's still parts: one mesh per material
  const stallBits = UNITS.map((u, i) => ({ dyn: dyns[i], key: '', slots: slots(u) }));

  function drawStall(i) {
    const st = stalls[i], b = stallBits[i], u = UNITS[i], k = kindOf(i);
    const key = JSON.stringify([st.owner, st.name, st.items]);
    if (key === b.key) return;
    b.key = key;
    for (const o of [...b.dyn.children]) { b.dyn.remove(o); if (o.userData.own) { o.material.map?.dispose(); o.material.dispose?.(); } }
    // a felt sign hanging under the awning, facing the plaza: the renter's name, or "for rent"
    const t = label(st.owner ? `${st.name}’s ${word(i)}` : `${k.label} · for rent`, { sub: st.owner ? 'felt pictures & things' : `${k.rent} coins · for the day`, w: 512, h: 160, bg: st.owner ? '#f3ead8' : '#e8dcc4' });
    const signM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
    const sw = Math.min(2.6, u.x1 - u.x0 - 0.6), z = F - 1.5;
    const s = add(b.dyn, new THREE.PlaneGeometry(sw, sw * 0.31), signM, u.x, 2.06, z - 0.04, { cast: false });
    s.rotation.y = Math.PI; // faces north, toward the plaza
    s.userData.own = true;
    add(b.dyn, new THREE.BoxGeometry(sw + 0.1, sw * 0.31 + 0.1, 0.05), card, u.x, 2.06, z, { cast: true });
    for (const x of [-sw / 2 + 0.15, sw / 2 - 0.15]) box(b.dyn, 0.02, 0.5, 0.02, dark, u.x + x, 2.56, z);
    st.items.forEach((id, j) => {
      const [x, y, zz, r] = b.slots[j] || b.slots[b.slots.length - 1];
      const g = new THREE.Group();
      g.position.set(x, y, zz);
      g.rotation.y = r;
      b.dyn.add(g);
      box(g, 0.92, 0.92, 0.06, wood, 0, 0, 0);
      const m = add(g, new THREE.PlaneGeometry(0.8, 0.8), plainPic(id), 0, 0, 0.035, { cast: false });
      m.userData.pic = id;
    });
  }
  const picMats = new Map();
  const plainPic = (id) => picMats.get(id) || (picMats.set(id, plain({ map: picTexture(id), roughness: 0.95 })), picMats.get(id));

  // ---------- the panel ----------
  const me = () => builder.pid;
  const mine = () => stalls.findIndex((s) => s.owner && s.owner === me());
  const blurb = { stall: 'A counter for your felt pictures.', shop: 'A small open room, about 4 × 4 m: build in it, hang pictures, show sculptures.', big: 'The big store, about 6 × 8 m with a back room: furniture, sculptures, pictures on every wall.' };
  function render() {
    if (open < 0) return;
    const st = stalls[open], own = st.owner && st.owner === me(), k = kindOf(open), u = UNITS[open];
    const until = st.until ? new Date(st.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    let h = `<button class="sx-x" data-close aria-label="Close">✕</button>`;
    if (!st.owner) {
      const have = mine();
      h += `<div class="sx-sign" style="--c:#8a6446">${k.label} · for rent</div>
        <div class="sx-sub">${blurb[u.kind]} Yours for the rest of your day, and up to ${k.pics} pictures for sale. One each.</div>`;
      if (have < 0) h += `<button class="sx-rent" data-rent>Rent this ${word(open)} · ${k.rent} coins</button>`;
      else if (RANK[UNITS[have].kind] < RANK[u.kind]) {
        h += `<div class="sx-sub">You have a ${word(have)} today. Move up: your pictures come along${kindOf(have).build ? ', what you built there is cleared' : ''}; nothing is refunded.</div>
          <button class="sx-rent" data-rent>Move up to this ${word(open)} · ${k.rent} coins</button>`;
      } else h += `<div class="sx-empty">You have a ${word(have)} today already.</div>`;
    } else {
      h += `<div class="sx-sign" style="--c:${STRIPES[open % STRIPES.length]}">${esc(st.name)}’s ${word(open)}</div>
        <div class="sx-sub">${own ? `Yours until ${until}. Draw something, give it a price, and it hangs here (up to ${k.pics}).${k.build ? ' Tap Build to furnish it: furniture, sculptures, Felt Market pieces.' : ''}` : `Felt pictures by ${esc(st.name)}. Each one sells once.`}</div>`;
      if (own && k.build) h += `<button class="sx-rent sx-build" data-build>Build in your ${word(open)}</button>`;
      h += `<div class="sx-grid">`;
      for (const id of st.items) {
        const d = picStore.get(id);
        if (!d) continue;
        h += `<div class="sx-item"><img alt="" src="${picURL(d.px)}"><b>${esc(d.title)}</b><small>by ${esc(d.name)} · ${d.price} coins</small>
          ${own ? `<button class="sx-down" data-down="${esc(id)}">Take down</button>` : `<button class="sx-buy" data-buy="${esc(id)}">Buy for ${d.price} coins</button>`}</div>`;
      }
      if (own && st.items.length < k.pics) h += `<button class="sx-draw" data-draw>＋ Draw something to sell</button>`;
      h += `</div>`;
      if (!own && !st.items.length) h += `<div class="sx-empty">Nothing on the wall yet. ${esc(st.name)} is still drawing.</div>`;
    }
    h += `<div class="sx-msg"></div>`;
    inner.innerHTML = h;
  }
  const say = (s) => { const m = inner.querySelector('.sx-msg'); if (m) m.textContent = s || ''; };
  inner.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.close !== undefined) return close();
    if (b.dataset.rent !== undefined) {
      const midnight = new Date(); midnight.setHours(24, 0, 0, 0);
      b.disabled = true;
      const r = await ask({ a: 'rent', stall: open, until: midnight.getTime() });
      b.disabled = false;
      if (!r.ok) return say(r.need ? `${r.need} more coin${r.need === 1 ? '' : 's'} for this ${word(open)}.` : r.msg);
      sound.play('emote', 'brighten');
      toast(kindOf(open).build ? `The ${word(open)} is yours for today. Build in it, and draw something to sell!` : 'The stall is yours for today. Draw something to sell!');
    }
    if (b.dataset.build !== undefined) { close(); builder.enter(); return; }
    if (b.dataset.draw !== undefined) openDrawpad((d) => ask({ a: 'stock', ...d }));
    if (b.dataset.down) { const r = await ask({ a: 'unstock', id: b.dataset.down }); if (!r.ok) say(r.msg); }
    if (b.dataset.buy) {
      const d = picStore.get(b.dataset.buy);
      b.disabled = true;
      const r = await ask({ a: 'buy', id: b.dataset.buy });
      b.disabled = false;
      if (!r.ok) return say(r.msg);
      toast(`‘${d?.title}’ is yours! Stand on your land and tap “Hang it here”.`);
    }
  };
  function show(i) {
    open = i;
    render();
    back.hidden = mat.hidden = false;
    document.body.classList.add('sx-open');
  }
  function close() {
    open = -1;
    back.hidden = mat.hidden = true;
    document.body.classList.remove('sx-open');
  }
  back.onclick = close;

  // ---------- your bought pictures: hang one where you stand ----------
  function unhung() {
    const pid = me(), w = builder.world;
    if (!pid) return null;
    const hung = new Set();
    for (const p of w.pieces.values()) if (p.pic && p.owner === pid) hung.add(p.pic);
    for (const k of wallet.owned()) if (k.startsWith('pic:') && !hung.has(k.slice(4))) return k.slice(4);
    return null;
  }
  function hangCandidate(id) {
    const h = you.heading, pos = you.root.position;
    return { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, type: 'frame', pic: id, owner: me(), color: '#a7764c',
      x: +(pos.x + Math.sin(h) * 1.8).toFixed(2), z: +(pos.z + Math.cos(h) * 1.8).toFixed(2), r: h + Math.PI };
  }
  go.onclick = async () => {
    if (hangId) {
      const p = hangCandidate(hangId);
      if (!builder.place(p)) return toast('Not here: stand on your own land, with a little room in front of you.');
      return toast(`‘${picStore.get(hangId)?.title || 'Your picture'}’ hangs here now. Move it any time in Build.`);
    }
    if (near >= 0) show(near);
  };

  // Build mode at your store: while you rent a shop or big store and stand by it, Build works there
  builder.setStoreHome?.(() => {
    const i = mine(), p = you.root.position;
    if (i < 0 || !kindOf(i).build || stalls[i].until <= Date.now()) return null;
    const u = UNITS[i];
    if (Math.hypot(p.x - u.x, p.z - (F + u.z1) / 2) > 16 && builder.myPlot()) return null; // far off: Build is for your plot
    const m = 10;
    return { x: u.x, z: (F + u.z1) / 2, bounds: { x0: u.x0 - m, x1: u.x1 + m, z0: F - m, z1: u.z1 + m } };
  });

  return {
    get active() { return open >= 0; },
    onMessage(m) {
      if (m.t === 'shops') {
        picStore.add(m.pics);
        if (m.stalls) { stalls = m.stalls; stalls.forEach((_, i) => drawStall(i)); }
        render();
      } else if (m.t === 'shopReply') {
        const f = pending.get(m.req);
        if (f) { pending.delete(m.req); f(m); }
      } else if (m.t === 'shopSold') {
        toast(m.text);
      }
    },
    update() {
      const p = you.root.position;
      let n = -1;
      if (!blocked() && open < 0) for (const u of UNITS) if (at(u, p.x, p.z)) n = u.i;
      builder.world.stores = stalls; // a shop or big store is its renter's land (src/build/rules.js)
      near = n;
      const inMine = n >= 0 && stalls[n].owner === me() && kindOf(n).build; // in your own store you can hang what you bought, too
      hangId = (n < 0 || inMine) && !blocked() && open < 0 ? unhung() : null;
      if (hangId && !canPlace(builder.world, me(), hangCandidate(hangId))) hangId = null;
      let text = '';
      if (hangId) text = `Hang ‘${picStore.get(hangId)?.title || 'your picture'}’ here`;
      else if (near >= 0) {
        const st = stalls[near];
        text = !st.owner ? `Rent this ${word(near)} · ${kindOf(near).rent} coins` : st.owner === me() ? `Your ${word(near)}` : `${st.name}’s ${word(near)} · ${st.items.length} picture${st.items.length === 1 ? '' : 's'}`;
      }
      if (go.textContent !== text) go.textContent = text;
      go.hidden = !text;
      go.classList.toggle('hang', !!hangId);
      document.body.classList.toggle('sx-near', !!text);
    },
  };
}
