// The newsstand in the plaza: walk up to the kiosk, tap "Read the paper", and a folded broadsheet
// opens. The front page is the block's own news (kept by the server, server/news.js); the back is
// "From beyond the block", real headlines the server fetched from free feeds (server/news-sources.js).
// While there's news nobody has read, a felt "Extra!" flag pops up over the kiosk.
//
// The kiosk itself is drawn in src/world/props.js and placed in src/world/block.js (KIOSK mirrors it).
import * as THREE from 'three';
import { PLAZA } from '../world/plaza.js';

const KIOSK = PLAZA.kiosk; // as placed in src/world/block.js
const NEAR = 4.4; // walk this close to see the button
const OUTSIDE_AGAIN = 5 * 60e3; // ask the server for outside headlines again after this long (it keeps its own, longer cache)

const CSS = `
#nx{position:fixed;inset:0;pointer-events:none;z-index:7;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#nx [hidden]{display:none!important}
#nx button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;color:inherit}
.nx-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;white-space:nowrap;
  background:#2f7d6d;color:#fbf1dc!important;border:0;border-radius:26px;padding:12px 26px;font-weight:700!important;font-size:16px!important;letter-spacing:.01em;
  box-shadow:0 4px 16px #0003;outline:1.5px dashed #f4ead299;outline-offset:-6px;animation:nx-in .35s cubic-bezier(.2,.9,.3,1.3)}
.nx-go:active{transform:translateX(-50%) scale(.96)}
.nx-go i{font-style:normal;display:inline-block;margin-left:10px;background:#c8463c;color:#fff7e6;border-radius:12px;padding:1px 9px 2px;font-size:13px;font-weight:800;
  transform:rotate(-4deg);box-shadow:0 1px 3px #0003;outline:1px dashed #fff7;outline-offset:-3px}
body.nx-open #hud,body.nx-open #bx,body.nx-open #ld,body.nx-open #fx,body.nx-open #cx{visibility:hidden}
body.nx-near .bx-main,body.nx-near .bx-buy,body.nx-near .ld-hint{display:none!important}
.nx-back{position:absolute;inset:0;pointer-events:auto;background:#2b223366;backdrop-filter:blur(2px);animation:nx-fade .25s ease-out}
.nx-mat{position:absolute;left:50%;top:50%;width:min(980px,calc(100% - 28px));max-height:calc(100% - 28px);transform:translate(-50%,-50%);box-sizing:border-box;pointer-events:auto;
  background:#5b7f6e;border-radius:24px;padding:14px;box-shadow:0 16px 60px #0006;outline:2px dashed #cfe0c899;outline-offset:-7px;display:flex;animation:nx-pop .5s cubic-bezier(.2,1.3,.4,1)}
.nx-paper{position:relative;flex:1;min-height:0;overflow:auto;border-radius:6px;color:#231d1a;
  background:
    linear-gradient(90deg,transparent calc(50% - 14px),#0000000c calc(50% - 2px),#ffffff40 50%,#00000008 calc(50% + 3px),transparent calc(50% + 16px)),
    repeating-linear-gradient(0deg,#00000004 0 1px,transparent 1px 3px),
    radial-gradient(120% 90% at 30% 20%,#f8f3e4,#efe6cf);
  box-shadow:0 3px 0 #d9ceb2,0 6px 14px #0003;transform:rotate(-.35deg);padding:18px 26px 22px}
.nx-x{position:absolute;right:10px;top:10px;width:34px;height:34px;border-radius:50%;border:0;background:#fffaf0;font-size:20px!important;line-height:1;color:#5c4a3a;box-shadow:0 1px 4px #0003;z-index:2}
.nx-head{text-align:center;border-bottom:3px double #2b2233;padding-bottom:6px;margin-bottom:12px}
.nx-ears{display:flex;justify-content:space-between;font:italic 12px/1.2 Georgia,serif;color:#6b5c4c;margin:0 36px 2px}
.nx-head h1{margin:0;font:700 clamp(30px,6vw,54px)/1 "Old English Text MT","UnifrakturCook",Georgia,"Times New Roman",serif;letter-spacing:.01em}
.nx-line{display:flex;justify-content:center;flex-wrap:wrap;gap:4px 14px;border-top:1px solid #2b2233;margin-top:8px;padding-top:4px;font:600 12px/1.3 Georgia,serif;text-transform:uppercase;letter-spacing:.08em;color:#3f342c}
.nx-cols{display:grid;grid-template-columns:1fr 1fr;gap:44px}
.nx-col h2{margin:0 0 8px;font:700 13px/1.2 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.14em;color:#8a3a30;border-bottom:1px solid #2b223355;padding-bottom:5px;display:flex;gap:8px;align-items:center}
.nx-col h2 small{margin-left:auto;font-weight:600;letter-spacing:.04em;text-transform:none;color:#7a6a58}
.nx-list{list-style:none;margin:0;padding:0}
.nx-list li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px dotted #2b223333;animation:nx-fade .4s ease-out}
.nx-list li:last-child{border-bottom:0}
.nx-list svg{flex:none;width:30px;height:30px;margin-top:1px;filter:drop-shadow(0 1px 1px #0003)}
.nx-list b{display:block;font:600 17px/1.25 Georgia,"Times New Roman",serif;text-wrap:pretty}
.nx-list small{display:block;margin-top:2px;font-size:12px;font-weight:600;color:#7a6a58}
.nx-list li.lead b{font-size:23px;line-height:1.15}
.nx-list li.lead svg{width:40px;height:40px}
.nx-list li.new b::after{content:'new';margin-left:7px;vertical-align:3px;font:800 10px/1 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;background:#c8463c;color:#fff7e6;border-radius:8px;padding:2px 6px}
.nx-out li{display:block}
.nx-out a{color:inherit;text-decoration:none;font:600 16px/1.28 Georgia,"Times New Roman",serif;text-wrap:pretty}
.nx-out a:hover{text-decoration:underline;text-decoration-color:#8a3a30}
.nx-out a::after{content:' ↗';font:600 12px system-ui,sans-serif;color:#8a3a30}
.nx-quiet{padding:18px 4px;font:italic 17px/1.45 Georgia,serif;color:#6b5c4c;text-align:center}
.nx-foot{margin-top:12px;border-top:1px solid #2b223355;padding-top:6px;font:italic 12px/1.4 Georgia,serif;color:#7a6a58;text-align:center}
@keyframes nx-in{from{opacity:0;transform:translateX(-50%) translateY(8px) scale(.94)}}
@keyframes nx-pop{0%{opacity:0;transform:translate(-50%,-46%) scale(.7) rotate(3deg)}60%{opacity:1}100%{transform:translate(-50%,-50%)}}
@keyframes nx-up{0%{opacity:0;transform:translate(-50%,60px)}100%{transform:translate(-50%,0)}}
@keyframes nx-fade{from{opacity:0}}
@media (max-width:720px){
  .nx-go{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)}
  .nx-mat{top:auto;bottom:0;width:100%;max-height:calc(100% - max(24px,env(safe-area-inset-top)));border-radius:22px 22px 0 0;padding:10px 10px max(10px,env(safe-area-inset-bottom));transform:translate(-50%,0);animation-name:nx-up}
  .nx-paper{transform:none;padding:14px 16px 18px;background:repeating-linear-gradient(0deg,#00000004 0 1px,transparent 1px 3px),radial-gradient(120% 90% at 30% 20%,#f8f3e4,#efe6cf)}
  .nx-ears{margin:0 34px 2px 0;font-size:11px}
  .nx-cols{grid-template-columns:1fr;gap:18px}
  .nx-list b{font-size:16px}
  .nx-list li.lead b{font-size:20px}
}
`;

