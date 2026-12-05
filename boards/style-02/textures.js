// Procedural textures drawn on canvas, one family per direction. No downloaded assets.
// Most are near-white "relief" maps that multiply a material's own color, so one
// texture serves every color of a direction.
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
function make(name, size, draw, { srgb = true, repeat = true } = {}) {
  if (cache.has(name)) return cache.get(name);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, rng(name.length * 977 + name.charCodeAt(0) * 31));
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(name, t);
  return t;
}

/** A texture with its own repeat, sharing the canvas with the cached one. */
export function tex(name, rx = 1, ry = rx) {
  const base = painters[name] ? make(name, sizes[name] || 256, painters[name], opts[name]) : null;
  if (!base) throw new Error(`no texture ${name}`);
  if (rx === 1 && ry === 1) return base;
  const t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

// draw something so it wraps seamlessly: repeat it on the neighbouring tiles
function wrap(g, n, x, y, fn) {
  for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) fn(x + dx, y + dy);
}

function stroke(g, n, r, x, y, ang, len, w, col) {
  wrap(g, n, x, y, (px, py) => {
    g.save();
    g.translate(px, py);
    g.rotate(ang);
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, (r() - 0.5) * w * 1.5, len / 2, 0);
    g.stroke();
    g.restore();
  });
}

const sizes = { patch: 512, brushGround: 512, brushWall: 256, brushDab: 256, felt: 256, feltBump: 256, stitch: 256, clay: 256, clayBump: 256, woodToy: 256, mottle: 512 };
const opts = { feltBump: { srgb: false }, clayBump: { srgb: false } };

const painters = {
  // ---------- gouache: brush marks ----------
  brushGround(g, n, r) {
    g.fillStyle = grey(232);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 900; i++) {
      const v = 200 + Math.floor(r() * 55);
      stroke(g, n, r, r() * n, r() * n, (r() - 0.5) * 1.2, 18 + r() * 46, 5 + r() * 10, grey(v, 0.28 + r() * 0.3));
    }
  },
  brushWall(g, n, r) {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 420; i++) {
      const v = 205 + Math.floor(r() * 50);
      stroke(g, n, r, r() * n, r() * n, Math.PI / 2 + (r() - 0.5) * 0.35, 20 + r() * 40, 4 + r() * 7, grey(v, 0.3 + r() * 0.3));
    }
  },
  brushDab(g, n, r) {
    g.fillStyle = grey(225);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 700; i++) {
      const v = 180 + Math.floor(r() * 75);
      stroke(g, n, r, r() * n, r() * n, r() * Math.PI, 6 + r() * 12, 5 + r() * 7, grey(v, 0.45 + r() * 0.35));
    }
  },

  // ---------- felt and clay ----------
  felt(g, n, r) {
    g.fillStyle = grey(228);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) {
      const v = 190 + Math.floor(r() * 65);
      stroke(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 7, 0.6 + r() * 0.8, grey(v, 0.5));
    }
  },
  feltBump(g, n, r) {
    g.fillStyle = grey(128);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) {
      const v = 80 + Math.floor(r() * 120);
      stroke(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 7, 0.7 + r() * 0.9, grey(v, 0.6));
    }
  },
  // felt with a running stitch around the edge (for patches: lawns, hedges, roofs)
  stitch(g, n, r) {
    painters.felt(g, n, r);
    g.strokeStyle = grey(255, 0.85);
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.strokeRect(10, 10, n - 20, n - 20);
    g.setLineDash([]);
  },
  // felt patchwork: four patches of slightly different felt, stitched together
  patch(g, n, r) {
    const h = n / 2;
    [[0, 0, 238], [h, 0, 214], [0, h, 222], [h, h, 246]].forEach(([x, y, v]) => {
      g.fillStyle = grey(v);
      g.fillRect(x, y, h, h);
    });
    for (let i = 0; i < 16000; i++) {
      const v = 175 + Math.floor(r() * 80);
      stroke(g, n, r, r() * n, r() * n, r() * Math.PI, 3 + r() * 8, 0.7 + r() * 1, grey(v, 0.35));
    }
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
  clay(g, n, r) {
    g.fillStyle = grey(238);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 160; i++) {
      const x = r() * n, y = r() * n, rad = 6 + r() * 18;
      wrap(g, n, x, y, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        const v = 215 + Math.floor(r() * 40);
        gr.addColorStop(0, grey(v, 0.5));
        gr.addColorStop(1, grey(v, 0));
        g.fillStyle = gr;
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      });
    }
  },
  clayBump(g, n, r) {
    g.fillStyle = grey(128);
    g.fillRect(0, 0, n, n);
    // thumb presses: soft ovals with a ridge
    for (let i = 0; i < 70; i++) {
      const x = r() * n, y = r() * n, rad = 8 + r() * 16;
      wrap(g, n, x, y, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        gr.addColorStop(0, grey(100, 0.6));
        gr.addColorStop(0.75, grey(128, 0.2));
        gr.addColorStop(0.9, grey(160, 0.5));
        gr.addColorStop(1, grey(128, 0));
        g.fillStyle = gr;
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      });
    }
  },
  woodToy(g, n, r) {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 60; i++) {
      const y = r() * n;
      g.strokeStyle = grey(200 + Math.floor(r() * 40), 0.5);
      g.lineWidth = 1 + r() * 2.5;
      g.beginPath();
      for (let x = 0; x <= n; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 4);
      g.stroke();
    }
  },

  // ---------- spirit world: soft mottled ground ----------
  mottle(g, n, r) {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 260; i++) {
      const x = r() * n, y = r() * n, rad = 20 + r() * 60;
      wrap(g, n, x, y, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        const v = 205 + Math.floor(r() * 50);
        gr.addColorStop(0, grey(v, 0.35));
        gr.addColorStop(1, grey(v, 0));
        g.fillStyle = gr;
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      });
    }
  },
};

