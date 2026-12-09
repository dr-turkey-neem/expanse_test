// Two small controls for building, kept apart from the tray's own code (ui.js):
//   the kit picker   a row of chips at the top of the Build tab (Cottage, Castle, Glass & steel…)
//   the storeys      ▲ / ▼ with "Ground", "Floor 2"… on the left while you build
import { KITS, LEVELS } from './catalog.js';

const CSS = `
.bx-kits{display:flex;gap:6px;padding:0 12px 6px;overflow-x:auto;scrollbar-width:none;touch-action:pan-x}
.bx-kits::-webkit-scrollbar{display:none}
.bx-kits button{flex:0 0 auto;border:1px solid #0000001a;background:#fffef9;border-radius:14px;padding:5px 12px;font-weight:650;font-size:13px;color:#3d4a44}
.bx-kits button[aria-pressed=true]{background:#e0a43c;border-color:#e0a43c;color:#2b1d05}
.bx-kits .lbl{flex:0 0 auto;align-self:center;font-size:12px;color:#59645d;font-weight:600;padding-right:2px}
.bx-lv{position:absolute;left:12px;top:50%;transform:translateY(-60%);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:auto;
  background:#fffef9eb;border:1px solid #0000001a;border-radius:20px;padding:6px;backdrop-filter:blur(8px);box-shadow:0 2px 10px #0002}
.bx-lv button{width:40px;height:36px;border:0;border-radius:14px;background:#245e50;color:#fff;font-size:16px;font-weight:700;line-height:1}
.bx-lv button:disabled{background:#c9cfc9;cursor:default}
.bx-lv .n{font-size:12px;font-weight:700;color:#243b37;text-align:center;min-width:52px;line-height:1.15}
.bx-lv .n small{display:block;font-weight:600;color:#59645d;font-size:10.5px}
@media (max-width:640px){.bx-lv{left:8px;padding:4px;transform:translateY(-75%)}.bx-lv button{width:36px;height:32px}.bx-kits{padding:0 8px 4px}}
`;

export const levelName = (n) => (n ? `Floor ${n + 1}` : 'Ground');

/** `tray` is the tray element; `on` = { kit(id), level(n) }. */
export function createKitsUI(tray, on) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const kits = document.createElement('div');
  kits.className = 'bx-kits';
  kits.hidden = true;
  kits.innerHTML = '<span class="lbl">Style</span>';
  for (const [id, k] of Object.entries(KITS)) {
    const b = document.createElement('button');
    b.textContent = k.label;
    b.dataset.kit = id;
    b.onclick = () => on.kit(id);
    kits.append(b);
  }
  // under the tabs, over the hint and the pieces
  tray.insertBefore(kits, tray.querySelector('.bx-hint') || tray.firstChild);

  const lv = document.createElement('div');
  lv.className = 'bx-lv';
  lv.hidden = true;
  lv.innerHTML = '<button class="up" aria-label="Up a storey" title="Up a storey (PageUp)">▲</button><div class="n"></div><button class="down" aria-label="Down a storey" title="Down a storey (PageDown)">▼</button>';
  (tray.parentElement || document.body).append(lv);
  lv.addEventListener('pointerdown', (e) => e.stopPropagation());
  const up = lv.querySelector('.up'), down = lv.querySelector('.down'), label = lv.querySelector('.n');
  let level = 0;
  up.onclick = () => on.level(level + 1);
  down.onclick = () => on.level(level - 1);

  return {
    setKit(id) { kits.querySelectorAll('[data-kit]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kit === id)); },
    showKits(show) { kits.hidden = !show; },
    showLevels(show) { lv.hidden = !show; },
    setLevel(n, built = 0) {
      level = n;
      label.innerHTML = `${levelName(n)}${built > n ? `<small>${built - n} above</small>` : ''}`;
      up.disabled = n >= LEVELS.max - 1;
      down.disabled = n <= 0;
    },
  };
}
