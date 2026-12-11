// Player shops: a felt-and-cardboard market hall on the path south of the block, with four stalls.
// Walk up to a stall: an empty one says "Rent this stall · 20 coins" (yours for the rest of the day);
// a rented one shows its renter's felt sign and the felt drawings they sell. Buy one and it's yours to
// frame: stand on your own land and tap "Hang 'Sunset' here". The server keeps it all (server/shops.js).
import * as THREE from 'three';
import { box, add } from '../world/props.js';
import { craft, plain } from '../world/craft.js';
import { label } from '../world/textures.js';
import { canPlace } from '../build/rules.js';
import { wallet } from '../wallet.js';
import { toast } from '../panel.js';
import { sound } from '../audio/index.js';
import { HALL, SHOPS } from './pic-rules.js';
import { picStore, picTexture, picURL } from './pics.js';
import { openDrawpad } from './drawpad.js';

const W = 4.6; // one stall's width
const STALLS = [-1.5 * W - 2, -0.5 * W - 2, 0.5 * W + 2, 1.5 * W + 2].map((x, i) => ({ i, x: HALL.x + x, z: HALL.z })); // two each side of the path
const NEAR = 3.2; // from a stall's front, to see its button
const STRIPES = ['#d2493f', '#3f7d4f', '#3b5b92', '#e0a43c'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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

  let stalls = STALLS.map(() => ({ owner: null, name: '', until: 0, items: [] }));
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
  const card = craft('cardboard', '#c99a66'), wood = craft('wood', '#8a6446');
  const path = craft('felt', '#ddc6a2', { tile: 2.2 });
  // the stalls face south, two each side of the path, which runs between them to the walk in front
  const pathLen = HALL.z + 4 - 47;
  const pm = add(root, new THREE.PlaneGeometry(2.6, pathLen), path, HALL.x, 0.035, 47 + pathLen / 2, { cast: false });
  pm.rotation.x = -Math.PI / 2;
  const span = Math.abs(STALLS[0].x - HALL.x) * 2 + W + 1;
  const walk = add(root, new THREE.PlaneGeometry(span, 4.6), path, HALL.x, 0.03, HALL.z + 2.6, { cast: false });
  walk.rotation.x = -Math.PI / 2;
  const hallFloor = add(root, new THREE.PlaneGeometry(span, 6), craft('felt', '#cdb48e', { tile: 2.2 }), HALL.x, 0.025, HALL.z - 0.8, { cast: false });
  hallFloor.rotation.x = -Math.PI / 2;
  // an arch over the path with the hall's name on it
  for (const sx of [-1.7, 1.7]) { box(root, 0.24, 4.2, 0.24, wood, HALL.x + sx, 2.1, HALL.z - 0.5); colliders.push({ x: HALL.x + sx, z: HALL.z - 0.5, r: 0.2 }); }
  const archSign = add(root, new THREE.BoxGeometry(4.4, 1.1, 0.14), [card, card, card, card, new THREE.MeshStandardMaterial({ map: label('Market Hall', { sub: 'stalls to rent · things people made', w: 640, h: 160 }), roughness: 0.9 }), card], HALL.x, 4.3, HALL.z - 0.5);
  archSign.castShadow = true;
  const stallBits = STALLS.map((s) => {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.rotation.y = Math.PI; // built facing -z, turned to face south
    root.add(g);
    // a counter in front, a board at the back for pictures under a felt hood in the stall's own stripe
    box(g, W - 0.8, 1.0, 0.8, card, 0, 0.5, -0.2);
    box(g, W - 0.6, 0.08, 1.0, wood, 0, 1.04, -0.2);
    box(g, W - 0.2, 3.3, 0.14, craft('felt', '#e8dcc4'), 0, 1.65, 2.95);
    for (const sx of [-1, 1]) {
      box(g, 0.16, 3.5, 0.16, wood, sx * (W / 2 - 0.15), 1.75, 2.85);
      box(g, 0.14, 2.2, 3.6, card, sx * (W / 2 - 0.1), 1.1, 1.1); // cardboard side walls
    }
    const stripe = craft('felt', STRIPES[s.i % STRIPES.length]), cream = craft('felt', '#f7f1e3');
    for (let k = 0; k < 6; k++) {
      const aw = box(g, (W - 0.2) / 6, 0.07, 1.5, k % 2 ? cream : stripe, -(W - 0.2) / 2 + ((k + 0.5) * (W - 0.2)) / 6, 3.3, 2.25);
      aw.rotation.x = 0.3;
    }
    for (const x of [-(W - 0.8) / 2 + 0.5, 0, (W - 0.8) / 2 - 0.5]) colliders.push({ x: s.x - x, z: s.z + 0.2, r: 0.55 });
    for (const sx of [-1, 1]) for (const z of [-0.5, -1.6, -2.7]) colliders.push({ x: s.x + sx * (W / 2 - 0.1), z: s.z + z, r: 0.3 });
    colliders.push({ x: s.x, z: s.z - 2.95, r: 0.4 }, { x: s.x - 1.2, z: s.z - 2.95, r: 0.4 }, { x: s.x + 1.2, z: s.z - 2.95, r: 0.4 });
    const dyn = new THREE.Group(); // the sign and the pictures: redrawn when the stall changes
    g.add(dyn);
    return { g, dyn, key: '' };
  });

  function drawStall(i) {
    const st = stalls[i], b = stallBits[i];
    const key = JSON.stringify([st.owner, st.name, st.items]);
    if (key === b.key) return;
    b.key = key;
    for (const o of [...b.dyn.children]) { b.dyn.remove(o); if (o.userData.own) { o.material.map?.dispose(); o.material.dispose?.(); } }
    const t = label(st.owner ? `${st.name}’s stall` : 'For rent', { sub: st.owner ? 'felt pictures' : `${SHOPS.rent} coins · for the day`, w: 512, h: 160, bg: st.owner ? '#f3ead8' : '#e8dcc4' });
    const signM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
    const s = add(b.dyn, new THREE.PlaneGeometry(2.6, 0.8), signM, 0, 2.5, -0.65, { cast: false });
    s.rotation.y = Math.PI; // faces the path (north, -z)
    s.userData.own = true;
    add(b.dyn, new THREE.BoxGeometry(2.7, 0.9, 0.06), card, 0, 2.5, -0.6, { cast: true });
    for (const x of [-1.2, 1.2]) box(b.dyn, 0.06, 1.5, 0.06, wood, x, 1.8, -0.55);
    st.items.forEach((id, k) => {
      const x = -((st.items.length - 1) * 1.05) / 2 + k * 1.05;
      box(b.dyn, 0.92, 0.92, 0.06, wood, x, 2.0, 2.8);
      const m = add(b.dyn, new THREE.PlaneGeometry(0.8, 0.8), plainPic(id), x, 2.0, 2.76, { cast: false });
      m.rotation.y = Math.PI;
    });
  }
  const picMats = new Map();
  const plainPic = (id) => picMats.get(id) || (picMats.set(id, plain({ map: picTexture(id), roughness: 0.95 })), picMats.get(id));

  // ---------- the panel ----------
  const me = () => builder.pid;
  const mine = () => stalls.findIndex((s) => s.owner && s.owner === me());
  function render() {
    if (open < 0) return;
    const st = stalls[open], own = st.owner && st.owner === me();
    const until = st.until ? new Date(st.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    let h = `<button class="sx-x" data-close aria-label="Close">✕</button>`;
    if (!st.owner) {
      h += `<div class="sx-sign" style="--c:#8a6446">Stall ${open + 1} · for rent</div>
        <div class="sx-sub">Rent it for the rest of your day and sell felt pictures you draw. One stall each.</div>
        <button class="sx-rent" data-rent>Rent this stall · ${SHOPS.rent} coins</button>`;
    } else {
      h += `<div class="sx-sign" style="--c:${STRIPES[open % STRIPES.length]}">${esc(st.name)}’s stall</div>
        <div class="sx-sub">${own ? `Yours until ${until}. Draw something, give it a price, and it hangs here.` : `Felt pictures by ${esc(st.name)}. Each one sells once.`}</div><div class="sx-grid">`;
      for (const id of st.items) {
        const d = picStore.get(id);
        if (!d) continue;
        h += `<div class="sx-item"><img alt="" src="${picURL(d.px)}"><b>${esc(d.title)}</b><small>by ${esc(d.name)} · ${d.price} coins</small>
          ${own ? `<button class="sx-down" data-down="${esc(id)}">Take down</button>` : `<button class="sx-buy" data-buy="${esc(id)}">Buy for ${d.price} coins</button>`}</div>`;
      }
      if (own && st.items.length < SHOPS.perStall) h += `<button class="sx-draw" data-draw>＋ Draw something to sell</button>`;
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
      if (!r.ok) return say(r.msg);
      sound.play('emote', 'brighten');
      toast('The stall is yours for today. Draw something to sell!');
    }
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
      if (!blocked() && open < 0) for (const s of STALLS) if (Math.hypot(p.x - s.x, p.z - (s.z + 2.4)) < NEAR) n = s.i;
      near = n;
      hangId = n < 0 && !blocked() && open < 0 ? unhung() : null;
      if (hangId && !canPlace(builder.world, me(), hangCandidate(hangId))) hangId = null;
      let text = '';
      if (near >= 0) {
        const st = stalls[near];
        text = !st.owner ? `Rent this stall · ${SHOPS.rent} coins` : st.owner === me() ? 'Your stall' : `${st.name}’s stall · ${st.items.length} picture${st.items.length === 1 ? '' : 's'}`;
      } else if (hangId) text = `Hang ‘${picStore.get(hangId)?.title || 'your picture'}’ here`;
      if (go.textContent !== text) go.textContent = text;
      go.hidden = !text;
      go.classList.toggle('hang', !!hangId);
      document.body.classList.toggle('sx-near', !!text);
    },
  };
}
