// Procedural craft textures drawn on canvas (board 02, look C: felt and clay, plus the
// other craft materials). No downloaded assets.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();

function make(name, size, draw, { srgb = true } = {}) {
  if (cache.has(name)) return cache.get(name);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, rng(name.length * 977 + name.charCodeAt(0) * 31));
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  cache.set(name, t);
  return t;
}

// Craft textures repeat every meter or so, so far away they are squeezed hard: filtering
// them more sharply than this costs a lot for little (board 02 used 4).
let aniso = 4;
const copies = new Map(); // textures with their own repeat, shared by everyone asking for that repeat
/** Phone quality filters textures a little less sharply. */
export function setTextureQuality(phone) {
  const a = phone ? 2 : 4;
  if (a === aniso) return;
  aniso = a;
  for (const t of [...cache.values(), ...copies.values()]) { t.anisotropy = a; t.needsUpdate = true; }
}

/**
 * A craft texture by name. Most are near-white "relief" maps (board 02, look C) that
 * multiply a material's own color, so one image serves every color; `…Bump` ones are
 * height maps. Pass a repeat to get a copy with its own (shared, and the image is too).
 */
export function tex(name, rx = 1, ry = rx) {
  if (!painters[name]) throw new Error(`no texture ${name}`);
  const base = make(name, SIZES[name] || 256, painters[name], { srgb: !name.endsWith('Bump') });
  if (rx === 1 && ry === 1) return base;
  const key = `${name}@${rx}x${ry}`;
  if (!copies.has(key)) {
    const t = base.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    copies.set(key, t);
  }
  return copies.get(key);
}

const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

// draw something so it wraps seamlessly: repeat it on the neighbouring tiles
function wrap(n, x, y, fn) {
  for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) fn(x + dx, y + dy);
}

/** A short curved fiber. */
function fiber(g, n, r, x, y, ang, len, w, col) {
  const bend = (r() - 0.5) * w * 1.5;
  wrap(n, x, y, (px, py) => {
    if (px < -len || py < -len || px > n + len || py > n + len) return;
    g.save();
    g.translate(px, py);
    g.rotate(ang);
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, bend, len / 2, 0);
    g.stroke();
    g.restore();
  });
}

/** Soft round dabs (clay presses, paper crumples, card dents). */
function dab(g, n, x, y, rad, stops) {
  wrap(n, x, y, (px, py) => {
    if (px < -rad || py < -rad || px > n + rad || py > n + rad) return;
    const gr = g.createRadialGradient(px, py, 0, px, py, rad);
    for (const [at, col] of stops) gr.addColorStop(at, col);
    g.fillStyle = gr;
    g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  });
}

const fill = (g, n, v) => { g.fillStyle = grey(v); g.fillRect(0, 0, n, n); };

const SIZES = { patch: 512 };

