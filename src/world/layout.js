// The block as data: where every space is and who it belongs to. No drawing here,
// so the server can use it too (plot claims, build rules from day 2).
import { BLOCK } from '../config.js';

export const CELL = BLOCK.cell;
export const HALF = (CELL * 3) / 2; // the block's edge, from the center

// gx, gz: grid position (-1, 0, 1). Plot ids match the diagram: 1 top-left, 2 top-right, 3 bottom-right, 4 bottom-left.
export const SPACES = [
  { id: 'p1', kind: 'plot', n: 1, gx: -1, gz: -1 },
  { id: 'p2', kind: 'plot', n: 2, gx: 1, gz: -1 },
  { id: 'p3', kind: 'plot', n: 3, gx: 1, gz: 1 },
  { id: 'p4', kind: 'plot', n: 4, gx: -1, gz: 1 },
  { id: 'e12', kind: 'edge', plots: [1, 2], gx: 0, gz: -1 },
  { id: 'e23', kind: 'edge', plots: [2, 3], gx: 1, gz: 0 },
  { id: 'e34', kind: 'edge', plots: [3, 4], gx: 0, gz: 1 },
  { id: 'e14', kind: 'edge', plots: [1, 4], gx: -1, gz: 0 },
  { id: 'plaza', kind: 'plaza', gx: 0, gz: 0 },
];

export const center = (s) => [s.gx * CELL, s.gz * CELL];
export const plots = () => SPACES.filter((s) => s.kind === 'plot');

/** The three expansion tiers of a plot: L-shaped strips on its two outer sides. */
export function tiers(plot) {
  const out = [];
  let inner = HALF;
  BLOCK.tiers.forEach((width, i) => {
    out.push({ n: i + 1, inner, outer: inner + width, price: BLOCK.tierPrices[i], sx: plot.gx, sz: plot.gz });
    inner += width;
  });
  return out;
}

/** Which space a point is in (null if outside the block). */
export function spaceAt(x, z) {
  const gx = Math.round(x / CELL), gz = Math.round(z / CELL);
  if (Math.abs(gx) > 1 || Math.abs(gz) > 1) return null;
  return SPACES.find((s) => s.gx === gx && s.gz === gz) || null;
}
