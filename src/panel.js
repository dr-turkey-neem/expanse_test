// The "You" panel: your name, your form (wisp, or a body you've grown), color, and your wisp's looks.
// Every choice shows at once on you in the world; the panel only picks.
import { KINDS, COLORS } from './people/kinds.js';
import { WISP_LOOKS } from './people/wisp.js';
import { BODIES, COINS, WISP, BLOCK } from './config.js';
import { wallet } from './wallet.js';
import { ownsForm } from './profile.js';
import { hostKey, resetBlock } from './host.js';

const $ = (s) => document.querySelector(s);
const INK = '#1d1d1f';

// ---------- little drawings for the buttons ----------

const svg = (body) => `<svg viewBox="0 0 44 44" aria-hidden="true">${body}</svg>`;
const ovals = (cx, cy, s = 1) => `<ellipse cx="${cx - 4 * s}" cy="${cy - 1}" rx="${1.3 * s}" ry="${2 * s}" fill="${INK}"/><ellipse cx="${cx + 4 * s}" cy="${cy - 1}" rx="${1.3 * s}" ry="${2 * s}" fill="${INK}"/>`;
const orb = (c, cx = 22, cy = 22, r = 10) => `<circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="${c}" opacity=".22"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/>`;

const ART = {
  glow: {
    soft: (c) => svg(`<circle cx="22" cy="22" r="13" fill="${c}" opacity=".14"/><circle cx="22" cy="22" r="10" fill="${c}"/>${ovals(22, 22)}`),
    glowing: (c) => svg(`<circle cx="22" cy="22" r="16" fill="${c}" opacity=".25"/><circle cx="22" cy="22" r="10" fill="${c}"/>${ovals(22, 22)}`),
    radiant: (c) => svg(`<circle cx="22" cy="22" r="20" fill="${c}" opacity=".18"/><circle cx="22" cy="22" r="15" fill="${c}" opacity=".3"/><circle cx="22" cy="22" r="10" fill="${c}"/><circle cx="22" cy="22" r="10" fill="#fff" opacity=".25"/>${ovals(22, 22)}`),
  },
  trail: {
    comet: (c) => svg(`<path d="M29 15 L5 22 L29 29 Z" fill="${c}" opacity=".35"/>${orb(c, 29, 22, 8)}${ovals(31, 22, 0.8)}`),
    stardust: (c) => svg(`<circle cx="15" cy="19" r="1.8" fill="${c}"/><circle cx="9" cy="25" r="1.4" fill="${c}" opacity=".7"/><circle cx="17" cy="27" r="1.5" fill="${c}" opacity=".85"/><circle cx="5" cy="19" r="1" fill="${c}" opacity=".5"/>${orb(c, 29, 22, 8)}${ovals(31, 22, 0.8)}`),
    ribbon: (c) => svg(`<path d="M4 26 Q 10 17 16 24 T 28 22" stroke="${c}" stroke-width="4.5" fill="none" stroke-linecap="round" opacity=".45"/>${orb(c, 29, 22, 8)}${ovals(31, 22, 0.8)}`),
    calm: (c) => svg(`${orb(c, 29, 22, 8)}${ovals(31, 22, 0.8)}`),
  },
  eyes: {
    ovals: (c) => svg(`<circle cx="22" cy="22" r="16" fill="${c}"/><ellipse cx="17" cy="20" rx="2" ry="3.1" fill="${INK}"/><ellipse cx="27" cy="20" rx="2" ry="3.1" fill="${INK}"/>`),
    happy: (c) => svg(`<circle cx="22" cy="22" r="16" fill="${c}"/><path d="M14 21.5 q3 -5 6 0 M24 21.5 q3 -5 6 0" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="12.5" cy="26" r="2.6" fill="#ff8fa3" opacity=".7"/><circle cx="31.5" cy="26" r="2.6" fill="#ff8fa3" opacity=".7"/>`),
    sleepy: (c) => svg(`<circle cx="22" cy="22" r="16" fill="${c}"/><path d="M14 20 L20 21.2 M30 20 L24 21.2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`),
    sparkly: (c) => svg(`<circle cx="22" cy="22" r="16" fill="${c}"/><circle cx="17" cy="21" r="3.6" fill="${INK}"/><circle cx="27" cy="21" r="3.6" fill="${INK}"/><circle cx="18.2" cy="19.6" r="1.2" fill="#fff"/><circle cx="28.2" cy="19.6" r="1.2" fill="#fff"/>`),
  },
  hat: {
    none: (c) => svg(`${orb(c, 22, 26, 10)}${ovals(22, 26)}`),
    leaf: (c) => svg(`${orb(c, 22, 26, 10)}${ovals(22, 26)}<path d="M22 16 L22 10" stroke="#5a7a35" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="26.5" cy="8.5" rx="5.2" ry="2.2" transform="rotate(-28 26.5 8.5)" fill="#76b555"/><ellipse cx="18.5" cy="10" rx="3.6" ry="1.7" transform="rotate(32 18.5 10)" fill="#76b555"/>`),
    tophat: (c) => svg(`${orb(c, 22, 26, 10)}${ovals(22, 26)}<g transform="rotate(-14 22 15)"><rect x="14" y="14" width="16" height="2.4" rx="1.2" fill="#2c2633"/><rect x="17.2" y="4" width="9.6" height="11" rx="1.2" fill="#2c2633"/><rect x="17.2" y="11.6" width="9.6" height="2.4" fill="${c}"/></g>`),
    halo: (c) => svg(`${orb(c, 22, 26, 10)}${ovals(22, 26)}<ellipse cx="22" cy="8" rx="8" ry="2.6" fill="none" stroke="#f2c14e" stroke-width="2.2"/>`),
  },
};

