// The felt drawing pad: 32×32 felt cells, twelve felt colors, an eraser and Clear. Tap or drag to
// fill. A short title and a price, and it goes up in your stall or store (server/shops.js keeps it as letters,
// never as an upload).
import { PIC, SHOPS } from './pic-rules.js';
import { paintPic } from './pics.js';

const CSS = `
#dp{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:#2b223366;backdrop-filter:blur(2px);font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2233}
#dp .dp-card{background:#5b7f6e;border-radius:22px;padding:12px;box-shadow:0 16px 60px #0006;outline:2px dashed #cfe0c899;outline-offset:-7px;max-height:calc(100% - 16px);overflow:auto;box-sizing:border-box;width:min(520px,calc(100% - 16px))}
#dp .dp-in{background:#f7efdd;border-radius:14px;padding:12px 14px 14px;display:flex;flex-direction:column;gap:10px}
#dp h2{margin:0;font:700 19px/1.2 Georgia,serif;display:flex;align-items:center}
#dp h2 button{margin-left:auto}
#dp button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border:0;border-radius:18px;padding:7px 14px;background:#fffaf0;color:#2b2233;box-shadow:0 1px 3px #0003;font-weight:600}
#dp canvas{width:100%;aspect-ratio:1;touch-action:none;border-radius:6px;box-shadow:0 0 0 6px #a7764c,0 0 0 8px #5a3d2b,0 4px 12px #0004;margin:8px 0 6px;cursor:crosshair;image-rendering:pixelated}
#dp .dp-pal{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#dp .dp-pal i{width:28px;height:28px;border-radius:50%;cursor:pointer;box-shadow:inset 0 0 0 2px #0002,0 1px 2px #0003;outline:1.5px dashed #fff8;outline-offset:-5px}
#dp .dp-pal i[aria-pressed=true]{transform:scale(1.18);box-shadow:0 0 0 3px #2b2233}
#dp .dp-pal .dp-erase{width:auto;border-radius:14px;padding:4px 10px;font-style:normal;font-size:13px;font-weight:700;background:${PIC.felt};height:auto;outline:none}
#dp label{display:flex;gap:8px;align-items:center;font-weight:600;font-size:14px}
#dp input{font:inherit;border:1.5px solid #c9b99a;border-radius:10px;padding:6px 9px;background:#fffdf7;min-width:0}
#dp input[name=title]{flex:1}
#dp input[name=price]{width:72px}
#dp .dp-go{background:#2f7d6d;color:#fbf1dc;padding:10px 20px;font-weight:700;outline:1.5px dashed #f4ead299;outline-offset:-5px}
#dp .dp-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#dp .dp-msg{color:#a3392f;font-weight:600;font-size:13px;min-height:1em}
`;

/** Opens the pad. `put({ title, px, price })` → Promise<{ ok, msg }>; the pad closes when it's ok. */
export function openDrawpad(put) {
  if (!document.getElementById('dp-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'dp-css', textContent: CSS }));
  const N = PIC.size, CELL = 12;
  const px = new Array(N * N).fill('.');
  let ink = '1', down = false;
  const el = document.createElement('div');
  el.id = 'dp';
  el.innerHTML = `<div class="dp-card"><div class="dp-in">
    <h2>Draw something to sell <button data-x aria-label="Close">✕</button></h2>
    <canvas width="${N * CELL}" height="${N * CELL}"></canvas>
    <div class="dp-pal">${PIC.colors.map((c, i) => `<i style="background:${c}" data-ink="${PIC.chars[i + 1]}" title="${c}"></i>`).join('')}<i class="dp-erase" data-ink=".">Eraser</i><button data-clear>Clear</button></div>
    <label>Title <input name="title" maxlength="${PIC.title}" placeholder="Sunset" autocomplete="off"></label>
    <div class="dp-row"><label>Price <input name="price" type="number" min="${SHOPS.min}" max="${SHOPS.max}" value="20" inputmode="numeric"> coins</label>
      <button class="dp-go" data-go>Put it up for sale</button></div>
    <div class="dp-msg"></div>
  </div></div>`;
  document.body.append(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), msg = el.querySelector('.dp-msg');
  const draw = () => paintPic(g, px.join(''), CELL);
  draw();
  const pal = el.querySelectorAll('[data-ink]');
  const pick = (k) => { ink = k; pal.forEach((b) => b.setAttribute('aria-pressed', b.dataset.ink === k)); };
  pal.forEach((b) => (b.onclick = () => pick(b.dataset.ink)));
  pick(PIC.chars[1]);
  let last = null; // the cell the stroke was last at: a quick drag fills the line between, not just the dots
  const fill = (e) => {
    const r = cv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * N), y = Math.floor(((e.clientY - r.top) / r.height) * N);
    const [x0, y0] = last || [x, y];
    const steps = Math.max(Math.abs(x - x0), Math.abs(y - y0), 1);
    let changed = false;
    for (let k = 0; k <= steps; k++) {
      const cx = Math.round(x0 + ((x - x0) * k) / steps), cy = Math.round(y0 + ((y - y0) * k) / steps);
      if (cx < 0 || cy < 0 || cx >= N || cy >= N || px[cy * N + cx] === ink) continue;
      px[cy * N + cx] = ink;
      changed = true;
    }
    last = [x, y];
    if (changed) draw();
  };
  cv.onpointerdown = (e) => { down = true; last = null; try { cv.setPointerCapture(e.pointerId); } catch {} fill(e); };
  cv.onpointermove = (e) => { if (down) fill(e); };
  cv.onpointerup = cv.onpointercancel = () => { down = false; last = null; };
  el.querySelector('[data-clear]').onclick = () => { px.fill('.'); draw(); };
  const close = () => el.remove();
  el.querySelector('[data-x]').onclick = close;
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('[data-go]').onclick = async (e) => {
    const title = el.querySelector('[name=title]').value.trim();
    const price = Math.trunc(+el.querySelector('[name=price]').value);
    if (!title) return (msg.textContent = 'Give it a title.');
    if (!(price >= SHOPS.min && price <= SHOPS.max)) return (msg.textContent = `Prices go from ${SHOPS.min} to ${SHOPS.max} coins.`);
    if (px.every((c) => c === '.')) return (msg.textContent = 'Draw something first.');
    e.target.disabled = true;
    const r = await put({ title, px: px.join(''), price });
    e.target.disabled = false;
    if (r.ok) close();
    else msg.textContent = r.msg || 'That didn’t work.';
  };
  return { close };
}
