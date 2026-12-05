// The board page: cards, chips and the copy-my-choices summary.
import './main.js';

const labels = {
  dir: { A: 'A · Gouache', B: 'B · Spirit garden', C: 'C · Felt and clay', D: 'D · Storybook ink' },
  light: { glow: 'A glow around them', falls: 'Their light falls on things', answers: 'The world answers' },
  evening: { dusk: 'Golden dusk', blue: 'Blue hour' },
};
const titles = { dir: '01 The direction', light: "02 The wisps' light", evening: '03 The evening' };
const setters = { dir: 'setDirection', light: 'setLight', evening: 'setEvening' };

function mark(sel, attr, v) {
  document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', b.dataset[attr] === v));
}
function syncChips() {
  const s = window.board.state;
  mark('[data-dir]', 'dir', s.dir);
  mark('[data-time]', 'time', s.time);
}
function show(q, v) {
  window.board[setters[q]](v);
  document.querySelectorAll(`[data-q="${q}"] .card`).forEach((c) => c.classList.toggle('showing', c.dataset.v === v));
  syncChips();
}
function summary() {
  const lines = ['Expanse test · Style board 02 · my picks', ''];
  for (const q of Object.keys(labels)) {
    const picked = document.querySelector(`input[name="${q}"]:checked`);
    lines.push(`${titles[q]}: ${picked ? labels[q][picked.value] : '(not picked)'}`);
    const n = document.querySelector(`[data-note="${q}"]`).value.trim();
    if (n) lines.push(`  notes: ${n}`);
  }
  const g = document.querySelector('[data-note="general"]').value.trim();
  if (g) lines.push('', `Anything else: ${g}`);
  document.getElementById('summary').value = lines.join('\n');
}

document.querySelectorAll('.q').forEach((sec) => {
  const q = sec.dataset.q;
  sec.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') e.preventDefault(); // clicking the card shows; the tick box picks
      show(q, card.dataset.v);
      summary();
    });
  });
});
document.querySelectorAll('.note').forEach((n) => n.addEventListener('input', summary));
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => window.board.view(b.dataset.view)));
document.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => show('dir', b.dataset.dir)));
document.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => { window.board.setTime(b.dataset.time); syncChips(); }));
const phone = document.getElementById('phone');
phone.addEventListener('click', () => {
  const on = phone.getAttribute('aria-pressed') !== 'true';
  phone.setAttribute('aria-pressed', on);
  window.board.setPhone(on);
});
document.getElementById('copy').addEventListener('click', async () => {
  summary();
  const text = document.getElementById('summary').value;
  try { await navigator.clipboard.writeText(text); document.getElementById('copied').textContent = 'Copied.'; }
  catch { document.getElementById('summary').select(); document.getElementById('copied').textContent = 'Selected; press copy.'; }
});

// start: show A, light falls, golden dusk; nothing picked
const s = window.board.state;
phone.setAttribute('aria-pressed', s.phone);
show('light', s.light);
show('evening', s.evening);
document.querySelectorAll('[data-q="dir"] .card').forEach((c) => c.classList.toggle('showing', c.dataset.v === s.dir));
syncChips();
summary();
