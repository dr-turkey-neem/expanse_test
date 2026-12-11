// The catalog on screen and in the world: the posters in The Catalog's window (the plaza shop),
// the cards they open, the whole catalog as a sheet, a shelf's picks for whoever walks up to it,
// the owner's picker, and the frame the small in-page games play in.
//
// Walking up to the shop or to a shelf shows one button. A poster opens its card (cover, title,
// maker, blurb, Play); Play opens a link in a new tab, walks you to a place in the block, or
// starts a small game right here. The list itself is src/places/experiences.js.
import * as THREE from 'three';
import { EXPERIENCES, BY_ID, PICKS_MAX, howItOpens } from './experiences.js';
import { coverURL } from './covers.js';
import { coverMaterial } from './cover-mat.js';
import { PIECES } from '../build/catalog.js';
import { MOVE } from '../config.js';
import { sound } from '../audio/index.js';

const GAMES = { stack: () => import('./play/stack.js'), pond: () => import('./play/pond.js') };

const NEAR = { shop: 4.6, shelf: 2.7 }; // walk this close to see the button
const POSTER = { w: 1.0, h: 1.0 * (4 / 3), y: 1.35, z: -0.92, xs: [-1.65, -0.55, 0.55, 1.65] };
const RACK = { z: 3.4, w: 4.6, lean: 0.62 }; // the poster rack out front: how far out, how wide, how far the posters lean back

