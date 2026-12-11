// The building tools on screen: Claim and Build buttons, the tray along the bottom,
// undo / redo / done, and the small row of choices over a picked piece.
// Brings its own styles so the rest of the page stays as it is.
import { TABS } from './catalog.js';

export const ICONS = {
  eraser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 3.6l5.8 5.8-9.2 9.2H6.8l-3.2-3.2z" fill="#f4b3aa" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.6 9.6l5.8 5.8" stroke="currentColor" stroke-width="1.7"/><path d="M12 20.4h8.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  bin: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>',
  box: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5" fill="#f4b3aa55" stroke-dasharray="3 2.6"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/></svg>',
  home: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5M6.5 9.5V19h11V9.5"/></svg>',
};

const CSS = `
#bx{position:fixed;inset:0;pointer-events:none;z-index:5;font:15px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#243b37}
#bx button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#bx [hidden]{display:none!important}
.at-fortune #bx{display:none}
.bx-main{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 52px);pointer-events:auto;
  background:#245e50;color:#fff!important;border:0;border-radius:24px;padding:11px 26px;font-weight:700!important;font-size:16px!important;box-shadow:0 4px 16px #0003;letter-spacing:.01em}
@media (max-width:640px){.bx-main{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 96px)}} /* the bottom bar wraps to two rows on phones */
.bx-main.claim{background:#e0a43c;color:#2b1d05!important}
.bx-buy{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 106px);pointer-events:auto;white-space:nowrap;
  display:flex;flex-direction:column;align-items:center;gap:1px;background:#e0a43c;color:#2b1d05!important;border:0;border-radius:22px;padding:8px 20px;font-weight:700!important;font-size:15px!important;box-shadow:0 4px 16px #0003}
.bx-buy small{font-size:12px;font-weight:600;opacity:.8}
.bx-buy.short{background:#fffef9f2;color:#5c4a24!important;box-shadow:0 2px 10px #0002,inset 0 0 0 1.5px #e0a43c}
.bx-buy.busy{opacity:.6}
.bx-buy:active{transform:translateX(-50%) scale(.96)}
.bx-buy.nope{animation:bxnope .4s}
@keyframes bxnope{0%,100%{translate:0}20%{translate:-6px}40%{translate:6px}60%{translate:-4px}80%{translate:3px}}
@media (max-width:640px){.bx-buy{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 150px)}}
.bx-main:active{transform:translateX(-50%) scale(.96)}
.bx-top{position:absolute;right:12px;top:max(12px,env(safe-area-inset-top));display:flex;gap:6px;pointer-events:auto}
.bx-top button{background:#fffef9eb;border:1px solid #0000001a;border-radius:20px;padding:8px 14px;font-weight:650;font-size:14px;backdrop-filter:blur(8px);min-width:44px}
.bx-top button:disabled{opacity:.4;cursor:default}
.bx-top .done{background:#245e50;color:#fff!important;border-color:#245e50}
.bx-tray{position:absolute;left:0;right:0;bottom:0;pointer-events:auto;background:#f6f2e8f2;backdrop-filter:blur(10px);border-radius:18px 18px 0 0;
  box-shadow:0 -6px 24px #0002;padding:8px 0 max(10px,env(safe-area-inset-bottom));transform:translateY(110%);transition:transform .28s cubic-bezier(.2,.9,.3,1.1)}
.bx-tray.open{transform:none}
.bx-tabs{display:flex;gap:4px;padding:0 12px 6px;align-items:center}
.bx-tabs button{border:0;background:none;padding:7px 12px;border-radius:16px;font-weight:650;font-size:14px;color:#59645d}
.bx-tabs button[aria-pressed=true]{background:#245e50;color:#fff!important}
.bx-tabs .sp{flex:1}
.bx-tabs .turn{background:#fff;border:1px solid #0000001a;color:#243b37}
.bx-hint{padding:0 16px 6px;font-size:12px;color:#59645d;min-height:16px}
.bx-items{display:flex;gap:8px;overflow-x:auto;padding:2px 12px 2px;touch-action:pan-x;scrollbar-width:none}
.bx-items::-webkit-scrollbar{display:none}
.bx-item{flex:0 0 auto;width:76px;border:2px solid transparent;background:#fffef9;border-radius:12px;padding:4px 4px 5px;display:flex;flex-direction:column;align-items:center;gap:2px;
  box-shadow:0 1px 3px #0001;user-select:none;-webkit-user-select:none;touch-action:pan-x}
.bx-item img,.bx-item .sw{width:62px;height:52px;border-radius:8px;object-fit:contain;pointer-events:none;-webkit-user-drag:none}
.bx-item .sw{background-size:cover;background-position:center}
.bx-item span{font-size:11px;font-weight:600;line-height:1.15;text-align:center;pointer-events:none}
.bx-item[aria-pressed=true]{border-color:#245e50;background:#eaf2ec}
.bx-row{position:absolute;left:0;top:0;pointer-events:auto;display:flex;gap:4px;align-items:center;flex-wrap:wrap;width:max-content;max-width:min(92vw,420px);
  background:#fffef9f2;border-radius:16px;padding:6px;box-shadow:0 4px 18px #0003;transform:translate(-50%,-100%);backdrop-filter:blur(8px)}
.bx-row .sw{width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #0002;padding:0}
.bx-row .sw[aria-pressed=true]{box-shadow:0 0 0 2px #245e50}
.bx-row .t{border:1px solid #0000001a;background:#fff;border-radius:12px;padding:5px 9px;font-size:13px;font-weight:600}
.bx-row .t[aria-pressed=true]{background:#245e50;color:#fff}
.bx-row .rm{color:#a33}
.bx-row .div{width:1px;height:22px;background:#0001;margin:0 2px}
.bx-top .home{display:flex;align-items:center;gap:5px}
.bx-tabs .erase{display:flex;align-items:center;gap:5px;background:#fff;border:1px solid #0000001a;color:#243b37;margin-left:4px}
.bx-tabs .erase[aria-pressed=true]{background:#b8463c;border-color:#b8463c;color:#fff!important}
.bx-tabs .erase svg{width:17px;height:17px;flex:0 0 auto}
.bx-del{position:absolute;left:0;top:0;pointer-events:auto;width:46px;height:46px;border-radius:50%;border:3px solid #fff!important;background:#c2493f;color:#fff!important;
  display:grid;place-items:center;box-shadow:0 4px 14px #0004;transform:translate(-50%,-50%);padding:0;transition:scale .12s}
.bx-del svg{width:22px;height:22px}
.bx-del:hover{scale:1.08}.bx-del:active{scale:.92}
.bx-bin{position:absolute;left:0;right:0;bottom:0;height:var(--h,150px);pointer-events:none;display:grid;place-items:center;border-radius:18px 18px 0 0;
  background:#f6e1dcf2;border:3px dashed #c2493f;border-bottom:0;color:#8a2c24;font-weight:750;font-size:16px;opacity:0;transform:translateY(20px);transition:opacity .15s,transform .2s,background .15s}
.bx-bin.in{opacity:1;transform:none}
.bx-bin.hot{background:#c2493ff2;color:#fff;border-color:#fff}
.bx-bin div{display:flex;align-items:center;gap:10px}
.bx-bin svg{width:30px;height:30px;transition:transform .15s}
.bx-bin.hot svg{transform:scale(1.25) rotate(-8deg)}
.bx-pill{position:absolute;left:50%;bottom:calc(var(--h,150px) + 12px);transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:10px;white-space:nowrap;
  background:#243b37f2;color:#fff;border-radius:20px;padding:7px 8px 7px 14px;font-size:14px;font-weight:600;box-shadow:0 4px 16px #0003;animation:bxpill .3s cubic-bezier(.3,1.5,.5,1)}
.bx-pill button{background:#fff;color:#243b37!important;border:0;border-radius:14px;padding:5px 12px;font-weight:750}
@keyframes bxpill{from{opacity:0;translate:0 10px}}
.bx-why{position:absolute;left:0;top:0;pointer-events:none;background:#b8463c;color:#fff;border-radius:10px;padding:3px 9px;font-size:12.5px;font-weight:700;white-space:nowrap;transform:translate(-50%,-100%);box-shadow:0 2px 8px #0003}
.bx-item.land{background:#f2c45a;border-color:#f2c45a}
.bx-item.land .sw{display:grid;place-items:center;font-size:24px;background:#fff6dd;border:1.5px dashed #c9962e}
.bx-item.land span{color:#3b2a08}
.bx-item.erase-card .sw{display:grid;place-items:center;background:#f6e1dc}
.bx-item.erase-card svg{width:30px;height:30px;color:#8a2c24}
.bx-tabs .clear{display:flex;align-items:center;gap:5px;background:#fff;border:1px solid #0000001a;color:#243b37;margin-left:4px}
.bx-tabs .clear[aria-pressed=true]{background:#b8463c;border-color:#b8463c;color:#fff!important}
.bx-tabs .clear svg{width:17px;height:17px;flex:0 0 auto}
.bx-clear{position:absolute;left:50%;bottom:calc(var(--h,150px) + 12px);transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:8px;white-space:nowrap;flex-wrap:wrap;justify-content:center;
  max-width:calc(100vw - 16px);background:#fffef9f5;border-radius:18px;padding:7px 8px 7px 14px;font-size:14px;font-weight:600;box-shadow:0 4px 16px #0003;backdrop-filter:blur(8px)}
.bx-clear .n{color:#8a2c24;font-weight:750}
.bx-clear label{display:flex;align-items:center;gap:5px;font-size:13px;color:#3d4c48;cursor:pointer}
.bx-clear input{width:17px;height:17px;accent-color:#b8463c;margin:0}
.bx-clear .go{background:#c2493f;color:#fff!important;border:0;border-radius:14px;padding:6px 14px;font-weight:750}
.bx-clear .go:disabled{opacity:.4;cursor:default}
.bx-clear .x{background:none;border:0;padding:4px 8px;font-size:16px;color:#59645d}
.bx-confirm{position:absolute;inset:0;pointer-events:auto;background:#1b2b2866;display:grid;place-items:center;padding:16px;z-index:2}
.bx-confirm>div{background:#fffef9;border-radius:18px;padding:18px 18px 14px;max-width:360px;box-shadow:0 10px 40px #0004}
.bx-confirm h3{margin:0 0 6px;font-size:17px}
.bx-confirm p{margin:0 0 14px;font-size:14.5px;color:#3d4c48}
.bx-confirm .row{display:flex;gap:8px;justify-content:flex-end}
.bx-confirm button{border:1px solid #0000001a;background:#fff;border-radius:14px;padding:8px 16px;font-weight:700}
.bx-confirm .yes{background:#c2493f;border-color:#c2493f;color:#fff!important}
.bx-item.reset{background:#f6e1dc;border-color:#f6e1dc}
.bx-item.reset .sw{display:grid;place-items:center;font-size:24px;background:#fff;border:1.5px dashed #c2493f;color:#8a2c24}
.bx-item.reset span{color:#8a2c24}
@media (max-width:640px){.bx-tabs .clear .w{display:none}.bx-tabs .clear{padding:5px 8px;margin-left:2px}}
@media (max-width:640px){.bx-top .home .w{display:none}.bx-tabs .erase .w{font-size:12.5px}.bx-tabs .erase{padding:5px 8px;margin-left:2px}body.building #hud .top .group:first-child{display:none}}
@media (max-width:400px){#bx .bx-tabs button{padding:6px 6px;font-size:12.5px}#bx .bx-tabs .turn,#bx .bx-tabs .erase,#bx .bx-tabs .clear{padding:5px 8px}}
body.building #hud .bottom, body.building #times{display:none!important}
@media (max-width:640px){.bx-item{width:68px}.bx-item img,.bx-item .sw{width:56px;height:46px}.bx-tabs{gap:0;padding:0 6px 4px}.bx-tabs button{padding:6px 8px;font-size:13px}.bx-tabs .turn{padding:6px 10px}.bx-tabs .turn .w{display:none}.bx-hint{padding:0 12px 4px}}
`;

