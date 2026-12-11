// The Felt Market in the build tray: price tags and locks on the Market tab's pieces, and the
// unlock card ("Unlock for 40 coins", or how many more you need and how to earn them). Unlocking
// asks the server (wallet.buy('market:<type>')), which takes the coins and remembers it; then the
// lock pops, sparkles fly and the piece places like any other, as often as you like.
import { PIECES, marketId } from './catalog.js';
import { wallet } from '../wallet.js';
import { sound } from '../audio/index.js';

const CSS = `
.bx-item.mk{position:relative}
.bx-item.mk .tag{position:absolute;top:3px;right:3px;display:flex;align-items:center;gap:1px;background:#fff6dd;border:1px dashed #c9962e;color:#5c4a24;border-radius:9px;padding:0 5px 0 3px;font-size:10.5px;font-weight:750;line-height:16px;pointer-events:none}
.bx-item.mk .tag .coin{margin-right:2px}
.bx-item.mk .lk{position:absolute;left:4px;top:4px;width:20px;height:20px;border-radius:50%;background:#243b37;color:#fff;display:grid;place-items:center;pointer-events:none;box-shadow:0 1px 3px #0003}
.bx-item.mk .lk svg{width:11px;height:11px}
.bx-item.mk.locked img{filter:saturate(.55) brightness(.97)}
.bx-item.mk.owned .tag{display:none}
.bx-item.mk.pop .lk{animation:mklock .7s ease-in forwards}
@keyframes mklock{0%{transform:none}25%{transform:translateY(-6px) scale(1.25)}100%{transform:translateY(-30px) rotate(40deg) scale(.4);opacity:0}}
.mk-card{position:fixed;left:50%;bottom:calc(var(--h,170px) + 14px);transform:translateX(-50%);z-index:30;width:min(320px,calc(100vw - 24px));pointer-events:auto;
  background:#fffef9;border-radius:20px;box-shadow:0 10px 34px #0004,inset 0 0 0 2px #f2e2b8;padding:14px 16px 16px;text-align:center;font:15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#243b37;animation:mkin .32s cubic-bezier(.3,1.5,.5,1)}
@keyframes mkin{from{opacity:0;translate:0 14px;scale:.94}}
.mk-card .x{position:absolute;right:8px;top:6px;border:0;background:none;font-size:22px;color:#59645d;cursor:pointer;padding:4px 8px}
.mk-card .eyebrow{font-size:11px;font-weight:750;letter-spacing:.08em;text-transform:uppercase;color:#b8577a}
.mk-card img{width:124px;height:104px;object-fit:contain;margin:2px auto 0;display:block}
.mk-card h3{margin:2px 0 2px;font-size:18px}
.mk-card p{margin:0 0 12px;font-size:13.5px;color:#4d5a54}
.mk-card .go{border:0;border-radius:22px;padding:11px 22px;font:inherit;font-weight:750;font-size:16px;background:#e0a43c;color:#2b1d05;cursor:pointer;box-shadow:0 3px 10px #e0a43c66}
.mk-card .go:active{scale:.96}
.mk-card .go.short{background:#f3efe4;color:#5c4a24;box-shadow:inset 0 0 0 1.5px #e0a43c}
.mk-card .go.busy{opacity:.6}
.mk-card .earn{margin:10px 0 0;font-size:12.5px;color:#59645d}
.mk-card.nope .go{animation:bxnope .4s}
.mk-card.done h3::after{content:" ✓";color:#2f7d6d}
.mk-spark{position:fixed;z-index:31;width:10px;height:10px;pointer-events:none;border-radius:50%;background:radial-gradient(circle,#fff 0 30%,#ffd27a 55%,#ffd27a00 72%);animation:mkspark .9s ease-out forwards}
.mk-spark.s{background:radial-gradient(circle,#fff 0 30%,#ff9fb2 55%,#ff9fb200 72%)}
.mk-spark.t{background:radial-gradient(circle,#fff 0 30%,#9ee6c9 55%,#9ee6c900 72%)}
@media (max-width:420px){#bx .bx-tabs .erase .w{display:none}#bx .bx-tabs .erase{padding:5px 7px}} /* the Market tab needs the room on phones: Remove is its icon */
@keyframes mkspark{from{transform:translate(0,0) scale(1.4)}to{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
`;
const LOCK = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.2" width="8" height="6" rx="1.4" fill="currentColor"/><path d="M3.9 5.4V4a2.1 2.1 0 0 1 4.2 0v1.4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const EARN = 'Earn coins by hanging out with friends, having visitors on your land, readings at the tent and games in the plaza.';