// ---------- glow sprites (not tiled) ----------
const glowCache = new Map();
export function glowTex(kind) {
  if (glowCache.has(kind)) return glowCache.get(kind);
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  const r = rng(kind.length * 131);
  const h = n / 2;
  if (kind === 'soft') {
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.15)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  } else if (kind === 'brush') {
    // a painted glow: a ring of soft dabs, ragged at the edge
    for (let i = 0; i < 140; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.8) * h * 0.85;
      const x = h + Math.cos(a) * d, y = h + Math.sin(a) * d;
      const rad = 6 + r() * 12;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const al = 0.22 * (1 - d / h);
      gr.addColorStop(0, `rgba(255,255,255,${al})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const gr = g.createRadialGradient(h, h, 0, h, h, h * 0.45);
    gr.addColorStop(0, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  } else if (kind === 'rings') {
    // a drawn glow: flat rings like a picture book's light
    for (const [rad, al] of [[0.92, 0.18], [0.66, 0.28], [0.42, 0.5]]) {
      g.fillStyle = `rgba(255,255,255,${al})`;
      g.beginPath();
      g.arc(h, h, h * rad, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'mote') {
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.2, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  } else if (kind === 'mist') {
    const m = 256;
    c.width = c.height = m;
    const r2 = rng(77);
    for (let i = 0; i < 90; i++) {
      const x = r2() * m, y = r2() * m, rad = 30 + r2() * 70;
      wrap(g, m, x, y, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        gr.addColorStop(0, 'rgba(255,255,255,0.22)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      });
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'mist') t.wrapS = t.wrapT = THREE.RepeatWrapping;
  glowCache.set(kind, t);
  return t;
}

/** Light steps for toon shading: how many bands, and how soft between them. */
export function rampTex(steps, soft = false) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => data.set([v * 255, v * 255, v * 255, 255], i * 4));
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = soft ? THREE.LinearFilter : THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