const CSS = `
#cx{position:fixed;inset:0;pointer-events:none;z-index:7;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#cx [hidden]{display:none!important}
#cx button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;color:inherit}
.cx-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;white-space:nowrap;
  background:#2f7d6d;color:#fbf1dc!important;border:0;border-radius:26px;padding:12px 26px;font-weight:700!important;font-size:16px!important;letter-spacing:.01em;
  box-shadow:0 4px 16px #0003;outline:1.5px dashed #f4ead299;outline-offset:-6px;animation:cx-in .35s cubic-bezier(.2,.9,.3,1.3)}
.cx-go:active{transform:translateX(-50%) scale(.96)}
.cx-note{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 56px);max-width:calc(100% - 32px);
  background:#fbf3e0f0;border-radius:18px;padding:8px 16px;font-size:14px;font-weight:600;text-align:center;box-shadow:0 2px 10px #0002;animation:cx-in .3s ease-out}
body.cx-near .bx-main,body.cx-near .bx-buy,body.cx-near .fx-go,body.cx-near .ld-hint{display:none!important}
body.cx-open #hud,body.cx-open #bx,body.cx-open #ld,body.cx-open #fx{visibility:hidden}
.cx-back{position:absolute;inset:0;pointer-events:auto;background:#2b223355;backdrop-filter:blur(2px);animation:cx-fade .25s ease-out}
.cx-card{position:absolute;left:50%;top:50%;width:min(560px,calc(100% - 28px));max-height:calc(100% - 28px);overflow:auto;pointer-events:auto;box-sizing:border-box;
  transform:translate(-50%,-50%);background:#f6ecd6;border-radius:22px;padding:18px;display:flex;gap:18px;align-items:stretch;
  box-shadow:0 14px 50px #0005;outline:1.5px dashed #b59a72;outline-offset:-8px;animation:cx-pop .46s cubic-bezier(.2,1.5,.4,1)}
.cx-card img{width:200px;aspect-ratio:3/4;border-radius:12px;box-shadow:0 4px 14px #0003;transform:rotate(-1.5deg);flex:none;align-self:center}
.cx-body{display:flex;flex-direction:column;min-width:0;flex:1;padding:4px 2px}
.cx-body h2{margin:0;font:600 26px/1.1 Georgia,serif;color:#2b2233}
.cx-by{font-size:13px;font-weight:650;color:#8a6f5a;margin:4px 0 10px}
.cx-blurb{margin:0 0 12px;font:16.5px/1.45 Georgia,serif}
.cx-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:auto;padding-bottom:14px}
.cx-tags span{font-size:12px;font-weight:650;background:#fffaf0;border-radius:12px;padding:3px 10px;color:#5c4a3a;box-shadow:inset 0 0 0 1px #0000000f}
.cx-play{display:flex;flex-direction:column;align-items:center;gap:6px}
.cx-play button{width:100%;background:#2f7d6d;color:#fbf1dc!important;border:0;border-radius:24px;padding:12px 20px;font-weight:750!important;font-size:17px!important;
  outline:1.5px dashed #f4ead299;outline-offset:-6px;box-shadow:0 3px 10px #0002;transition:transform .12s}
.cx-play button:active{transform:scale(.97)}
.cx-play button:disabled{background:#cbbfa6;color:#5c4a3a!important;outline-color:#fff8;cursor:default;box-shadow:none}
.cx-play small{font-size:12.5px;font-weight:600;color:#7a6550;text-align:center}
.cx-x{position:absolute;right:12px;top:10px;width:34px;height:34px;border-radius:50%;border:0;background:#fffaf0;font-size:20px!important;line-height:1;color:#5c4a3a;box-shadow:0 1px 4px #0002;z-index:1}
.cx-sheet{position:absolute;left:50%;top:50%;width:min(720px,calc(100% - 28px));max-height:calc(100% - 40px);overflow:auto;pointer-events:auto;box-sizing:border-box;
  transform:translate(-50%,-50%);background:#f6ecd6;border-radius:22px;padding:20px 20px 18px;box-shadow:0 14px 50px #0005;outline:1.5px dashed #b59a72;outline-offset:-8px;
  animation:cx-pop .42s cubic-bezier(.2,1.4,.4,1)}
.cx-sheet h2{margin:0 40px 2px 4px;font:600 26px/1.15 Georgia,serif}
.cx-sub{margin:0 4px 14px;color:#7a6550;font-size:14px;font-weight:550}
.cx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,170px));justify-content:center;gap:14px}
.cx-p{position:relative;border:0;padding:0;background:none;display:flex;flex-direction:column;gap:6px;align-items:stretch;text-align:center;transition:transform .15s}
.cx-p img{width:100%;aspect-ratio:3/4;border-radius:10px;box-shadow:0 3px 10px #0003;transition:transform .18s,box-shadow .18s}
.cx-p:hover img{transform:translateY(-3px) rotate(-1deg);box-shadow:0 8px 18px #0003}
.cx-p:active{transform:scale(.97)}
.cx-p small{font-size:12px;font-weight:650;color:#7a6550}
.cx-p .ck{position:absolute;right:-6px;top:-6px;width:30px;height:30px;border-radius:50%;background:#fffaf0;box-shadow:0 1px 4px #0003;display:grid;place-items:center;font-size:16px;font-weight:800;color:#c9bfa8;z-index:1}
.cx-p[aria-pressed=true] img{outline:4px solid #2f7d6d;outline-offset:2px}
.cx-p[aria-pressed=true] .ck{background:#2f7d6d;color:#fff}
.cx-p.off{opacity:.45}
.cx-foot{display:flex;align-items:center;gap:10px;margin-top:16px}
.cx-foot span{flex:1;font-size:13px;font-weight:600;color:#7a6550}
.cx-btn{background:#2f7d6d;color:#fbf1dc!important;border:0;border-radius:22px;padding:10px 22px;font-weight:700!important;outline:1.5px dashed #f4ead299;outline-offset:-5px}
.cx-btn.soft{background:#fffaf0;color:#2f5f52!important;outline:0;box-shadow:inset 0 0 0 1.5px #2f7d6d55}
.cx-empty{padding:28px 10px;text-align:center;color:#7a6550;font:italic 17px/1.4 Georgia,serif}
.cx-game{position:absolute;inset:0;pointer-events:auto;background:#e9dcc2;animation:cx-fade .3s ease-out;display:flex;flex-direction:column}
.cx-gtop{display:flex;align-items:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) 14px 8px;font:600 19px/1.2 Georgia,serif}
.cx-gtop b{flex:1;font-weight:600}
.cx-gtop .cx-btn{font:700 14px/1 system-ui,sans-serif;padding:9px 16px}
.cx-stage{position:relative;flex:1;min-height:0}
.cx-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block}
.cx-end{position:absolute;left:50%;top:14px;width:min(340px,calc(100% - 40px));transform:translateX(-50%);background:#f6ecd6f7;border-radius:22px;padding:20px 20px 16px;text-align:center;
  box-shadow:0 14px 40px #0004;outline:1.5px dashed #b59a72;outline-offset:-8px;animation:cx-drop .45s cubic-bezier(.2,1.5,.4,1)}
@keyframes cx-drop{0%{opacity:0;transform:translateX(-50%) translateY(-24px) scale(.8)}60%{opacity:1}100%{transform:translateX(-50%)}}
.cx-end h3{margin:0;font:600 18px/1.2 Georgia,serif;color:#7a6550}
.cx-end .big{font:700 52px/1.05 Georgia,serif;color:#2b2233;margin:2px 0}
.cx-end .won{font-weight:700;color:#8a5f12;min-height:1.3em;font-size:14px}
.cx-end ol{list-style:none;margin:12px 0 14px;padding:10px 14px;background:#fffaf0;border-radius:14px;text-align:left;font-size:14px}
.cx-end li{display:flex;gap:8px;padding:2px 0}
.cx-end li b{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cx-end li.me{color:#2f7d6d;font-weight:700}
.cx-end li i{font-style:normal;color:#b59a72;width:1.2em}
.cx-end .row{display:flex;gap:8px;justify-content:center}
.cx-toast{position:absolute;left:50%;top:max(60px,calc(env(safe-area-inset-top) + 56px));transform:translateX(-50%);max-width:calc(100% - 32px);background:#2b2233ee;color:#fbf1dc;
  border-radius:20px;padding:9px 18px;font-weight:600;font-size:14px;text-align:center;animation:cx-in .35s cubic-bezier(.2,.9,.3,1.3)}
@keyframes cx-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@keyframes cx-pop{0%{opacity:0;transform:translate(-50%,-50%) scale(.62) rotate(-2deg)}60%{opacity:1}100%{transform:translate(-50%,-50%) scale(1)}}
@keyframes cx-fade{from{opacity:0}}
@media (max-width:640px){
  .cx-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)}
  .cx-note{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 100px)}
  .cx-card{flex-direction:column;gap:10px;padding:16px;top:auto;bottom:max(12px,env(safe-area-inset-bottom));transform:translate(-50%,0);animation-name:cx-up}
  .cx-card img{width:150px}
  .cx-body h2{font-size:22px;text-align:center}
  .cx-by{text-align:center;margin-bottom:8px}
  .cx-blurb{font-size:15.5px}
  .cx-tags{justify-content:center;padding-bottom:12px}
  .cx-sheet{padding:16px 14px 14px;top:auto;bottom:max(10px,env(safe-area-inset-bottom));transform:translate(-50%,0);animation-name:cx-up;max-height:calc(100% - 70px)}
  .cx-sheet h2{font-size:22px}
  .cx-grid{grid-template-columns:repeat(2,1fr);gap:12px}
}
@keyframes cx-up{0%{opacity:0;transform:translate(-50%,40px) scale(.9)}60%{opacity:1}100%{transform:translate(-50%,0) scale(1)}}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tagOf = (x) => {
  const o = x.opens || {};
  if ('url' in o) return o.url ? 'Opens in a new tab' : 'Coming soon';
  if (o.place) return 'In the plaza';
  return 'Play here';
};

let instance = null;
/** For the build tools: lets the owner pick what a shelf shows. `done(picks)` gets the new list. */
export function choosePicks(piece, done) { instance?.choose(piece, done); }

/**
 * `shop` is the plaza shop's group (src/world/block.js); `tent` the fortune tent's. `builder` gives the
 * world (shelves and who owns them), your player id and `setPicks(id, picks)`.
 */
export function createCatalog({ scene, camera, renderer, net, you, me, builder, fortune, shop, tent, colliders = [] }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'cx';
  el.innerHTML = `<button class="cx-go" hidden></button><div class="cx-note" hidden></div><div class="cx-layer"></div><div class="cx-toast" hidden></div>`;
  document.body.append(el);
  const go = el.querySelector('.cx-go'), note = el.querySelector('.cx-note'), layer = el.querySelector('.cx-layer'), toastEl = el.querySelector('.cx-toast');

  // ---------- the posters: on the shop's back wall, and on a rack out front you can see from above ----------
  const window3d = new THREE.Group();
  shop.getWorldPosition(window3d.position);
  window3d.rotation.y = shop.rotation.y;
  scene.add(window3d);
  const shopFront = window3d.localToWorld(new THREE.Vector3(0, 0, RACK.z + 1.2));
  const cardboard = new THREE.MeshStandardMaterial({ color: '#efe2c4', roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: '#a7764c', roughness: 0.85 });
  const pins = ['#c8564b', '#e0a43c', '#2f7d6d', '#3b5b92'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }));
  const posterGeo = new THREE.PlaneGeometry(POSTER.w, POSTER.h), backGeo = new THREE.BoxGeometry(POSTER.w + 0.06, POSTER.h + 0.06, 0.03), pinGeo = new THREE.SphereGeometry(0.035, 12, 8);
  const posters = [];
  function hang(parent, x, i, pos, tilt) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.set(tilt, 0, (i % 2 ? 1 : -1) * 0.025); // leaning back, a little crooked
    const face = new THREE.Mesh(posterGeo, coverMaterial(x));
    face.position.z = 0.017;
    face.receiveShadow = true;
    face.userData.id = x.id;
    const back = new THREE.Mesh(backGeo, cardboard);
    back.castShadow = true;
    const pin = new THREE.Mesh(pinGeo, pins[i % 4]);
    pin.position.set(0, POSTER.h / 2 - 0.06, 0.04);
    g.add(back, face, pin);
    parent.add(g);
    posters.push({ g, face, x });
  }
  const rack = new THREE.Group();
  rack.position.z = RACK.z;
  window3d.add(rack);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(RACK.w, 0.12, 0.6), wood);
  plank.position.y = 0.2;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(RACK.w, 0.08, 0.08), wood);
  rail.position.set(0, 0.95, -0.42);
  for (const m of [plank, rail]) { m.castShadow = m.receiveShadow = true; rack.add(m); }
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), wood);
    leg.position.set((sx * RACK.w) / 2 - sx * 0.08, 0.5, -0.42);
    leg.castShadow = true;
    rack.add(leg);
  }
  EXPERIENCES.slice(0, POSTER.xs.length).forEach((x, i) => {
    hang(window3d, x, i, new THREE.Vector3(POSTER.xs[i], POSTER.y, POSTER.z), -0.08);
    hang(rack, x, i, new THREE.Vector3(POSTER.xs[i], 0.26 + (POSTER.h / 2) * Math.cos(RACK.lean), -0.02 - (POSTER.h / 2) * Math.sin(RACK.lean)), -RACK.lean);
  });
  // the rack stands in the way like anything else
  for (const k of [-1.4, 0, 1.4]) { const c = window3d.localToWorld(new THREE.Vector3(k, 0, RACK.z - 0.2)); colliders.push({ x: c.x, z: c.z, r: 0.75 }); }

  // ---------- what's open ----------
  let open = null; // 'card' · 'sheet' · 'game'
  let game = null; // { x, mod, inst, ended }
  const boards = new Map(); // game → top five
  const setOpen = (k) => {
    open = k;
    document.body.classList.toggle('cx-open', !!k);
  };
  function close() {
    if (game) { game.inst?.stop?.(); game = null; }
    layer.innerHTML = '';
    setOpen(null);
  }
  function show(html, kind) {
    layer.innerHTML = html;
    setOpen(kind);
    const back = layer.querySelector('.cx-back');
    if (back) back.onclick = close;
    for (const b of layer.querySelectorAll('.cx-x')) b.onclick = close;
  }

  // ---------- a card ----------
  let backTo = null; // a sheet to return to when a card from it closes
  function card(x, from = null) {
    sound.play('pop');
    backTo = from;
    const soon = 'url' in (x.opens || {}) && !x.opens.url;
    const tags = [x.minutes ? `${x.minutes === 1 ? 'a minute' : `about ${x.minutes} minutes`}` : '', x.with === 'together' ? 'nice with a friend' : ''].filter(Boolean);
    show(`<div class="cx-back"></div>
      <div class="cx-card" role="dialog" aria-label="${esc(x.title)}">
        <button class="cx-x" aria-label="Close">×</button>
        <img src="${coverURL(x)}" alt="">
        <div class="cx-body">
          <h2>${esc(x.title)}</h2>
          <div class="cx-by">by ${esc(x.maker)}</div>
          <p class="cx-blurb">${esc(x.blurb)}</p>
          <div class="cx-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
          <div class="cx-play"><button ${soon ? 'disabled' : ''}>${soon ? 'Coming soon' : x.opens.place ? 'Take me there' : 'Play'}</button><small>${esc(soon ? 'Not on the block yet. Soon!' : howItOpens(x))}</small></div>
        </div>
      </div>`, 'card');
    if (from) {
      const back = layer.querySelector('.cx-back'), x2 = layer.querySelector('.cx-x');
      back.onclick = x2.onclick = () => sheet(from);
    }
    layer.querySelector('.cx-play button').onclick = () => play(x);
  }

  // ---------- the whole catalog, or a shelf's picks ----------
  function sheet(what) {
    sound.play('pop', true);
    const list = what.picks ? what.picks.map((id) => BY_ID[id]).filter(Boolean) : EXPERIENCES;
    const mine = what.piece && what.piece.owner === builder.pid;
    show(`<div class="cx-back"></div>
      <div class="cx-sheet" role="dialog" aria-label="${esc(what.title)}">
        <button class="cx-x" aria-label="Close">×</button>
        <h2>${esc(what.title)}</h2>
        <p class="cx-sub">${esc(what.sub)}</p>
        ${list.length ? `<div class="cx-grid">${list.map((x) => `<button class="cx-p" data-id="${x.id}"><img src="${coverURL(x)}" alt="${esc(x.title)}"><small>${esc(tagOf(x))}</small></button>`).join('')}</div>`
          : `<div class="cx-empty">${mine ? 'Nothing on your shelf yet.' : 'Nothing here yet.'}</div>`}
        ${mine ? '<div class="cx-foot"><span>Your shelf, for visitors to play from.</span><button class="cx-btn soft cx-change">Change picks</button></div>' : ''}
      </div>`, 'sheet');
    for (const b of layer.querySelectorAll('.cx-p')) b.onclick = () => card(BY_ID[b.dataset.id], what);
    const ch = layer.querySelector('.cx-change');
    if (ch) ch.onclick = () => choose(what.piece, (picks) => { builder.setPicks(what.piece.id, picks); sheet({ ...what, picks }); });
  }

  // ---------- the owner picks ----------
  function choose(piece, done) {
    let picks = [...(piece.picks || [])];
    const label = PIECES[piece.type]?.label?.toLowerCase() || 'shelf';
    show(`<div class="cx-back"></div>
      <div class="cx-sheet" role="dialog" aria-label="Pick experiences">
        <button class="cx-x" aria-label="Close">×</button>
        <h2>What's on your ${esc(label)}?</h2>
        <p class="cx-sub">Pick up to ${PICKS_MAX} from the catalog. Visitors can play them from here.</p>
        <div class="cx-grid">${EXPERIENCES.map((x) => `<button class="cx-p" data-id="${x.id}"><span class="ck">✓</span><img src="${coverURL(x)}" alt="${esc(x.title)}"><small>${esc(x.title)}</small></button>`).join('')}</div>
        <div class="cx-foot"><span class="cx-count"></span><button class="cx-btn cx-done">Done</button></div>
      </div>`, 'sheet');
    const count = layer.querySelector('.cx-count');
    const paint = () => {
      for (const b of layer.querySelectorAll('.cx-p')) {
        const on = picks.includes(b.dataset.id);
        b.setAttribute('aria-pressed', on);
        b.classList.toggle('off', !on && picks.length >= PICKS_MAX);
      }
      count.textContent = picks.length ? `${picks.length} of ${PICKS_MAX} picked` : 'Nothing picked yet';
    };
    for (const b of layer.querySelectorAll('.cx-p')) b.onclick = () => {
      const id = b.dataset.id;
      if (picks.includes(id)) picks = picks.filter((k) => k !== id);
      else if (picks.length < PICKS_MAX) picks.push(id);
      paint();
    };
    layer.querySelector('.cx-done').onclick = () => { close(); done(picks); };
    paint();
  }

  // ---------- Play ----------
  const places = {
    // in front of the fortune teller's table, close enough for its button
    fortune: () => { const v = new THREE.Vector3(); tent.getWorldPosition(v); return v.add(new THREE.Vector3(Math.sin(tent.rotation.y), 0, Math.cos(tent.rotation.y)).multiplyScalar(5.9)); },
  };
  function play(x) {
    const o = x.opens || {};
    if ('url' in o) {
      if (!o.url) return;
      window.open(o.url, '_blank', 'noopener');
      return close();
    }
    if (o.place) {
      close();
      const spot = places[o.place]?.();
      if (!spot) return;
      you.target = spot;
      you.maxSpeed = spot.distanceTo(you.root.position) > MOVE.jogIfFartherThan ? MOVE.jog : MOVE.walk;
      toast(`Off to ${x.title.replace(/^The /, 'the ')}…`, 2.2);
      return;
    }
    if (o.play && GAMES[o.play]) startGame(x);
  }

  async function startGame(x) {
    const key = x.opens.play;
    show(`<div class="cx-game" role="dialog" aria-label="${esc(x.title)}">
        <div class="cx-gtop"><b>${esc(x.title)}</b><button class="cx-btn soft cx-quit">Back to the block</button></div>
        <div class="cx-stage"></div>
      </div>`, 'game');
    const stage = layer.querySelector('.cx-stage');
    layer.querySelector('.cx-quit').onclick = close;
    net.send({ t: 'play', a: 'board', game: key });
    const g = (game = { x, key, inst: null, ended: false });
    const mod = await GAMES[key]();
    if (game !== g) return; // closed while loading
    g.inst = mod.start(stage, {
      name: () => me.name,
      color: () => me.color,
      top: () => boards.get(key) || [],
      end: (n) => ended(g, n),
    });
  }

  function ended(g, n) {
    if (game !== g || g.ended) return;
    g.ended = true;
    g.score = n;
    net.send({ t: 'play', a: 'score', game: g.key, n });
    const stage = layer.querySelector('.cx-stage');
    const box = document.createElement('div');
    box.className = 'cx-end';
    stage.append(box);
    g.box = box;
    renderEnd(g);
    setTimeout(() => box.querySelector('.cx-again')?.focus(), 50);
  }
  function renderEnd(g) {
    if (!g.box) return;
    const top = boards.get(g.key) || [];
    const unit = g.key === 'stack' ? (g.score === 1 ? 'slab' : 'slabs') : g.score === 1 ? 'fish' : 'fish';
    const best = top[0];
    g.box.innerHTML = `<h3>${g.key === 'stack' ? 'Your stack' : 'Your basket'}</h3>
      <div class="big">${g.score}</div><div>${unit}</div>
      <div class="won">${[best && g.score > 0 && g.score >= best.n && best.name === me.name ? "The block's best!" : '', g.won].filter(Boolean).join(' · ')}</div>
      <ol>${top.length ? top.map((e, i) => `<li class="${e.name === me.name && e.n === g.score ? 'me' : ''}"><i>${i + 1}</i><b>${esc(e.name)}</b>${e.n}</li>`).join('') : '<li><b>No one yet. You could be first.</b></li>'}</ol>
      <div class="row"><button class="cx-btn cx-again">Play again</button><button class="cx-btn soft cx-leave">Done</button></div>`;
    g.box.querySelector('.cx-again').onclick = () => { g.box.remove(); g.box = null; g.ended = false; g.won = ''; g.inst?.restart(); };
    g.box.querySelector('.cx-leave').onclick = close;
  }

  // ---------- messages ----------
  function onMessage(m) {
    if (m.t !== 'play' || !GAMES[m.game]) return;
    if (m.a === 'board' || m.a === 'best') boards.set(m.game, m.top || []);
    if (m.a === 'best' && m.first && m.name !== me.name) {
      const x = BY_ID[m.game];
      toast(`${m.name} set the block's best in ${x.title}: ${m.n}!`, 4);
    }
    if (m.a === 'paid' && game?.key === m.game) game.won = `+${m.n} coins for playing`;
    if (game?.key === m.game) renderEnd(game);
  }

  let toastUntil = 0;
  function toast(text, secs = 3) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.style.animation = 'none';
    void toastEl.offsetWidth;
    toastEl.style.animation = '';
    toastUntil = performance.now() + secs * 1000;
  }

  // ---------- walking up ----------
  let goKey = '', goAct = null;
  go.onclick = () => goAct?.();
  function nearestShelf() {
    const w = builder.world;
    let best = null, bd = NEAR.shelf;
    for (const p of w.pieces.values()) {
      if (!PIECES[p.type]?.picks || p.lv) continue;
      const d = Math.hypot(p.x - you.root.position.x, p.z - you.root.position.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function ownerName(pid) {
    for (const pl of Object.values(builder.world.plots)) if (pl.owner === pid && pl.name) return pl.name;
    if (/^nb-[a-z]+$/.test(pid)) return pid[3].toUpperCase() + pid.slice(4); // an agent neighbor's shelf (server/neighbor-folk.js)
    return null;
  }
  function shelfView(p) {
    const mine = p.owner === builder.pid;
    const who = mine ? null : ownerName(p.owner);
    return {
      piece: p,
      picks: p.picks || [],
      title: mine ? 'Your picks' : who ? `${who}'s picks` : 'Picks from this shelf',
      sub: mine ? 'What your visitors find on your shelf.' : who ? `A few things ${who} likes. Tap one to play.` : 'Tap one to play.',
    };
  }

  function update(dt, t) {
    if (toastEl.hidden === false && performance.now() > toastUntil) toastEl.hidden = true;
    const busy = builder.active || fortune.active || !!open;
    let key = 'none', label = '', act = null, msg = '';
    if (!busy) {
      const ds = Math.hypot(shopFront.x - you.root.position.x, shopFront.z - you.root.position.z);
      if (ds < NEAR.shop) {
        key = 'shop'; label = 'Browse the catalog';
        act = () => sheet({ title: 'The Catalog', sub: 'A few good things, picked for this block. Tap a poster to see it.' });
      } else {
        const p = nearestShelf();
        if (p) {
          const v = shelfView(p);
          const mine = p.owner === builder.pid;
          if (v.picks.length || mine) {
            key = `shelf:${p.id}:${v.picks.join(',')}`;
            label = mine ? (v.picks.length ? 'Your picks' : 'Pick what your shelf shows') : `See ${v.title}`;
            act = () => (mine && !v.picks.length ? choose(p, (picks) => { builder.setPicks(p.id, picks); sheet({ ...shelfView(p), picks }); }) : sheet(shelfView(builder.world.pieces.get(p.id) || p)));
          } else { key = `empty:${p.id}`; msg = `${v.title.replace(/'s picks$/, '')} hasn't picked anything yet.`.replace(/^Picks from this shelf hasn't/, "This shelf hasn't"); }
        }
      }
    }
    if (key !== goKey) {
      goKey = key;
      go.textContent = label;
      go.hidden = !label;
      note.hidden = !msg;
      note.textContent = msg;
      document.body.classList.toggle('cx-near', key !== 'none');
    }
    goAct = act;
    // the posters breathe a little when you're close enough to tap them
    const nearShop = Math.hypot(shopFront.x - you.root.position.x, shopFront.z - you.root.position.z) < 16;
    posters.forEach((p, i) => p.g.scale.setScalar(nearShop && !busy ? 1 + Math.sin(t * 2.2 + (i % 4) * 1.7) * 0.015 : 1));
  }

  // ---------- tapping a poster in the window ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** Main calls this on a quick tap before walking: true if a poster took it. */
  function tap(e) {
    if (open || builder.active || fortune.active) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(posters.map((p) => p.face), false)[0];
    if (!hit || hit.distance > 60) return false;
    card(BY_ID[hit.object.userData.id]);
    return true;
  }

  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return;
    if (open === 'card' && backTo) sheet(backTo);
    else close();
  });

  const api = {
    update,
    onMessage,
    tap,
    choose,
    card: (id) => BY_ID[id] && card(BY_ID[id]),
    browse: () => sheet({ title: 'The Catalog', sub: 'A few good things, picked for this block. Tap a poster to see it.' }),
    play: (id) => BY_ID[id] && play(BY_ID[id]),
    close,
    get active() { return !!open; },
    get game() { return game?.inst; }, // for testing
  };
  instance = api;
  if (import.meta.env.DEV) window.catalog = api; // for poking around while developing
  return api;
}