// small felt badges, one per kind of headline: a colored circle, a stitched ring, a light glyph
const G = {
  arrive: '<circle cx="16" cy="14" r="5"/><path d="M11 18c-2 3 1 6 4 5" fill="none" stroke="#fff7e6" stroke-width="2.2" stroke-linecap="round"/>',
  home: '<path d="M8 16l8-7 8 7v8h-5v-5h-6v5H8z"/>',
  land: '<path d="M7 24c3-4 6-5 9-5s6 1 9 5z"/><path d="M15 19V8l7 3-7 3" fill="none" stroke="#fff7e6" stroke-width="2" stroke-linejoin="round"/>',
  room: '<path d="M8 10h16v14H8z" fill="none" stroke="#fff7e6" stroke-width="2.4"/><path d="M14 24v-6h4v6z"/>',
  tower: '<path d="M12 25V9l4-3 4 3v16z"/><rect x="14.8" y="12" width="2.4" height="3" fill="#0004"/><rect x="14.8" y="18" width="2.4" height="3" fill="#0004"/>',
  castle: '<path d="M8 25V12h3v3h2.5v-3h3v3H19v-3h3v13h-5v-4h-4v4z"/><path d="M15 12V6l5 2-5 2" fill="#fff7e6"/>',
  shelf: '<rect x="9" y="9" width="3.4" height="14" rx=".6"/><rect x="13.6" y="11" width="3.4" height="12" rx=".6"/><rect x="18.2" y="9.5" width="3.4" height="13.5" rx=".6" transform="rotate(8 20 16)"/><path d="M7 24h18" stroke="#fff7e6" stroke-width="2"/>',
  neighbor: '<path d="M9 23c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M9 23l8-8" stroke="#0003" stroke-width="1.6"/>',
  fortune: '<path d="M16 7l2.6 5.6 6 .7-4.5 4.1 1.2 6L16 20.4 10.7 23.4l1.2-6-4.5-4.1 6-.7z"/>',
  best: '<path d="M11 8h10v4a5 5 0 01-10 0z"/><path d="M11 9H8a3 3 0 003 4M21 9h3a3 3 0 01-3 4" fill="none" stroke="#fff7e6" stroke-width="1.6"/><path d="M14.5 17h3v3h2.5v3h-8v-3h2.5z"/>',
  goal: '<circle cx="16" cy="16" r="7.5" fill="none" stroke="#fff7e6" stroke-width="2"/><path d="M16 12.5l3 2.2-1.1 3.5h-3.8L13 14.7z"/>',
  tag: '<circle cx="12" cy="17" r="4.5"/><circle cx="21" cy="14" r="4.5" fill="none" stroke="#fff7e6" stroke-width="2"/><path d="M14 11l2-3 2 3" fill="none" stroke="#fff7e6" stroke-width="1.6"/>',
  note: '<path d="M8 10h16v10h-9l-4 4v-4H8z"/>',
};
const C = { arrive: '#7a5bb5', home: '#2f7d6d', land: '#6d8f3e', room: '#b0763c', tower: '#5a6ea8', castle: '#8f8679', shelf: '#2f7d6d', neighbor: '#5c9b4a', fortune: '#5b3a6e', best: '#c99a2e', goal: '#c8463c', tag: '#d0688a', note: '#7a6550' };
const icon = (k) => `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${C[k] || C.note}"/><circle cx="16" cy="16" r="12.6" fill="none" stroke="#fff7e6aa" stroke-width="1.1" stroke-dasharray="2.2 2"/><g fill="#fff7e6">${G[k] || G.note}</g></svg>`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeHref = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const title = (room) => String(room || 'the block').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** The felt "Extra!" badge over the kiosk, drawn once on a canvas. */
function extraSprite() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.translate(128, 64); g.rotate(-0.08);
  g.fillStyle = '#00000033'; roundRect(g, -104, -40, 212, 86, 30); g.fill();
  g.fillStyle = '#c8463c'; roundRect(g, -108, -46, 212, 86, 30); g.fill();
  g.strokeStyle = '#fff7e6cc'; g.lineWidth = 3; g.setLineDash([9, 7]); roundRect(g, -98, -36, 192, 66, 22); g.stroke();
  g.fillStyle = '#fff7e6'; g.font = '700 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Extra!', -2, -2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  s.scale.set(2.2, 1.1, 1);
  return s;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/** `blocked()` says another place has the screen (building, the fortune table, the catalog). */
