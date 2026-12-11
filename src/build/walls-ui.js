// How you see walls, like The Sims: Walls up, Cutaway, Walls down. Three small buttons in the
// top bar, there while you walk and while you build; V steps through them. Only your own view
// changes, and it's remembered for your next visit.
import { WALL_VIEWS } from './view.js';

const KEY = 'expanse.walls';
const LABEL = { up: 'Walls up', cutaway: 'Cutaway', down: 'Walls down' };
const ICON = {
  // a little room: all four walls standing, the front ones cut low, or every wall a stub
  up: '<path d="M3.5 18.5V9l8.5-4.5L20.5 9v9.5z" fill="#fff6" /><path d="M3.5 18.5V9l8.5-4.5L20.5 9v9.5zM12 4.5v14"/>',
  cutaway: '<path d="M3.5 13V9l8.5-4.5L20.5 9v4" /><path d="M3.5 18.5v-3h17v3z" fill="currentColor"/>',
  down: '<path d="M3.5 18.5v-3h17v3z" fill="currentColor"/><path d="M6 12.5h12" stroke-dasharray="2 2.2"/>',
};
const CSS = `
#walls{display:flex;gap:2px;background:#fffef9e6;border:1px solid #0000001a;border-radius:20px;padding:2px;backdrop-filter:blur(8px)}
#walls button{display:flex;align-items:center;gap:5px;border:0;background:none;border-radius:16px;padding:5px 10px;font:inherit;font-size:13px;font-weight:600;color:var(--ink,#243b37);cursor:pointer;-webkit-tap-highlight-color:transparent}
#walls button[aria-pressed=true]{background:var(--green,#245e50);color:#fff}
#walls svg{width:18px;height:18px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round}
@media (max-width:640px){#walls .w{display:none}#walls button{padding:6px 9px}}
`;

export function load() {
  try { const m = localStorage.getItem(KEY); return WALL_VIEWS.includes(m) ? m : 'cutaway'; } catch { return 'cutaway'; }
}

/** `on(mode)` is told the mode at once and on every change. */
export function createWallsUI(on, flash = () => {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'walls';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Walls (V)');
  for (const m of WALL_VIEWS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.walls = m;
    b.title = `${LABEL[m]} (V)`;
    b.setAttribute('aria-label', LABEL[m]);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[m]}</svg><span class="w">${LABEL[m]}</span>`;
    b.onclick = () => set(m);
    el.append(b);
  }
  // in the top bar, after the zoom chips (phones hide those while building; this stays)
  const bar = document.querySelector('#hud .bar.top');
  const zoom = bar?.querySelector('.group');
  if (zoom) zoom.after(el);
  else (bar || document.body).append(el);
  el.addEventListener('pointerdown', (e) => e.stopPropagation());

  let mode = load();
  function set(m, say = false) {
    mode = m;
    try { localStorage.setItem(KEY, m); } catch {}
    el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.walls === m));
    on(m);
    if (say) flash(LABEL[m]);
  }
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea') || e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'v') return;
    set(WALL_VIEWS[(WALL_VIEWS.indexOf(mode) + 1) % WALL_VIEWS.length], true);
  });
  set(mode);
  return { set, get mode() { return mode; } };
}
