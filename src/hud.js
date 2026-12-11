// The on-screen bits: joining, zoom, time of day, who's here, coins, emotes.
import { COLORS } from './people/kinds.js';
import { TIMES } from './look.js';
import { loadProfile, saveProfile, cleanProfile } from './profile.js';

const $ = (s) => document.querySelector(s);

/**
 * Asks only for a name and a color; you arrive as a wisp. Resolves at once if you've been here before.
 * `invitedBy` (from an invite link) greets you by your friend's name. A `testAs` player invited this way
 * sees the screen too, with that name filled in, and nothing is saved.
 */
export function askWhoYouAre({ invitedBy = '', testAs = '' } = {}) {
  const saved = loadProfile();
  if (saved && !(invitedBy && testAs)) return Promise.resolve(saved);
  const pick = { name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
  const box = $('#who');
  box.hidden = false;
  if (invitedBy) {
    box.querySelector('h1').textContent = `${invitedBy} invited you to the block.`;
    box.querySelector('p').textContent = `You’ll arrive right beside ${invitedBy}, as a wisp: a small floating glow. Pick a name and a glow, and you’re in.`;
    box.querySelector('button[type=submit]').textContent = `Join ${invitedBy}`;
  }
  const name = $('#who-name');
  if (invitedBy && testAs) name.value = testAs;
  const colors = $('#who-colors');
  colors.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.setProperty('--c', c);
    b.setAttribute('aria-label', c);
    b.setAttribute('aria-pressed', c === pick.color);
    b.onclick = () => { pick.color = c; colors.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', x === b)); };
    colors.append(b);
  }
  setTimeout(() => name.focus(), 50);
  return new Promise((resolve) => {
    $('#who-form').onsubmit = (e) => {
      e.preventDefault();
      const me = cleanProfile({ name: name.value, color: pick.color, kind: 'wisp' });
      if (!(invitedBy && testAs)) saveProfile(me); // an invited test player never overwrites your real profile
      box.hidden = true;
      resolve(me);
    };
  });
}

export const EMOTES = { bounce: 'Bounce', spin: 'Spin', wave: 'Wave', brighten: 'Brighten' };

let zoomCb, timeCb, phoneCb, meCb, emoteCb, coinAnim;
export const hud = {
  onZoom(f) { zoomCb = f; },
  onTime(f) { timeCb = f; },
  onPhone(f) { phoneCb = f; },
  onChangeMe(f) { meCb = f; },
  onEmote(f) { emoteCb = f; },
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
    $('#coins').onclick = () => meCb?.();

    // emotes: a chip opens four; keys 1–4 on a keyboard
    const list = $('#emotes');
    const toggle = $('#emote');
    Object.entries(EMOTES).forEach(([k, label], i) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.innerHTML = `${label} <kbd>${i + 1}</kbd>`;
      b.onclick = () => emoteCb?.(k);
      list.append(b);
    });
    toggle.onclick = () => { const on = list.hidden; list.hidden = !on; toggle.setAttribute('aria-pressed', on); };
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = Object.keys(EMOTES)[+e.key - 1];
      if (k) emoteCb?.(k);
    });
    $('#hud').hidden = false;
  },
  /** The coin count ticks up (or down) to `n`; a gain makes the chip hop. */
  setCoins(n) {
    const el = $('#coins-n'), chip = $('#coins');
    const from = +el.textContent || 0;
    cancelAnimationFrame(coinAnim);
    if (n > from) { chip.classList.remove('hop'); void chip.offsetWidth; chip.classList.add('hop'); }
    const t0 = performance.now(), ms = Math.min(900, 120 + Math.abs(n - from) * 60);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = Math.round(from + (n - from) * (1 - (1 - k) ** 3));
      if (k < 1) coinAnim = requestAnimationFrame(step);
    };
    coinAnim = requestAnimationFrame(step);
  },
  setCount(n) { $('#count').textContent = n === 1 ? 'Just you here' : `${n} here`; },
  setStatus(s) { $('#status').textContent = s === 'online' ? '' : ' · reconnecting…'; },
  setRoom(r) { $('#room').textContent = r; },
  setStats(s) { $('#stats').textContent = s; },
};