export function createUI(on) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'bx';
  el.innerHTML = `
    <button class="bx-main" hidden></button>
    <button class="bx-buy" hidden></button>
    <div class="bx-top" hidden>
      <button class="home" title="Back to my land (H)" aria-label="Back to my land">${ICONS.home}<span class="w">My land</span></button>
      <button class="undo" title="Undo (⌘Z)" aria-label="Undo">↶</button>
      <button class="redo" title="Redo (⇧⌘Z)" aria-label="Redo">↷</button>
      <button class="done">Done</button>
    </div>
    <div class="bx-row" hidden></div>
    <button class="bx-del" hidden title="Remove (Delete)" aria-label="Remove">${ICONS.bin}</button>
    <div class="bx-why" hidden></div>
    <div class="bx-pill" hidden><span></span><button>Undo</button></div>
    <div class="bx-clear" hidden><span class="n"></span><label><input type="checkbox"> Include floors above</label><button class="go">Remove</button><button class="x" aria-label="Clear the selection">✕</button></div>
    <div class="bx-confirm" hidden><div role="dialog" aria-modal="true"><h3></h3><p></p><div class="row"><button class="no">Keep it</button><button class="yes"></button></div></div></div>
    <div class="bx-tray">
      <div class="bx-tabs"></div>
      <div class="bx-hint"></div>
      <div class="bx-items"></div>
    </div>
    <div class="bx-bin" aria-hidden="true"><div>${ICONS.bin}<span>Drop here to remove</span></div></div>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const main = $('.bx-main'), top = $('.bx-top'), tray = $('.bx-tray'), tabs = $('.bx-tabs'), items = $('.bx-items'), row = $('.bx-row'), hint = $('.bx-hint');
  let mainAction = null, buyAction = null;
  main.onclick = () => mainAction?.();
  const buy = $('.bx-buy');
  buy.onclick = () => buyAction?.();
  $('.undo').onclick = on.undo;
  $('.home').onclick = on.home;
  const del = $('.bx-del'), why = $('.bx-why'), pill = $('.bx-pill'), bin = $('.bx-bin');
  del.onclick = (e) => { e.stopPropagation(); on.remove(); };
  pill.querySelector('button').onclick = () => { pill.hidden = true; on.undo(); };
  let pillTimer = 0;
  $('.redo').onclick = on.redo;
  $('.done').onclick = on.done;

  for (const t of TABS) {
    const b = document.createElement('button');
    b.textContent = t.label;
    b.dataset.tab = t.id;
    b.onclick = () => on.tab(t.id);
    tabs.append(b);
  }
  const sp = document.createElement('span');
  sp.className = 'sp';
  tabs.append(sp);
  const turn = document.createElement('button');
  turn.className = 'turn';
  turn.innerHTML = '↻<span class="w"> Turn</span>';
  turn.title = 'Turn (R)';
  turn.onclick = on.turn;
  tabs.append(turn);
  const erase = document.createElement('button');
  erase.className = 'erase';
  erase.innerHTML = `${ICONS.eraser}<span class="w">Remove</span>`;
  erase.title = 'Remove things: tap or brush over them (X)';
  erase.setAttribute('aria-label', 'Remove tool');
  erase.onclick = on.erase;
  tabs.append(erase);
  const clear = document.createElement('button');
  clear.className = 'clear';
  clear.innerHTML = `${ICONS.box}<span class="w">Clear area</span>`;
  clear.title = 'Clear area: drag a box over things of yours, then remove them all (C)';
  clear.setAttribute('aria-label', 'Clear area tool');
  clear.onclick = on.clear;
  tabs.append(clear);
  // the Clear area bar: "14 pieces · Include floors above · Remove · ✕"
  const bar = $('.bx-clear'), above = bar.querySelector('input'), go = bar.querySelector('.go');
  above.onchange = () => on.clearAbove(above.checked);
  go.onclick = () => on.clearGo();
  bar.querySelector('.x').onclick = () => on.clearCancel();
  const ask = $('.bx-confirm');
  let yesAction = null;
  ask.querySelector('.no').onclick = () => { ask.hidden = true; yesAction = null; };
  ask.querySelector('.yes').onclick = () => { ask.hidden = true; const a = yesAction; yesAction = null; a?.(); };
  ask.onclick = (e) => { if (e.target === ask) { ask.hidden = true; yesAction = null; } };
  // keep page gestures out of the tools
  for (const n of [tray, top, row, main, buy, del, pill, bar, ask]) n.addEventListener('pointerdown', (e) => e.stopPropagation());

  return {
    tray,
    setMain(label, action, claim = false) {
      main.hidden = !label;
      main.textContent = label || '';
      main.classList.toggle('claim', claim);
      mainAction = action;
    },
    /** The next tier's price, and how many coins you're short: `offer` = { n, price, need } or null. */
    setBuy(offer, busy, action) {
      buy.hidden = !offer;
      buyAction = action;
      if (!offer) return;
      buy.classList.toggle('short', offer.need > 0);
      buy.classList.toggle('busy', !!busy);
      buy.innerHTML = `<span>Open tier ${offer.n} · <i class="coin"></i>${offer.price}</span>${offer.need > 0 ? `<small>${offer.need} more coin${offer.need === 1 ? '' : 's'} to go</small>` : ''}`;
    },
    shakeBuy() { buy.classList.remove('nope'); void buy.offsetWidth; buy.classList.add('nope'); },
    setMode(active) {
      document.body.classList.toggle('building', active);
      top.hidden = !active;
      tray.classList.toggle('open', active);
      if (!active) { row.hidden = true; del.hidden = true; why.hidden = true; pill.hidden = true; bar.hidden = true; ask.hidden = true; bin.classList.remove('in', 'hot'); }
    },
    setTab(id) { tabs.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === id)); },
    setItems(list) {
      items.innerHTML = '';
      items.scrollLeft = 0;
      for (const it of list) {
        const b = document.createElement('div');
        b.className = `bx-item${it.cls ? ` ${it.cls}` : ''}`;
        b.dataset.key = it.key;
        b.setAttribute('role', 'button');
        b.innerHTML = it.img ? `<img alt="" src="${it.img}">` : `<div class="sw" style="${it.swatch || ''}">${it.icon || ''}</div>`;
        const s = document.createElement('span');
        s.textContent = it.label;
        b.append(s);
        b.addEventListener('pointerdown', (e) => on.itemDown(it, e));
        items.append(b);
      }
    },
    setThumb(key, img) { const i = items.querySelector(`[data-key="${key}"] img`); if (i) i.src = img; },
    setArmed(key) { items.querySelectorAll('.bx-item').forEach((b) => b.setAttribute('aria-pressed', b.dataset.key === key)); },
    setHint(t) { hint.textContent = t; },
    setTurn(show) { turn.hidden = !show; },
    setUndo(u, r) { $('.undo').disabled = !u; $('.redo').disabled = !r; },
    /** The row over a picked piece. `parts` are groups of buttons: { kind: 'swatch'|'text', items: [{ label, value, color, on }] }. */
    showRow(parts) {
      row.innerHTML = '';
      parts.forEach((part, i) => {
        if (i) { const d = document.createElement('span'); d.className = 'div'; row.append(d); }
        for (const it of part) {
          const b = document.createElement('button');
          if (it.color) { b.className = 'sw'; b.style.background = it.color; b.setAttribute('aria-label', it.label || it.color); }
          else { b.className = `t${it.danger ? ' rm' : ''}`; b.textContent = it.label; }
          if (it.on !== undefined) b.setAttribute('aria-pressed', it.on);
          b.onclick = (e) => { e.stopPropagation(); it.act(); };
          row.append(b);
        }
      });
      row.hidden = false;
    },
    /** Over the piece (its top at yTop), or under it (its foot at yFoot) when there's no room above. */
    placeRow(x, yTop, yFoot = yTop) {
      const w = row.offsetWidth / 2, h = row.offsetHeight;
      const nx = Math.min(innerWidth - w - 8, Math.max(w + 8, x));
      const above = yTop - h > 60;
      row.style.transform = above ? 'translate(-50%,-100%)' : 'translate(-50%,0)';
      row.style.left = `${nx}px`;
      row.style.top = `${above ? yTop : Math.min(yFoot + 16, innerHeight - h - 8)}px`;
    },
    hideRow() { row.hidden = true; },
    setErase(on) { erase.setAttribute('aria-pressed', !!on); },
    setClear(on) { clear.setAttribute('aria-pressed', !!on); },
    /** The Clear area bar: null hides it; else { text, above, n } (n = how many things the Remove button takes). */
    clearBar(s) {
      bar.hidden = !s;
      if (!s) return;
      bar.style.setProperty('--h', `${tray.offsetHeight}px`);
      bar.querySelector('.n').textContent = s.text;
      above.checked = !!s.above;
      go.disabled = !s.n;
      if (s.n) pill.hidden = true;
    },
    /** A yes/no card over everything: confirm(title, text, yesLabel, onYes). */
    confirm(title, text, yes, act) {
      ask.querySelector('h3').textContent = title;
      ask.querySelector('p').textContent = text;
      ask.querySelector('.yes').textContent = yes;
      yesAction = act;
      ask.hidden = false;
      ask.querySelector('.no').focus();
    },
    /** The round remove button beside a picked piece (or hidden with null). */
    placeDel(x, y) {
      del.hidden = x === null;
      if (x === null) return;
      del.style.left = `${Math.min(innerWidth - 30, Math.max(30, x))}px`;
      del.style.top = `${Math.min(innerHeight - tray.offsetHeight - 30, Math.max(70, y))}px`;
    },
    /** While you drag a piece: the tray becomes a bin. Returns true if (x, y) is over it. */
    showBin(on) { bin.style.setProperty('--h', `${tray.offsetHeight}px`); bin.classList.toggle('in', on); if (!on) bin.classList.remove('hot'); },
    binHot(x, y) {
      const hot = bin.classList.contains('in') && y > innerHeight - tray.offsetHeight - 10 && x >= 0;
      bin.classList.toggle('hot', hot);
      return hot;
    },
    /** "Sofa removed · Undo" for a few seconds. */
    flash(text) {
      pill.style.setProperty('--h', `${tray.offsetHeight}px`);
      pill.querySelector('span').textContent = text;
      pill.hidden = false;
      pill.style.animation = 'none'; void pill.offsetWidth; pill.style.animation = '';
      clearTimeout(pillTimer);
      pillTimer = setTimeout(() => (pill.hidden = true), 6500);
    },
    hideFlash() { pill.hidden = true; },
    /** Why a piece won't drop, in a word, over where it is (null hides it). */
    why(text, x, y) {
      why.hidden = !text;
      if (!text) return;
      why.textContent = text;
      why.style.left = `${x}px`;
      why.style.top = `${y}px`;
    },
    get rowShown() { return !row.hidden; },
  };
}