const SKIN = '#e2b48e';
const FORM_ART = {
  wisp: (c) => svg(`${orb(c, 22, 22, 11)}${ovals(22, 22, 1.1)}`),
  toy: (c) => svg(`<rect x="17.5" y="32" width="3.6" height="7" rx="1.8" fill="#3a4a5a"/><rect x="22.9" y="32" width="3.6" height="7" rx="1.8" fill="#3a4a5a"/><rect x="14.5" y="23" width="15" height="11" rx="5" fill="${c}"/><circle cx="22" cy="14" r="9.5" fill="${SKIN}"/><circle cx="18.5" cy="14.5" r="1.1" fill="${INK}"/><circle cx="25.5" cy="14.5" r="1.1" fill="${INK}"/>`),
  grownup: (c) => svg(`<rect x="18" y="27" width="3.4" height="14" rx="1.7" fill="#3a4a5a"/><rect x="22.6" y="27" width="3.4" height="14" rx="1.7" fill="#3a4a5a"/><rect x="16.5" y="13" width="11" height="16" rx="4.5" fill="${c}"/><rect x="13.5" y="14" width="3" height="12" rx="1.5" fill="${c}"/><rect x="27.5" y="14" width="3" height="12" rx="1.5" fill="${c}"/><circle cx="22" cy="8" r="4.6" fill="${SKIN}"/>`),
};

const SECTION_TITLES = { glow: 'Glow', trail: 'Trail', eyes: 'Eyes', hat: 'On top' };

/**
 * `me` is your profile (it's changed only through `onChange(patch, how)`, which the caller applies:
 * how = 'unlock' | 'switch' | undefined). `onOpen` / `onClose` let the camera come closer.
 */