export const isLocked = (type) => !!PIECES[type]?.price && !wallet.owns(marketId(type));

/** `tray` is the tray element; `on.unlocked(type)` runs once a piece is yours (the builder arms it). */
export function createMarketUI(tray, on) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  let card = null, shown = [];

  /** Price tags and locks on the Market tab's tray items (call after the tray is drawn). */
  function decorate(list = shown) {
    shown = list;
    for (const it of list) {
      if (!it.type || !PIECES[it.type]?.price) continue;
      const el = tray.querySelector(`.bx-item[data-key="${it.key}"]`);
      if (!el) continue;
      const locked = isLocked(it.type);
      el.classList.add('mk');
      el.classList.toggle('locked', locked);
      el.classList.toggle('owned', !locked);
      if (!el.querySelector('.tag')) el.insertAdjacentHTML('beforeend', `<b class="tag"><i class="coin"></i>${PIECES[it.type].price}</b>`);
      const lk = el.querySelector('.lk');
      if (locked && !lk) el.insertAdjacentHTML('beforeend', `<b class="lk">${LOCK}</b>`);
      if (!locked && lk && !el.classList.contains('pop')) lk.remove();
    }
  }
  wallet.onChange(() => { decorate(); if (card) fill(card.type, card.img); });

  function close() { card?.el.remove(); card = null; }

  function fill(type, img) {
    const def = PIECES[type];
    const need = Math.max(0, def.price - wallet.balance());
    card.el.innerHTML = `<button class="x" aria-label="Close">×</button>
      <div class="eyebrow">The Felt Market</div>
      <img alt="" src="${img || ''}">
      <h3>${def.label}</h3>
      <p>${def.blurb || ''}</p>
      <button class="go${need ? ' short' : ''}">${need ? `You need ${need} more coin${need === 1 ? '' : 's'}` : `Unlock for <i class="coin"></i>${def.price} coins`}</button>
      ${need ? `<div class="earn">${EARN}</div>` : '<div class="earn">Unlock once, then place it as often as you like.</div>'}`;
    card.el.querySelector('.x').onclick = close;
    card.el.querySelector('.go').onclick = () => unlock(type, need);
  }

  async function unlock(type, need) {
    if (!card || card.busy) return;
    if (need) { card.el.classList.remove('nope'); void card.el.offsetWidth; card.el.classList.add('nope'); return; }
    card.busy = true;
    card.el.querySelector('.go').classList.add('busy');
    const r = await wallet.buy(marketId(type));
    if (!card) return;
    card.busy = false;
    if (!r.ok) { fill(type, card.img); card.el.classList.add('nope'); return; }
    // the moment: the lock pops off the tray card, sparkles fly from the card, a rising chime
    sound.play('unlock');
    const el = tray.querySelector(`.bx-item[data-key="place:${type}:"]`);
    if (el) { el.classList.add('pop'); setTimeout(() => { el.classList.remove('pop'); decorate(); }, 750); }
    const go = card.el.querySelector('.go');
    sparkle(go.getBoundingClientRect());
    if (el) sparkle(el.getBoundingClientRect(), 10);
    card.el.classList.add('done');
    go.className = 'go';
    go.textContent = 'Yours! Place it on your land';
    go.onclick = close;
    card.el.querySelector('.earn').textContent = 'Drag it up from the tray, or tap your land.';
    on.unlocked(type);
    setTimeout(() => { if (card?.type === type) close(); }, 2600);
  }

  function sparkle(rect, n = 18) {
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = `mk-spark${i % 3 === 1 ? ' s' : i % 3 === 2 ? ' t' : ''}`;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = 50 + Math.random() * 70;
      s.style.left = `${cx - 5}px`;
      s.style.top = `${cy - 5}px`;
      s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      s.style.setProperty('--dy', `${Math.sin(a) * d - 20}px`);
      s.style.animationDelay = `${Math.random() * 0.12}s`;
      document.body.append(s);
      setTimeout(() => s.remove(), 1200);
    }
  }

  return {
    decorate,
    close,
    get open() { return !!card; },
    /** The unlock card for a locked piece. `img` is its tray thumbnail. */
    offer(type, img) {
      close();
      const el = document.createElement('div');
      el.className = 'mk-card';
      el.style.setProperty('--h', `${tray.offsetHeight}px`);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.append(el);
      card = { el, type, img };
      fill(type, img);
    },
  };
}
