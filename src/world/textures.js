// Procedural textures drawn on canvas: no downloaded assets. Placeholders for the
// look only; real material sets come later.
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

function make(name, size, draw) {
  if (cache.has(name)) return cache.get(name);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache.set(name, t);
  return t;
}

function hsl(h, s, l) {
  return `hsl(${h},${s}%,${l}%)`;
}

function speckle(g, size, r, n, pick, len = 0) {
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size;
    g.fillStyle = pick(r);
    if (len) {
      g.save();
      g.translate(x, y);
      g.rotate(-0.4 + r() * 0.8);
      g.fillRect(0, 0, 1.6, len * (0.5 + r()));
      g.restore();
    } else {
      const s = 1 + r() * 2.5;
      g.fillRect(x, y, s, s);
    }
  }
}

const painters = {
  grass(g, n) {
    const r = rng(11);
    g.fillStyle = hsl(88, 24, 42);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 9000, (r) => hsl(70 + r() * 30, 16 + r() * 18, 32 + r() * 20), 6);
  },
  meadow(g, n) {
    const r = rng(12);
    g.fillStyle = hsl(70, 20, 40);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 9000, (r) => hsl(55 + r() * 35, 14 + r() * 16, 28 + r() * 22), 9);
    speckle(g, n, r, 260, (r) => (r() < 0.5 ? hsl(50, 70, 72) : hsl(0, 0, 92)));
  },
  soil(g, n) {
    const r = rng(13);
    g.fillStyle = hsl(28, 30, 30);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 5000, (r) => hsl(25 + r() * 10, 20 + r() * 15, 20 + r() * 18));
  },
  pavers(g, n) {
    const r = rng(14);
    g.fillStyle = hsl(35, 10, 52);
    g.fillRect(0, 0, n, n);
    const k = 8, s = n / k;
    for (let y = 0; y < k; y++)
      for (let x = 0; x < k; x++) {
        const off = (y % 2) * s * 0.5;
        g.fillStyle = hsl(32 + r() * 10, 10 + r() * 8, 66 + r() * 10);
        g.fillRect(((x * s + off) % n) + 2, y * s + 2, s - 4, s - 4);
        if (off) g.fillRect(-s + off + 2, y * s + 2, s - 4, s - 4);
      }
    speckle(g, n, r, 3000, (r) => `rgba(60,50,40,${0.05 + r() * 0.08})`);
  },
  cobble(g, n) {
    const r = rng(15);
    g.fillStyle = hsl(30, 12, 38);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 520; i++) {
      const x = r() * n, y = r() * n, rad = 7 + r() * 8;
      g.fillStyle = hsl(30 + r() * 12, 8 + r() * 10, 56 + r() * 16);
      g.beginPath();
      g.ellipse(x, y, rad, rad * (0.7 + r() * 0.3), r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  },
  planks(g, n) {
    const r = rng(16);
    const rows = 8, h = n / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * n;
      while (x < n) {
        const w = n * (0.35 + r() * 0.4);
        g.fillStyle = hsl(30 + r() * 6, 38 + r() * 10, 50 + r() * 10);
        g.fillRect(x, y * h, w, h - 2);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = `rgba(80,45,20,${0.08 + r() * 0.1})`;
          g.fillRect(x, y * h + r() * h, w, 1);
        }
        g.fillStyle = 'rgba(40,25,10,.45)';
        g.fillRect(x + w - 1.5, y * h, 1.5, h);
        x += w;
      }
      g.fillStyle = 'rgba(40,25,10,.5)';
      g.fillRect(0, y * h + h - 2, n, 2);
    }
  },
  plaster(g, n) {
    const r = rng(17);
    g.fillStyle = hsl(40, 30, 88);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 6000, (r) => `rgba(${120 + r() * 60},${100 + r() * 50},80,${0.04 + r() * 0.06})`);
  },
  brick(g, n) {
    const r = rng(18);
    g.fillStyle = hsl(30, 15, 72);
    g.fillRect(0, 0, n, n);
    const rows = 16, h = n / rows, w = n / 4;
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < 5; x++) {
        const off = (y % 2) * w * 0.5;
        g.fillStyle = hsl(10 + r() * 12, 40 + r() * 15, 40 + r() * 12);
        g.fillRect(x * w + off + 2, y * h + 2, w - 4, h - 3);
      }
  },
  stone(g, n) {
    const r = rng(19);
    g.fillStyle = hsl(35, 8, 60);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 4000, (r) => hsl(30, 6, 45 + r() * 30));
  },
  rug(g, n) {
    g.fillStyle = hsl(12, 45, 48);
    g.fillRect(0, 0, n, n);
    g.strokeStyle = hsl(40, 60, 80);
    g.lineWidth = n * 0.03;
    g.strokeRect(n * 0.08, n * 0.08, n * 0.84, n * 0.84);
    g.strokeStyle = hsl(200, 30, 35);
    g.lineWidth = n * 0.02;
    g.strokeRect(n * 0.16, n * 0.16, n * 0.68, n * 0.68);
    g.fillStyle = hsl(40, 60, 80);
    g.beginPath();
    g.ellipse(n / 2, n / 2, n * 0.15, n * 0.1, 0, 0, Math.PI * 2);
    g.fill();
  },
  sand(g, n) {
    const r = rng(21);
    g.fillStyle = hsl(40, 45, 72);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 7000, (r) => hsl(35 + r() * 12, 30 + r() * 20, 60 + r() * 22));
  },
  tiles(g, n) {
    const r = rng(22);
    g.fillStyle = hsl(35, 15, 70);
    g.fillRect(0, 0, n, n);
    const k = 4, s = n / k;
    for (let y = 0; y < k; y++)
      for (let x = 0; x < k; x++) {
        g.fillStyle = (x + y) % 2 ? hsl(38, 30, 88 + r() * 4) : hsl(16, 40, 55 + r() * 6);
        g.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
      }
  },
  flagstone(g, n) {
    const r = rng(23);
    g.fillStyle = hsl(30, 8, 40);
    g.fillRect(0, 0, n, n);
    const k = 3, s = n / k;
    for (let y = 0; y < k; y++)
      for (let x = 0; x < k; x++) {
        g.fillStyle = hsl(32 + r() * 10, 8 + r() * 8, 58 + r() * 12);
        g.fillRect(x * s + 3 + (y % 2) * s * 0.3 - s * 0.15, y * s + 3, s - 6, s - 6);
      }
    speckle(g, n, r, 2500, (r) => `rgba(60,50,40,${0.05 + r() * 0.1})`);
  },
  awning(g, n) {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#f3ead8' : '#2f7d6d';
      g.fillRect((i * n) / 8, 0, n / 8, n);
    }
  },
  roof(g, n) {
    const r = rng(20);
    const rows = 12, h = n / rows;
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < 9; x++) {
        g.fillStyle = hsl(12 + r() * 8, 35 + r() * 10, 36 + r() * 10);
        g.fillRect(x * (n / 8) + (y % 2) * (n / 16), y * h, n / 8 - 2, h - 2);
      }
  },
};

/** A texture by name, cloned with its own repeat so many surfaces can share an image. */
export function tex(name, rx = 1, ry = rx) {
  const base = make(name, 512, painters[name]);
  const t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

/** A sign or poster: text on a colored card. */
export function label(text, { w = 512, h = 256, bg = '#f3ead8', fg = '#243b37', sub = '', font = 'Georgia, serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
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
