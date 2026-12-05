// The on-screen bits: who you are, zoom, time of day, who's here.
import { KINDS, COLORS } from './people/kinds.js';
import { TIMES } from './look.js';

const $ = (s) => document.querySelector(s);
const KEY = 'expanse.me';

/** Asks for a name, a kind and a color (remembered); resolves at once if already known. */
export function askWhoYouAre(force = false) {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved && !force) return Promise.resolve(saved);
  const pick = { name: saved?.name || '', kind: saved?.kind || 'grownup', color: saved?.color || COLORS[0] };
  const box = $('#who');
  box.hidden = false;
  const name = $('#who-name');
  name.value = pick.name;
  const kinds = $('#who-kinds');
  kinds.innerHTML = '';
  for (const [k, v] of Object.entries(KINDS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kind';
    b.innerHTML = `<b>${v.label}</b><span>${v.blurb}</span>`;
    b.setAttribute('aria-pressed', k === pick.kind);
    b.onclick = () => { pick.kind = k; kinds.querySelectorAll('.kind').forEach((x) => x.setAttribute('aria-pressed', x === b)); };
    kinds.append(b);
  }
  const colors = $('#who-colors');
  colors.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('aria-label', c);
    b.setAttribute('aria-pressed', c === pick.color);
    b.onclick = () => { pick.color = c; colors.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', x === b)); };
    colors.append(b);
  }
  setTimeout(() => name.focus(), 50);
  return new Promise((resolve) => {
    $('#who-form').onsubmit = (e) => {
      e.preventDefault();
      pick.name = name.value.trim().slice(0, 24) || 'Someone';
      localStorage.setItem(KEY, JSON.stringify(pick));
      box.hidden = true;
      resolve({ ...pick });
    };
  });
}

let zoomCb, timeCb, phoneCb, meCb;
export const hud = {
  onZoom(f) { zoomCb = f; },
  onTime(f) { timeCb = f; },
  onPhone(f) { phoneCb = f; },
  onChangeMe(f) { meCb = f; },
  init({ time, phone }) {
    document.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => zoomCb?.(b.dataset.zoom)));
    const times = $('#times');
    for (const [k, v] of Object.entries(TIMES)) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = v.label;
      b.dataset.time = k;
      b.setAttribute('aria-pressed', k === time);
      b.onclick = () => { times.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); timeCb?.(k); };
      times.append(b);
    }
    const ph = $('#phone');
    ph.setAttribute('aria-pressed', phone);
    ph.onclick = () => { const on = ph.getAttribute('aria-pressed') !== 'true'; ph.setAttribute('aria-pressed', on); phoneCb?.(on); };
    $('#me').onclick = () => meCb?.();
    $('#hud').hidden = false;
  },
  setCount(n) { $('#count').textContent = n === 1 ? 'Just you here' : `${n} here`; },
  setStatus(s) { $('#status').textContent = s === 'online' ? '' : ' · reconnecting…'; },
  setRoom(r) { $('#room').textContent = r; },
  setStats(s) { $('#stats').textContent = s; },
};
