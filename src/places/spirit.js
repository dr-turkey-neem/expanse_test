// Speaking with the temple's spirit: a quiet paper card at the bottom of the screen. The spirit's line on
// top, three or four felt choices under it. The words come from the server (server/spirit.js); this only
// shows them and sends your choice. src/places/temple.js opens it from the "Speak with the spirit" button.

const CSS = `
#sp{position:fixed;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 14px);transform:translateX(-50%);z-index:7;width:min(440px,calc(100% - 20px));
  background:#fbf3e1;border-radius:22px;padding:18px 18px 14px;box-shadow:0 10px 34px #3a1f1855;outline:1.5px dashed #d9a85c;outline-offset:-7px;
  font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#3b2a26;animation:sp-in .45s cubic-bezier(.2,.9,.3,1.15)}
#sp[hidden]{display:none}
#sp .sp-who{display:flex;align-items:center;gap:10px;font-weight:750;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#8e3a33;margin-bottom:6px}
#sp .sp-orb{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle,#fff6d8 0,#ffd27e 45%,#ffb25c00 72%);box-shadow:0 0 14px #ffc777;animation:sp-breathe 4.5s ease-in-out infinite}
#sp .sp-line{font-family:Georgia,"Iowan Old Style",serif;font-size:17px;line-height:1.45;min-height:2.9em;margin:2px 2px 12px;transition:opacity .35s}
#sp .sp-ch{display:flex;flex-wrap:wrap;gap:8px}
#sp .sp-ch button{flex:1 1 calc(50% - 8px);min-height:42px;border:0;border-radius:16px;padding:8px 12px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;
  color:#3b2a26;background:#f1dcb6;box-shadow:inset 0 -3px 0 #0001;outline:1.5px dashed #c99a55;outline-offset:-5px}
#sp .sp-ch button:nth-child(2){background:#e9d0c8}
#sp .sp-ch button:nth-child(3){background:#d8e2c8}
#sp .sp-ch button:nth-child(4){background:#d4dfe9}
#sp .sp-ch button:active{transform:scale(.97)}
#sp .sp-ch button:disabled{opacity:.55}
#sp .sp-bye{position:absolute;top:10px;right:12px;border:0;background:none;font:inherit;font-size:13px;font-weight:700;color:#8e3a33;cursor:pointer;padding:6px}
@keyframes sp-in{from{opacity:0;transform:translateX(-50%) translateY(14px)}}
@keyframes sp-breathe{50%{transform:scale(1.18);box-shadow:0 0 22px #ffc777}}
`;

const CHOICES = [
  ['bless', 'Ask for a blessing'],
  ['block', 'Ask about the block'],
  ['riddle', 'Ask a riddle'],
  ['silence', 'Sit in silence'],
];

export function createSpirit({ net, onMood = () => {} }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'sp';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Speaking with the temple’s spirit');
  el.innerHTML = `<div class="sp-who"><span class="sp-orb"></span>The temple’s spirit</div><button class="sp-bye">Leave</button><div class="sp-line" aria-live="polite"></div><div class="sp-ch"></div>`;
  document.body.append(el);
  const line = el.querySelector('.sp-line'), ch = el.querySelector('.sp-ch');
  let waiting = false;

  const ask = (q, extra = {}) => {
    if (waiting) return;
    waiting = true;
    for (const b of ch.querySelectorAll('button')) b.disabled = true;
    line.style.opacity = 0.35;
    net.send({ t: 'temple', a: 'spirit', q, ...extra });
    setTimeout(() => { if (waiting) { waiting = false; show({ line: 'The light flickers… ask again?' }); } }, 6000);
  };
  function buttons(list) {
    ch.innerHTML = '';
    for (const [label, fn] of list) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      ch.append(b);
    }
  }
  function show(m) {
    waiting = false;
    line.textContent = m.line || '…';
    line.style.opacity = 1;
    if (m.riddle) buttons(m.riddle.opts.map((o, k) => [o, () => ask('answer', { id: m.riddle.id, k })]));
    else buttons(CHOICES.map(([q, label]) => [label, () => ask(q)]));
  }
  el.querySelector('.sp-bye').onclick = () => api.close();

  const api = {
    get active() { return !el.hidden; },
    open() {
      if (!el.hidden) return;
      el.hidden = false;
      line.textContent = '';
      buttons([]);
      ask('hello');
    },
    close() { el.hidden = true; waiting = false; },
    onMessage(m) {
      if (el.hidden) return;
      show(m);
      onMood(m.mood);
    },
  };
  return api;
}
