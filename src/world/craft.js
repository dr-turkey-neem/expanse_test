// The craft box: every material in the world is one of these families (style board 02,
// look C, "felt and clay", opened up to other crafts). All of them follow felt-and-clay
// rules: soft, matte, a little lumpy, fibers or fingerprints you could touch.
// A family is a relief texture (multiplies the color), a bump map, how rough it is, and how
// many meters one repeat of its texture covers (textures keep their real size everywhere).
import * as THREE from 'three';
import { tex, setTextureQuality } from './textures.js';
import { patch, setFxPhone } from './lightfx.js';

export const CRAFTS = {
  felt: { label: 'Felt', map: 'felt', bump: 'feltBump', bumpScale: 1.6, rough: 1, tile: 0.9 },
  stitch: { label: 'Stitched felt', map: 'stitch', bump: 'feltBump', bumpScale: 1.6, rough: 1, tile: 0.9 },
  patch: { label: 'Felt patchwork', map: 'patch', bump: 'feltBump', bumpRepeat: 6, bumpScale: 1.4, rough: 1, tile: 7.8 },
  clay: { label: 'Clay', map: 'clay', bump: 'clayBump', bumpScale: 2.2, rough: 0.62, tile: 1.4 },
  clayTile: { label: 'Clay tiles', map: 'clayTile', bump: 'clayTileBump', bumpScale: 2, rough: 0.66, tile: 1.6 },
  wood: { label: 'Toy wood', map: 'woodToy', bump: 'woodBump', bumpScale: 1, rough: 0.75, tile: 1.4 },
  painted: { label: 'Painted wood', map: 'paintedWood', bump: 'woodBump', bumpScale: 0.8, rough: 0.72, tile: 1.6 },
  cardboard: { label: 'Cardboard', map: 'cardboard', bump: 'cardboardBump', bumpScale: 1.4, rough: 0.95, tile: 0.7 },
  knit: { label: 'Knitted wool', map: 'knit', bump: 'knitBump', bumpScale: 2.4, rough: 1, tile: 0.55 },
  paper: { label: 'Paper', map: 'paper', bump: 'paperBump', bumpScale: 1.2, rough: 0.9, tile: 1.2 },
  cork: { label: 'Cork', map: 'cork', bump: 'corkBump', bumpScale: 1.4, rough: 1, tile: 0.8 },
};

// ---------- every craft material is registered, so a time of day can reach it ----------
export const registry = [];
const cache = new Map();
let phone = false;

/**
 * Phone quality: no bump maps (the fibers stay in the color texture) and no color wash on
 * the ground. Both barely show at phone resolution; together they cost about a sixth of a
 * phone's frame. Wisp light and the world answering stay on.
 */
export function setCraftQuality(isPhone) {
  if (isPhone === phone) return;
  phone = isPhone;
  setFxPhone(phone);
  setTextureQuality(phone);
  for (const m of registry) {
    if (m.userData.bump) m.bumpMap = phone ? null : m.userData.bump;
    if (m.userData.sx) m.needsUpdate = true;
  }
}

/**
 * A craft material in `color`. Options: `respond` (brightens where a wisp passed), `stir`
 * (meters it sways), `wash` (big color patches), `tile` (meters per texture repeat), plus any
 * MeshStandardMaterial setting. Cached: the same craft and color is the same material.
 */
export function craft(family, color, { respond = 0, stir = 0, wash = false, tile, ...extra } = {}) {
  const key = `${family}|${color}|${respond}|${stir}|${wash}|${tile}|${JSON.stringify(extra)}`;
  if (cache.has(key)) return cache.get(key);
  const C = CRAFTS[family];
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: C.rough,
    map: tex(C.map),
    bumpScale: C.bumpScale,
    ...extra,
  });
  m.userData.bump = tex(C.bump, C.bumpRepeat || 1);
  if (!phone) m.bumpMap = m.userData.bump;
  m.userData.tile = tile || C.tile;
  m.userData.craft = family;
  patch(m, { respond, stir, wash });
  registry.push(m);
  cache.set(key, m);
  return m;
}

/** A material that isn't a craft but still takes the small lights (metal, water, glass). */
export function plain(opts) {
  const m = patch(new THREE.MeshStandardMaterial(opts));
  registry.push(m);
  return m;
}

/** Something that glows (lamps, windows, the tent's crystal): dim by day, lit at dusk. */
export function glowing(color, day) {
  const m = new THREE.MeshBasicMaterial({ color });
  m.userData.glow = { base: new THREE.Color(color), day: day ? new THREE.Color(day) : null };
  registry.push(m);
  return m;
}

/** Lamps and windows follow the time: `on` is 0 (day) to 1 (dusk). */
export function lightGlows(on) {
  for (const m of registry) {
    const g = m.userData.glow;
    if (!g) continue;
    // by day a lamp is just pale glass (kept under the bloom's threshold); lit, it glows past it
    m.color.copy(g.day || g.base).lerp(g.base, g.day ? on : 1).multiplyScalar(g.day ? 0.78 + on * on * 0.72 : 1);
  }
}

/**
 * Texture coordinates in meters, projected along each face's main axis, so a craft's fibers
 * are the same size on a bench and on a hedge. Works on the geometry as given (local space).
 */
export function boxUV(geo, tile) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  if (!n) return geo;
  let uv = geo.attributes.uv;
  if (!uv || uv.count !== p.count) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); geo.setAttribute('uv', uv); }
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = -p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return geo;
}

/** A small square picture of a craft in a color, for the build tray. */
const swatches = new Map();
export function swatchURL(family, color = '#d8d0c0') {
  const k = family + color;
  if (!swatches.has(k)) {
    const src = tex(CRAFTS[family].map).image;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.fillRect(0, 0, 96, 96);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(src, 0, 0, Math.min(src.width, 192), Math.min(src.height, 192), 0, 0, 96, 96);
    swatches.set(k, c.toDataURL());
  }
  return swatches.get(k);
}
