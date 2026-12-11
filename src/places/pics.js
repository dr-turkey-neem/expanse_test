// Felt drawings on the page: what the server told us about each (server/shops.js), a texture per
// drawing that paints itself once the pixels arrive, and the "Framed picture" piece that shows one
// on someone's land (registered into the build drawings, src/build/draw.js, so nothing there changes).
import * as THREE from 'three';
import { DRAW } from '../build/draw.js';
import { box } from '../world/props.js';
import { craft, plain } from '../world/craft.js';
import { PIC } from './pic-rules.js';

const pics = new Map(); // id → { id, by, name, title, px, price, sold }
const textures = new Map(); // id → CanvasTexture
const mats = new Map(); // id → the picture's material (one per drawing, however often it's framed)
const wanted = new Set();
let ask = null, askTimer = 0;

/** Paints a drawing's letters onto a 2D canvas context, `cell` pixels a cell, with a little felt fuzz. */
export function paintPic(g, px, cell) {
  const n = PIC.size;
  g.fillStyle = PIC.felt;
  g.fillRect(0, 0, n * cell, n * cell);
  for (let i = 0; i < n * n; i++) {
    const k = PIC.chars.indexOf(px?.[i] ?? '.') - 1;
    if (k < 0) continue;
    g.fillStyle = PIC.colors[k];
    g.fillRect((i % n) * cell - 0.4, Math.floor(i / n) * cell - 0.4, cell + 0.8, cell + 0.8);
  }
  if (cell >= 4) { // fibers over everything, so it reads as felt and not as pixels
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n * n * 1.5; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.08)';
      g.lineWidth = 0.8;
      const x = r() * n * cell, y = r() * n * cell, a = r() * Math.PI, l = cell * (0.4 + r() * 0.6);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  }
}

/** A drawing as a data URL, for the shop panel. */
export function picURL(px, cell = 4) {
  const c = document.createElement('canvas');
  c.width = c.height = PIC.size * cell;
  paintPic(c.getContext('2d'), px, cell);
  return c.toDataURL();
}

export function picTexture(id) {
  let t = textures.get(id);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = PIC.size * 8;
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textures.set(id, t);
  const d = pics.get(id);
  paintPic(c.getContext('2d'), d?.px, 8);
  if (!d) want(id);
  return t;
}

function want(id) {
  wanted.add(id);
  clearTimeout(askTimer);
  askTimer = setTimeout(() => { if (ask && wanted.size) ask([...wanted]); wanted.clear(); }, 200);
}

export const picStore = {
  get: (id) => pics.get(id),
  /** How to ask the room for drawings we don't have (set by src/places/shops.js). */
  setAsk(f) { ask = f; if (wanted.size) want([...wanted][0]); },
  add(obj) {
    for (const [id, d] of Object.entries(obj || {})) {
      if (!d) continue;
      const had = pics.get(id);
      pics.set(id, d);
      const t = textures.get(id);
      if (t && had?.px !== d.px) { paintPic(t.image.getContext('2d'), d.px, 8); t.needsUpdate = true; }
    }
  },
};

// ---------- the piece: a framed felt picture on a little toy-wood easel ----------
DRAW.frame = (p) => {
  const g = new THREE.Group();
  const wood = craft('wood', p.color || '#a7764c');
  const dark = craft('wood', '#5a3d2b');
  // the easel: two front legs, one back leg, a ledge
  for (const sx of [-0.42, 0.42]) { const l = box(g, 0.07, 1.75, 0.07, dark, sx, 0.86, 0.06); l.rotation.x = -0.08; }
  const back = box(g, 0.07, 1.7, 0.07, dark, 0, 0.8, -0.32); back.rotation.x = 0.28;
  box(g, 1.1, 0.07, 0.16, dark, 0, 0.46, 0.12);
  // the frame and the picture
  const S = 1.0, y = 1.02, z = 0.1;
  box(g, S + 0.16, 0.09, 0.07, wood, 0, y + S / 2 + 0.04, z);
  box(g, S + 0.16, 0.09, 0.07, wood, 0, y - S / 2 - 0.04, z);
  for (const sx of [-1, 1]) box(g, 0.09, S + 0.16, 0.07, wood, sx * (S / 2 + 0.04), y, z);
  box(g, S, S, 0.03, craft('cardboard', '#c99a66'), 0, y, z - 0.03);
  let m = mats.get(p.pic);
  if (!m) mats.set(p.pic, (m = plain({ map: picTexture(p.pic), roughness: 0.95 })));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(S, S), m);
  face.position.set(0, y, z + 0.0);
  face.castShadow = false;
  face.receiveShadow = true;
  g.add(face);
  return g;
};