export function createPanel({ me, onChange, onOpen, onClose }) {
  const panel = $('#panel');
  const name = $('#p-name');
  const forms = $('#p-forms');
  const colors = $('#p-colors');
  const looks = $('#p-looks');
  const note = $('#p-note');
  let busyUntil = 0;

  // forms
  for (const k of Object.keys(KINDS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'form';
    b.dataset.kind = k;
    b.innerHTML = `<span class="art"></span><b>${KINDS[k].label}</b><span class="tag"></span>`;
    b.onclick = () => pickForm(k, b);
    forms.append(b);
  }
  // colors
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.setProperty('--c', c);
    b.dataset.color = c;
    b.setAttribute('aria-label', c);
    b.onclick = () => onChange({ color: c });
    colors.append(b);
  }
  // the wisp's looks: one row per choice in WISP_LOOKS
  for (const [group, opts] of Object.entries(WISP_LOOKS)) {
    const sec = document.createElement('section');
    sec.innerHTML = `<h2>${SECTION_TITLES[group] || group}</h2><div class="opts"></div>`;
    const row = sec.querySelector('.opts');
    for (const [k, label] of Object.entries(opts)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.dataset.group = group;
      b.dataset.key = k;
      b.innerHTML = `<span class="art"></span><span>${label}</span>`;
      b.onclick = () => onChange({ look: { ...me.look, [group]: k } });
      row.append(b);
    }
    looks.append(sec);
  }

  name.onchange = () => onChange({ name: name.value });
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  $('#p-done').onclick = () => close();
  $('#p-dev').textContent = `+${COINS.devGift} coins`;
  $('#p-dev').onclick = () => wallet.earn();
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  wallet.onChange(render);

  // Host: only in a browser that holds the reset key (pasted on /host). The server checks the key each time.
  const room = new URLSearchParams(location.search).get('block') || BLOCK.room;
  const host = $('#p-host');
  let hostAsk = null, hostBusy = false;
  $('#p-host-block').textContent = room;
  for (const b of host.querySelectorAll('.host-go'))
    b.onclick = () => {
      hostAsk = { showcase: b.dataset.showcase === '1' };
      $('#p-host-q').textContent = `Are you sure? Everyone in ${room} starts over${hostAsk.showcase ? ', with the showcase' : ''}.`;
      $('#p-host-sure').hidden = false;
      hostSay('');
    };
  $('#p-host-no').onclick = () => { hostAsk = null; $('#p-host-sure').hidden = true; };
  $('#p-host-yes').onclick = async () => {
    if (!hostAsk || hostBusy) return;
    const { showcase } = hostAsk;
    hostAsk = null;
    $('#p-host-sure').hidden = true;
    hostBusy = true;
    hostSay(`Resetting ${room}…`, true);
    const r = await resetBlock(room, { showcase });
    hostBusy = false;
    hostSay(r.msg, r.ok);
    if (r.ok) toast(r.msg);
  };
  function hostSay(msg, ok) {
    const p = $('#p-host-said');
    p.textContent = msg;
    p.className = `p-note ${msg ? (ok ? 'ok' : 'bad') : ''}`;
    for (const b of host.querySelectorAll('.host-go')) b.disabled = hostBusy;
  }

  async function pickForm(k, btn) {
    if (k === me.kind || performance.now() < busyUntil) return;
    if (ownsForm(k)) {
      busyUntil = performance.now() + WISP.morph.switch * 1000;
      onChange({ kind: k }, 'switch');
      return;
    }
    const r = await wallet.buy(`body:${k}`);
    if (!r.ok) {
      btn.classList.remove('nope');
      void btn.offsetWidth; // restart the shake
      btn.classList.add('nope');
      say(r.need ? `${r.need} more coin${r.need === 1 ? '' : 's'} to grow a ${KINDS[k].label.toLowerCase()} body. Hang out with people, or have them over.` : r.msg);
      return;
    }
    busyUntil = performance.now() + WISP.morph.unlock * 1000;
    onChange({ kind: k }, 'unlock');
    toast(`You grew a ${KINDS[k].label.toLowerCase()} body. Switch back to your wisp any time.`);
  }

  let noteMsg = '', noteTimer;
  function say(s) {
    noteMsg = s;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { noteMsg = ''; render(); }, 3500);
    render();
  }

  function render() {
    if (document.activeElement !== name) name.value = me.name;
    const coins = wallet.balance();
    $('#p-coins').textContent = coins;
    for (const b of forms.children) {
      const k = b.dataset.kind;
      const owned = ownsForm(k);
      b.querySelector('.art').innerHTML = FORM_ART[k](me.color);
      b.setAttribute('aria-pressed', k === me.kind);
      b.classList.toggle('locked', !owned);
      b.classList.toggle('short', !owned && coins < BODIES[k]);
      b.querySelector('.tag').innerHTML = k === me.kind ? 'You now' : owned ? (k === 'wisp' ? 'Always yours' : 'Yours') : `<i class="coin"></i>${BODIES[k]}`;
    }
    for (const b of colors.children) b.setAttribute('aria-pressed', b.dataset.color === me.color);
    for (const b of looks.querySelectorAll('.opt')) {
      b.querySelector('.art').innerHTML = ART[b.dataset.group][b.dataset.key](me.color);
      b.setAttribute('aria-pressed', me.look[b.dataset.group] === b.dataset.key);
    }
    host.hidden = !hostKey(); // checked on each open, so a key pasted on /host shows up without a reload
    $('#p-wisp-note').hidden = me.kind === 'wisp';
    $('#p-wisp-note').textContent = `You're a ${KINDS[me.kind].label.toLowerCase()} right now. These show when you're a wisp.`;
    const anyBody = Object.keys(BODIES).some(ownsForm);
    note.textContent = noteMsg || (anyBody ? 'Switch forms any time.' : 'A wisp is a full citizen. Bodies are grown with coins, like land.');
  }

  function open() {
    render();
    panel.hidden = false;
    document.body.classList.add('panel-open');
    requestAnimationFrame(() => panel.classList.add('in'));
    onOpen?.(panel);
  }
  function close() {
    panel.classList.remove('in');
    document.body.classList.remove('panel-open');
    setTimeout(() => { if (!panel.classList.contains('in')) panel.hidden = true; }, 260);
    name.blur();
    onClose?.();
  }

  return { open, close, render, get isOpen() { return !panel.hidden && panel.classList.contains('in'); } };
}

let toastTimer;
export function toast(s) {
  const t = $('#toast');
  t.textContent = s;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('in'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('in'); setTimeout(() => (t.hidden = true), 300); }, 3600);
}