export function createNews({ scene, net, you, blocked = () => false }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'nx';
  el.innerHTML = `<button class="nx-go" hidden>Read the paper</button><div class="nx-layer"></div>`;
  document.body.append(el);
  const go = el.querySelector('.nx-go'), layer = el.querySelector('.nx-layer');

  let items = [], readAt = 0, skew = 0; // skew: server clock minus ours
  let outside = null, outsideAt = 0, outsideAsked = 0; // null until the server answers
  let open = false, seenUpTo = 0; // headlines newer than seenUpTo get a "new" tag while the paper is open
  const now = () => Date.now() + skew;
  const extra = () => !!items[0] && items[0].t > readAt;

  // ---------- the "Extra!" flag ----------
  const flag = extraSprite();
  flag.position.set(KIOSK.x, 4.1, KIOSK.z);
  flag.visible = false;
  scene.add(flag);
  let flagT = 0;

  // ---------- times ----------
  function ago(t) {
    if (!t) return '';
    const s = Math.max(0, (now() - t) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  // ---------- the paper ----------
  function blockHTML() {
    if (!items.length) return `<p class="nx-quiet">A quiet day on the block. Nothing to report yet: go make some news!</p>`;
    return `<ul class="nx-list">${items.map((it, i) => `<li class="${i === 0 ? 'lead' : ''}${it.t > seenUpTo ? ' new' : ''}">${icon(it.kind)}<div><b>${esc(it.text)}</b><small>${ago(it.t)}</small></div></li>`).join('')}</ul>`;
  }
  function outsideHTML() {
    if (outside === null) return `<p class="nx-quiet">The papers are on their way…</p>`;
    if (!outside.length) return `<p class="nx-quiet">The delivery is late today. Check back in a little while.</p>`;
    return `<ul class="nx-list nx-out">${outside.map((it) => {
      const href = safeHref(it.link);
      const head = href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>` : `<b>${esc(it.title)}</b>`;
      return `<li>${head}<small>${esc(it.source)}${it.t ? ` · ${ago(it.t)}` : ''}</small></li>`;
    }).join('')}</ul>`;
  }
  function render() {
    if (!open) return;
    const paper = layer.querySelector('.nx-paper');
    if (!paper) {
      const date = new Date(now()).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      layer.innerHTML = `<div class="nx-back"></div><div class="nx-mat" role="dialog" aria-label="The Block Paper"><div class="nx-paper">
        <button class="nx-x" aria-label="Fold the paper">×</button>
        <header class="nx-head"><div class="nx-ears"><span>Vol. 1</span><span>Free, take one</span></div>
          <h1>The Block Paper</h1>
          <div class="nx-line"><span>${esc(title(net.room))}</span><span>${esc(date)}</span></div></header>
        <div class="nx-cols"><section class="nx-col"><h2>On the block <small class="nx-n"></small></h2><div class="nx-block"></div></section>
          <section class="nx-col"><h2>From beyond the block <small class="nx-at"></small></h2><div class="nx-world"></div></section></div>
        <div class="nx-foot">Outside headlines from public feeds; tap one to read it at the source.</div>
      </div></div>`;
      layer.querySelector('.nx-back').onclick = close;
      layer.querySelector('.nx-x').onclick = close;
    }
    layer.querySelector('.nx-block').innerHTML = blockHTML();
    layer.querySelector('.nx-world').innerHTML = outsideHTML();
    layer.querySelector('.nx-n').textContent = items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : '';
    layer.querySelector('.nx-at').textContent = outsideAt && outside?.length ? `as of ${ago(outsideAt)}` : '';
  }
  let tickTimer = 0;
  function show() {
    if (open) return;
    open = true;
    seenUpTo = readAt;
    document.body.classList.add('nx-open');
    render();
    net.send({ t: 'news', a: 'read' });
    readAt = Math.max(readAt, items[0]?.t || 0); // don't wait for the server to take the flag down
    if (outside === null || performance.now() - outsideAsked > OUTSIDE_AGAIN) { outsideAsked = performance.now(); net.send({ t: 'news', a: 'outside' }); }
    tickTimer = setInterval(render, 30e3); // "3 min ago" keeps up
  }
  function close() {
    if (!open) return;
    open = false;
    clearInterval(tickTimer);
    layer.innerHTML = '';
    document.body.classList.remove('nx-open');
  }
  go.onclick = show;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) close(); });

  // ---------- what the server says ----------
  function onMessage(m) {
    if (m.t !== 'news') return;
    if (m.now) skew = m.now - Date.now();
    if (m.a === 'log') { items = Array.isArray(m.items) ? m.items : []; readAt = +m.readAt || 0; }
    else if (m.a === 'item' && m.item) {
      items = [m.item, ...items.filter((x) => !(x.t === m.item.t && x.text === m.item.text))].slice(0, 30);
      if (open) net.send({ t: 'news', a: 'read' }); // read as it lands
      flagT = 0; // the flag pops again
    } else if (m.a === 'read') readAt = Math.max(readAt, +m.readAt || 0);
    else if (m.a === 'outside') { outside = Array.isArray(m.items) ? m.items : []; outsideAt = +m.at || 0; }
    render();
    goKey = null; // redraw the button on the next frame (it may need its Extra! tag, or to hide)
  }

  // ---------- each frame ----------
  let goKey = '';
  function update(dt, t) {
    const d = Math.hypot(you.root.position.x - KIOSK.x, you.root.position.z - KIOSK.z);
    const near = d < NEAR && !open && !blocked();
    const key = near ? (extra() ? 'extra' : 'near') : '';
    if (key !== goKey) {
      goKey = key;
      go.hidden = !near;
      go.innerHTML = `Read the paper${extra() ? '<i>Extra!</i>' : ''}`;
      document.body.classList.toggle('nx-near', near);
    }
    // the flag: pops up, then bobs and sways while there's unread news
    const on = extra() && !open;
    flag.visible = on;
    if (on) {
      flagT = Math.min(1, flagT + dt * 2.5);
      const pop = flagT < 1 ? 1 + Math.sin(flagT * Math.PI) * 0.35 : 1;
      const k = Math.min(1, flagT * 1.6) * pop;
      flag.scale.set(2.2 * k, 1.1 * k, 1);
      flag.position.y = 4.1 + Math.sin(t * 2.4) * 0.12;
      flag.material.rotation = Math.sin(t * 1.7) * 0.06;
    } else flagT = 0;
  }

  const api = {
    update,
    onMessage,
    open: show,
    close,
    get active() { return open; },
    get extra() { return extra(); },
  };
  if (import.meta.env.DEV) window.news = api; // for poking around while developing
  return api;
}
