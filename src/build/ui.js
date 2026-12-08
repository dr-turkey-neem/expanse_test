// The building tools on screen: Claim and Build buttons, the tray along the bottom,
// undo / redo / done, and the small row of choices over a picked piece.
// Brings its own styles so the rest of the page stays as it is.
import { TABS } from './catalog.js';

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
.bx-top .done{background:#245e50;color:#fff;border-color:#245e50}
.bx-tray{position:absolute;left:0;right:0;bottom:0;pointer-events:auto;background:#f6f2e8f2;backdrop-filter:blur(10px);border-radius:18px 18px 0 0;
  box-shadow:0 -6px 24px #0002;padding:8px 0 max(10px,env(safe-area-inset-bottom));transform:translateY(110%);transition:transform .28s cubic-bezier(.2,.9,.3,1.1)}
.bx-tray.open{transform:none}
.bx-tabs{display:flex;gap:4px;padding:0 12px 6px;align-items:center}
.bx-tabs button{border:0;background:none;padding:7px 12px;border-radius:16px;font-weight:650;font-size:14px;color:#59645d}
.bx-tabs button[aria-pressed=true]{background:#245e50;color:#fff}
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
      <button class="undo" title="Undo (⌘Z)" aria-label="Undo">↶</button>
      <button class="redo" title="Redo (⇧⌘Z)" aria-label="Redo">↷</button>
      <button class="done">Done</button>
    </div>
    <div class="bx-row" hidden></div>
    <div class="bx-tray">
      <div class="bx-tabs"></div>
      <div class="bx-hint"></div>
      <div class="bx-items"></div>
    </div>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const main = $('.bx-main'), top = $('.bx-top'), tray = $('.bx-tray'), tabs = $('.bx-tabs'), items = $('.bx-items'), row = $('.bx-row'), hint = $('.bx-hint');
  let mainAction = null, buyAction = null;
  main.onclick = () => mainAction?.();
  const buy = $('.bx-buy');
  buy.onclick = () => buyAction?.();
  $('.undo').onclick = on.undo;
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
  // keep page gestures out of the tools
  for (const n of [tray, top, row, main, buy]) n.addEventListener('pointerdown', (e) => e.stopPropagation());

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
      if (!active) row.hidden = true;
    },
    setTab(id) { tabs.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === id)); },
    setItems(list) {
      items.innerHTML = '';
      items.scrollLeft = 0;
      for (const it of list) {
        const b = document.createElement('div');
        b.className = 'bx-item';
        b.dataset.key = it.key;
        b.setAttribute('role', 'button');
        b.innerHTML = it.img ? `<img alt="" src="${it.img}">` : `<div class="sw" style="${it.swatch}"></div>`;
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
    get rowShown() { return !row.hidden; },
  };
}