const painters = {
  // ---------- felt: fibers every way, a stitched edge, a patchwork for lawns ----------
  felt(g, n, r) {
    fill(g, n, 228);
    for (let i = 0; i < 9000; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 7, 0.6 + r() * 0.8, grey(190 + Math.floor(r() * 65), 0.5));
  },
  feltBump(g, n, r) {
    fill(g, n, 128);
    for (let i = 0; i < 9000; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 7, 0.7 + r() * 0.9, grey(80 + Math.floor(r() * 120), 0.6));
  },
  stitch(g, n, r) {
    painters.felt(g, n, r);
    g.strokeStyle = grey(255, 0.85);
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.strokeRect(10, 10, n - 20, n - 20);
    g.setLineDash([]);
  },
  patch(g, n, r) {
    const h = n / 2;
    for (const [x, y, v] of [[0, 0, 238], [h, 0, 214], [0, h, 222], [h, h, 246]]) { g.fillStyle = grey(v); g.fillRect(x, y, h, h); }
    for (let i = 0; i < 16000; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 8, 0.7 + r(), grey(175 + Math.floor(r() * 80), 0.35));
    g.strokeStyle = grey(120, 0.55);
    g.lineWidth = 3;
    for (const p of [1, h - 1, h + 1, n - 1]) {
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, n); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(n, p); g.stroke();
    }
    g.strokeStyle = grey(255, 0.9);
    g.lineWidth = 3.5;
    g.setLineDash([12, 9]);
    for (const p of [12, h - 12, h + 12, n - 12]) {
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, n); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(n, p); g.stroke();
    }
    g.setLineDash([]);
  },
  // ---------- clay: thumb presses; and pressed clay tiles ----------
  clay(g, n, r) {
    fill(g, n, 238);
    for (let i = 0; i < 160; i++) {
      const v = 215 + Math.floor(r() * 40);
      dab(g, n, r() * n, r() * n, 6 + r() * 18, [[0, grey(v, 0.5)], [1, grey(v, 0)]]);
    }
  },
  clayBump(g, n, r) {
    fill(g, n, 128);
    for (let i = 0; i < 70; i++) dab(g, n, r() * n, r() * n, 8 + r() * 16, [[0, grey(100, 0.6)], [0.75, grey(128, 0.2)], [0.9, grey(160, 0.5)], [1, grey(128, 0)]]);
  },
  clayTile(g, n, r) {
    painters.clay(g, n, r);
    const k = 4, s = n / k;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      g.fillStyle = grey(200 + Math.floor(r() * 50), 0.35);
      g.beginPath();
      g.roundRect(x * s + 5 + r() * 2, y * s + 5 + r() * 2, s - 10, s - 10, 9);
      g.fill();
    }
    g.strokeStyle = grey(150, 0.6);
    g.lineWidth = 4;
    for (let i = 0; i <= k; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, n); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(n, i * s); g.stroke();
    }
  },
  clayTileBump(g, n, r) {
    painters.clayBump(g, n, r);
    const k = 4, s = n / k;
    g.strokeStyle = grey(40, 0.8);
    g.lineWidth = 6;
    for (let i = 0; i <= k; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, n); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(n, i * s); g.stroke();
    }
  },

  // ---------- wood: the toy kind, and the painted kind with brush marks ----------
  woodToy(g, n, r) {
    fill(g, n, 236);
    for (let i = 0; i < 60; i++) {
      const y = r() * n;
      g.strokeStyle = grey(200 + Math.floor(r() * 40), 0.5);
      g.lineWidth = 1 + r() * 2.5;
      g.beginPath();
      for (let x = 0; x <= n; x += 16) g.lineTo(x, y + Math.sin((x / n) * Math.PI * 2 + i) * 4);
      g.stroke();
    }
  },
  woodBump(g, n, r) {
    fill(g, n, 128);
    for (let i = 0; i < 50; i++) {
      const y = r() * n;
      g.strokeStyle = grey(90 + Math.floor(r() * 30), 0.5);
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      for (let x = 0; x <= n; x += 16) g.lineTo(x, y + Math.sin((x / n) * Math.PI * 2 + i) * 4);
      g.stroke();
    }
  },
  paintedWood(g, n, r) {
    painters.woodToy(g, n, r);
    for (let i = 0; i < 260; i++) fiber(g, n, r, r() * n, r() * n, (r() - 0.5) * 0.25, 24 + r() * 50, 3 + r() * 5, grey(225 + Math.floor(r() * 30), 0.35));
  },

  // ---------- cardboard: corrugated, with dents ----------
  cardboard(g, n, r) {
    fill(g, n, 232);
    const k = 16, s = n / k;
    for (let i = 0; i < k; i++) {
      const gr = g.createLinearGradient(i * s, 0, (i + 1) * s, 0);
      gr.addColorStop(0, grey(212, 0.55)); gr.addColorStop(0.5, grey(248, 0.4)); gr.addColorStop(1, grey(212, 0.55));
      g.fillStyle = gr;
      g.fillRect(i * s, 0, s, n);
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = grey(180 + Math.floor(r() * 60), 0.35); g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 12; i++) dab(g, n, r() * n, r() * n, 10 + r() * 20, [[0, grey(205, 0.35)], [1, grey(205, 0)]]);
  },
  cardboardBump(g, n, r) {
    fill(g, n, 128);
    const k = 16, s = n / k;
    for (let i = 0; i < k; i++) {
      const gr = g.createLinearGradient(i * s, 0, (i + 1) * s, 0);
      gr.addColorStop(0, grey(96)); gr.addColorStop(0.5, grey(170)); gr.addColorStop(1, grey(96));
      g.fillStyle = gr;
      g.fillRect(i * s, 0, s, n);
    }
    for (let i = 0; i < 12; i++) dab(g, n, r() * n, r() * n, 10 + r() * 20, [[0, grey(60, 0.5)], [1, grey(60, 0)]]);
  },

  // ---------- knitted wool: rows of little V stitches ----------
  knit(g, n, r) {
    fill(g, n, 210);
    const cols = 16, rows = 22, w = n / cols, h = n / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = 228 + Math.floor(r() * 27);
      for (const s of [-1, 1]) {
        g.save();
        g.translate(x * w + w / 2 + (s * w) / 4.4, y * h + h / 2);
        g.rotate(s * 0.55);
        g.fillStyle = grey(v);
        g.beginPath();
        g.ellipse(0, 0, w * 0.22, h * 0.62, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
    for (let i = 0; i < 1800; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 2 + r() * 4, 0.5, grey(255, 0.25));
  },
  knitBump(g, n, r) {
    fill(g, n, 70);
    const cols = 16, rows = 22, w = n / cols, h = n / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const s of [-1, 1]) {
      g.save();
      g.translate(x * w + w / 2 + (s * w) / 4.4, y * h + h / 2);
      g.rotate(s * 0.55);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.62);
      gr.addColorStop(0, grey(200)); gr.addColorStop(1, grey(90));
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(0, 0, w * 0.22, h * 0.62, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    void r;
  },

  // ---------- paper: fibers and soft crumples ----------
  paper(g, n, r) {
    fill(g, n, 244);
    for (let i = 0; i < 40; i++) dab(g, n, r() * n, r() * n, 20 + r() * 40, [[0, grey(226, 0.35)], [1, grey(226, 0)]]);
    for (let i = 0; i < 2600; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 2 + r() * 6, 0.4 + r() * 0.5, grey(205 + Math.floor(r() * 40), 0.4));
  },
  paperBump(g, n, r) {
    fill(g, n, 128);
    for (let i = 0; i < 26; i++) {
      // crumple creases: straight-ish lines with a soft ridge
      const x = r() * n, y = r() * n, a = r() * Math.PI, len = 40 + r() * 90;
      fiber(g, n, r, x, y, a, len, 5, grey(160, 0.35));
      fiber(g, n, r, x + 2, y + 2, a, len, 2, grey(90, 0.4));
    }
    for (let i = 0; i < 30; i++) dab(g, n, r() * n, r() * n, 20 + r() * 40, [[0, grey(110, 0.4)], [1, grey(110, 0)]]);
  },

  // ---------- cork: dense granules ----------
  cork(g, n, r) {
    fill(g, n, 222);
    for (let i = 0; i < 5200; i++) {
      const rad = 0.8 + r() * 2.6;
      g.fillStyle = grey(165 + Math.floor(r() * 90), 0.55 + r() * 0.35);
      g.beginPath();
      g.ellipse(r() * n, r() * n, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  },
  corkBump(g, n, r) {
    fill(g, n, 128);
    for (let i = 0; i < 5200; i++) {
      const rad = 0.8 + r() * 2.6;
      g.fillStyle = grey(r() < 0.5 ? 60 + Math.floor(r() * 40) : 170 + Math.floor(r() * 60), 0.6);
      g.beginPath();
      g.ellipse(r() * n, r() * n, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  },

  // ---------- the shop's awning: felt stripes in two colors ----------
  awning(g, n, r) {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f3ead8' : '#2f7d6d'; g.fillRect((i * n) / 8, 0, n / 8, n); }
    for (let i = 0; i < 7000; i++) fiber(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 7, 0.6 + r() * 0.8, grey(r() < 0.5 ? 255 : 0, 0.08));
    g.strokeStyle = grey(255, 0.7);
    g.lineWidth = 2;
    g.setLineDash([7, 6]);
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo((i * n) / 8 + 5, 0); g.lineTo((i * n) / 8 + 5, n); g.stroke(); }
    g.setLineDash([]);
  },
};

/** A sign or poster: text on a colored card. */
export function label(text, { w = 512, h = 256, bg = '#f3ead8', fg = '#243b37', sub = '', font = 'Georgia, serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // a card of felt: fibers in the background, a stitched edge
  const r = rng(w + h + text.length);
  for (let i = 0; i < (w * h) / 60; i++) fiber(g, Math.max(w, h), r, r() * w, r() * h, r() * Math.PI, 3 + r() * 6, 0.6 + r() * 0.6, i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)');
  g.save();
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  g.strokeRect(16, 16, w - 32, h - 32);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,.18)';
  g.lineWidth = 8;
  g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${Math.round(h * (sub ? 0.3 : 0.38))}px ${font}`;
  g.fillText(text, w / 2, h * (sub ? 0.4 : 0.52));
  if (sub) {
    g.font = `500 ${Math.round(h * 0.16)}px system-ui, sans-serif`;
    g.globalAlpha = 0.75;
    g.fillText(sub, w / 2, h * 0.74);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
