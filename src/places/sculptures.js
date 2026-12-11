// Sculptures: three pieces for a market store (or anyone's garden) to show off. Free, in the Furnish tray.
//   bust        a felt head and shoulders on a painted column
//   clayForm    an abstract clay form: three soft lobes twisting up a stem
//   wispPlinth  a little clay wisp on a plinth, its heart glowing the piece's color
// Registered on the build drawers (src/build/draw.js), like the framed picture in pics.js.
import * as THREE from 'three';
import { DRAW } from '../build/draw.js';
import { box, cyl, ball, add } from '../world/props.js';
import { craft, glowing } from '../world/craft.js';

const glows = new Map();
const glow = (c) => glows.get(c) || glows.set(c, glowing(c, '#efe8da')).get(c);
const plinth = (g, h, top = 0.5) => {
  const base = craft('painted', '#efe6d4'), trim = craft('painted', '#d9cdb6');
  box(g, top + 0.08, 0.1, top + 0.08, trim, 0, 0.05, 0);
  box(g, top - 0.06, h - 0.2, top - 0.06, base, 0, h / 2, 0);
  box(g, top + 0.08, 0.1, top + 0.08, trim, 0, h - 0.05, 0);
};

DRAW.bust = (p) => {
  const g = new THREE.Group();
  plinth(g, 1.0);
  const felt = craft('felt', p.color || '#e8873a'), skin = craft('felt', '#e9c7a2'), hair = craft('felt', '#5a3d2b');
  const sh = ball(g, 0.3, felt, 0, 1.12, 0, 2); sh.scale.set(1.15, 0.55, 0.7); // shoulders
  cyl(g, 0.08, 0.09, 0.16, skin, 0, 1.3, 0, 10);
  const head = ball(g, 0.19, skin, 0, 1.5, 0.01, 2); head.scale.set(0.92, 1.08, 0.95);
  const top = ball(g, 0.2, hair, 0, 1.58, -0.03, 2); top.scale.set(0.98, 0.7, 0.98);
  add(g, new THREE.ConeGeometry(0.035, 0.08, 6), skin, 0, 1.49, 0.19).rotation.x = Math.PI / 2; // a nose
  for (const x of [-0.065, 0.065]) ball(g, 0.022, craft('felt', '#2b2233'), x, 1.54, 0.17, 1, { cast: false });
  return g;
};

DRAW.clayForm = (p) => {
  const g = new THREE.Group();
  const c = craft('clay', p.color || '#c9824f'), d = craft('clay', '#8f5a3a');
  cyl(g, 0.36, 0.4, 0.14, d, 0, 0.07, 0, 18);
  cyl(g, 0.05, 0.07, 0.9, d, 0, 0.55, 0, 8);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2, y = 0.5 + i * 0.38;
    const lobe = ball(g, 0.27 - i * 0.04, c, Math.cos(a) * 0.12, y, Math.sin(a) * 0.12, 2);
    lobe.scale.set(1.25, 0.7, 0.85);
    lobe.rotation.set(0.3, a, 0.4);
  }
  const ring = add(g, new THREE.TorusGeometry(0.16, 0.045, 8, 20), c, 0.02, 1.42, 0);
  ring.rotation.set(0.6, 0.4, 0);
  return g;
};

DRAW.wispPlinth = (p) => {
  const g = new THREE.Group();
  plinth(g, 0.9);
  const stone = craft('clay', '#e3ddd0');
  const body = ball(g, 0.24, stone, 0, 1.17, 0, 3); body.scale.set(1, 1.05, 1);
  const tip = add(g, new THREE.ConeGeometry(0.17, 0.4, 14), stone, 0, 1.46, -0.04); tip.rotation.x = -0.35;
  for (const x of [-0.08, 0.08]) ball(g, 0.032, craft('clay', '#3a3330'), x, 1.2, 0.21, 1, { cast: false });
  ball(g, 0.1, glow(p.color || '#9ad9ff'), 0, 1.13, 0.16, 2, { cast: false });
  return g;
};
