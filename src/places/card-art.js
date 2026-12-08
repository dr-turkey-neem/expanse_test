// The fortune deck's pictures: 22 cards sewn from felt in code. Each is a few simple symbols,
// drawn fresh for this block; no published deck's art. A paper card, a felt panel, a stitched edge,
// the number on a tab and the name on a ribbon.
import { rng, canvas, felt, blob, circle, poly, roundRect, star, crescent, heart, leaf, ring, bead, sew, yarn, paper, shade, fibers } from './felt.js';

export const CARD_W = 300, CARD_H = 500;

const C = {
  plum: '#5b3a6e', navy: '#2e3f66', night: '#262b4f', teal: '#2f7d6d', ochre: '#e0a43c', rust: '#c9824f', rose: '#d98a9b',
  cream: '#f4ead2', gold: '#f2c65a', sky: '#9ec5e0', leaf: '#6f9a4a', red: '#c8564b', white: '#fbf6ea', brown: '#8a5a3b',
  grey: '#9aa0a6', pink: '#efb3a8', lilac: '#a68bc4', mint: '#9fd0b5', skin: '#f2cfae', ink: '#2b2233',
};

// ---------- little helpers for the pictures ----------

const pegBody = (ctx) => {
  ctx.moveTo(-0.62, 1);
  ctx.quadraticCurveTo(-0.5, -0.2, -0.28, -0.62);
  ctx.quadraticCurveTo(0, -0.84, 0.28, -0.62);
  ctx.quadraticCurveTo(0.5, -0.2, 0.62, 1);
  ctx.closePath();
};
/** A peg doll: felt body, round head, bead eyes, a smile. `flip` draws the smile for a doll hung upside down. */
function peg(ctx, r, x, y, s, body, { rot = 0, head = C.skin, flip = false, arms = null } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (arms) for (const [ax, ay] of arms) yarn(ctx, (c) => { c.moveTo(0, -s * 0.45); c.lineTo(ax * s, ay * s); }, shade(body, 0.1), s * 0.16);
  felt(ctx, r, 0, 0, s, 0, pegBody, body);
  const hy = -s * 1.05, hr = s * 0.42;
  felt(ctx, r, 0, hy, hr, 0, circle, head, { stitch: false });
  bead(ctx, -hr * 0.34, hy - hr * 0.08, hr * 0.12, C.ink);
  bead(ctx, hr * 0.34, hy - hr * 0.08, hr * 0.12, C.ink);
  ctx.fillStyle = 'rgba(230,120,120,0.45)';
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * hr * 0.55, hy + hr * 0.22, hr * 0.14, 0, 7); ctx.fill(); }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = Math.max(1.4, hr * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (flip) ctx.arc(0, hy + hr * 0.58, hr * 0.26, Math.PI * 1.2, Math.PI * 1.8);
  else ctx.arc(0, hy + hr * 0.12, hr * 0.26, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** A friendly face sewn onto something round. */
function face(ctx, x, y, s, { sleepy = false } = {}) {
  ctx.strokeStyle = C.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.6, s * 0.06);
  if (sleepy) {
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(x + sx * s * 0.32, y - s * 0.1, s * 0.12, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  } else for (const sx of [-1, 1]) bead(ctx, x + sx * s * 0.32, y - s * 0.12, s * 0.09, C.ink);
  ctx.fillStyle = 'rgba(230,110,110,0.45)';
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(x + sx * s * 0.52, y + s * 0.15, s * 0.12, 0, 7); ctx.fill(); }
  ctx.beginPath();
  ctx.arc(x, y + s * 0.08, s * 0.22, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
}

const cloud = (ctx) => {
  ctx.moveTo(-1, 0.35);
  ctx.arc(-0.55, 0.0, 0.42, Math.PI * 0.75, Math.PI * 1.65);
  ctx.arc(0.05, -0.18, 0.52, Math.PI * 1.15, Math.PI * 1.9);
  ctx.arc(0.62, 0.08, 0.38, Math.PI * 1.4, Math.PI * 0.45);
  ctx.closePath();
};
const hill = (ctx) => {
  ctx.moveTo(-1, 0.5);
  ctx.bezierCurveTo(-0.6, -0.6, 0.5, -0.7, 1, 0.5);
  ctx.closePath();
};
const wave = (ctx) => {
  ctx.moveTo(-1, -0.2);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(-0.75 + i * 0.5, -0.55, -0.5 + i * 0.5, -0.2);
  ctx.lineTo(1, 0.6);
  ctx.lineTo(-1, 0.6);
  ctx.closePath();
};
const cup = (ctx) => {
  ctx.moveTo(-0.8, -0.9);
  ctx.lineTo(0.8, -0.9);
  ctx.quadraticCurveTo(0.75, 0.1, 0.15, 0.3);
  ctx.lineTo(0.2, 0.75);
  ctx.lineTo(0.55, 0.95);
  ctx.lineTo(-0.55, 0.95);
  ctx.lineTo(-0.2, 0.75);
  ctx.lineTo(-0.15, 0.3);
  ctx.quadraticCurveTo(-0.75, 0.1, -0.8, -0.9);
  ctx.closePath();
};
const bowl = (ctx) => {
  ctx.moveTo(-1, -0.3);
  ctx.lineTo(1, -0.3);
  ctx.quadraticCurveTo(0.9, 0.7, 0, 0.7);
  ctx.quadraticCurveTo(-0.9, 0.7, -1, -0.3);
  ctx.closePath();
};
const crown = (ctx) => {
  ctx.moveTo(-1, 0.6);
  ctx.lineTo(-1, -0.5);
  ctx.lineTo(-0.5, 0.05);
  ctx.lineTo(0, -0.75);
  ctx.lineTo(0.5, 0.05);
  ctx.lineTo(1, -0.5);
  ctx.lineTo(1, 0.6);
  ctx.closePath();
};
const horn = (ctx) => {
  ctx.moveTo(-0.5, 0.8);
  ctx.quadraticCurveTo(-0.7, -0.3, 0.3, -1);
  ctx.quadraticCurveTo(0.1, -0.1, 0.5, 0.8);
  ctx.closePath();
};
function twinkles(ctx, r, n, box, color = C.cream) {
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * box[0], y = (r() - 0.5) * box[1];
    sew(ctx, (c) => { c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.moveTo(x, y - 5); c.lineTo(x, y + 5); }, color, 1.6, []);
  }
}
function key(ctx, r, x, y, s, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  felt(ctx, r, 0, -s * 0.75, s * 0.32, 0, ring(0.45), color, { stitch: false });
  felt(ctx, r, 0, s * 0.15, s * 0.6, 0, roundRect(0.1, 1, 0.08), color, { stitch: false });
  felt(ctx, r, s * 0.13, s * 0.62, s * 0.14, 0, roundRect(1, 0.45, 0.2), color, { stitch: false });
  felt(ctx, r, s * 0.13, s * 0.38, s * 0.12, 0, roundRect(1, 0.45, 0.2), color, { stitch: false });
  ctx.restore();
}
function flower(ctx, r, x, y, s, petals, middle = C.brown) {
  felt(ctx, r, x, y, s, r() * 2, star(7, 0.62, 0.6), petals, { stitch: false });
  bead(ctx, x, y, s * 0.38, middle);
}
function sunburst(ctx, r, x, y, s, rays = C.ochre, disc = C.gold, n = 14) {
  felt(ctx, r, x, y, s, 0, star(n, 0.72, 0.25), rays);
  felt(ctx, r, x, y, s * 0.68, 0, blob(r, 0.03), disc);
}

// ---------- the 22 pictures; (0, 0) is the middle of the felt panel ----------

const ART = [
  // 0 · The Fool: a small traveller at the edge of a cliff, sun out
  { panel: '#bfe0cf', draw(ctx, r) {
    felt(ctx, r, 62, -88, 30, 0, star(12, 0.72, 0.3), C.ochre);
    felt(ctx, r, 62, -88, 20, 0, circle, C.gold, { stitch: false });
    felt(ctx, r, -70, -92, 26, 0, cloud, C.white);
    felt(ctx, r, -35, 100, 95, 0.04, poly([[-1.1, -0.45], [0.85, -0.6], [1.05, -0.3], [0.8, 0.6], [-1.1, 0.6]]), C.leaf);
    flower(ctx, r, -75, 52, 10, C.rose);
    flower(ctx, r, -48, 58, 8, C.white, C.ochre);
    yarn(ctx, (c) => { c.moveTo(22, -18); c.lineTo(58, -64); }, C.brown, 5);
    felt(ctx, r, 62, -66, 14, 0.3, blob(r, 0.1), C.red, { stitch: false });
    peg(ctx, r, 12, 8, 40, C.rust, { arms: [[0.75, -0.2]] });
  } },
  // I · The Magician: a wand raised under a yarn infinity, tools on the table
  { panel: C.plum, draw(ctx, r) {
    yarn(ctx, (c) => { for (let i = 0; i <= 64; i++) { const t = (i / 64) * Math.PI * 2, d = 1 + Math.sin(t) ** 2; const x = (52 * Math.cos(t)) / d, y = -98 + (52 * Math.sin(t) * Math.cos(t)) / d; i ? c.lineTo(x, y) : c.moveTo(x, y); } }, C.gold, 7);
    felt(ctx, r, 0, 86, 100, 0, roundRect(1, 0.22, 0.08), C.rust);
    yarn(ctx, (c) => { c.moveTo(24, -12); c.lineTo(52, -56); }, C.cream, 5);
    felt(ctx, r, 54, -60, 13, 0.2, star(5, 0.45), C.gold, { stitch: false });
    peg(ctx, r, -4, 22, 42, C.navy, { arms: [[0.7, -0.75]] });
    felt(ctx, r, -62, 64, 14, 0, cup, C.gold, { stitch: false });
    bead(ctx, -30, 68, 8, C.gold);
    felt(ctx, r, 48, 66, 10, 0.4, leaf, C.leaf, { stitch: false });
    felt(ctx, r, 74, 66, 9, 0, star(5, 0.45), C.cream, { stitch: false });
  } },
  // II · The High Priestess: a moon between a dark pillar and a light one
  { panel: C.navy, draw(ctx, r) {
    felt(ctx, r, -78, 10, 100, 0, roundRect(0.2, 1.08, 0.06), C.night);
    felt(ctx, r, 78, 10, 100, 0, roundRect(0.2, 1.08, 0.06), C.cream);
    felt(ctx, r, 0, 18, 70, 0, roundRect(0.68, 1.05, 0.2), C.lilac);
    for (let i = 0; i < 6; i++) flower(ctx, r, -30 + (i % 2) * 60, -30 + Math.floor(i / 2) * 50, 9, C.rose, C.gold);
    felt(ctx, r, 6, -70, 44, 0.25, crescent(0.55), C.white);
    felt(ctx, r, 0, 88, 32, 0, roundRect(1, 0.35, 0.2), C.cream);
    sew(ctx, (c) => { c.moveTo(-20, 84); c.lineTo(20, 84); c.moveTo(-20, 93); c.lineTo(12, 93); }, C.brown, 1.4, [3, 3]);
    twinkles(ctx, r, 4, [220, 60]);
  } },
  // III · The Empress: a heart in a field of wheat, a ring of stars
  { panel: C.rose, draw(ctx, r) {
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.15 + (i / 6) * 0.7); felt(ctx, r, Math.cos(a) * 78, -30 + Math.sin(a) * 78, 9, 0, star(5, 0.45), C.gold, { stitch: false }); }
    felt(ctx, r, 0, -8, 56, 0, heart, C.red);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
      const bx = sx * (40 + k * 22), by = 118;
      yarn(ctx, (c) => { c.moveTo(bx, by); c.quadraticCurveTo(bx + sx * 4, by - 40, bx + sx * 8, by - 66); }, C.leaf, 3.5);
      for (let j = 0; j < 4; j++) felt(ctx, r, bx + sx * (5 + j * 0.8), by - 46 - j * 10, 7, sx * 0.4, leaf, C.ochre, { stitch: false, sx: 0.8 });
    }
  } },
  // IV · The Emperor: a square throne with curly horns, a crown, mountains behind
  { panel: C.rust, draw(ctx, r) {
    felt(ctx, r, -50, 70, 75, 0, hill, C.brown);
    felt(ctx, r, 55, 80, 65, 0, hill, shade(C.brown, -0.2));
    felt(ctx, r, 0, 38, 58, 0, roundRect(0.8, 0.8, 0.12), C.grey);
    for (const sx of [-1, 1]) yarn(ctx, (c) => { const cx = sx * 44, cy = -14; c.moveTo(cx, cy); for (let i = 0; i < 40; i++) { const a = i * 0.32, rr = 2 + i * 0.42; c.lineTo(cx + sx * Math.cos(a) * rr, cy + Math.sin(a) * rr); } }, C.cream, 5);
    felt(ctx, r, 0, -74, 42, 0, crown, C.gold);
    bead(ctx, 0, -78, 6, C.red);
    bead(ctx, 0, 38, 12, C.red);
  } },
  // V · The Hierophant: two crossed keys under a three-tier crown
  { panel: '#7a5bb5', draw(ctx, r) {
    for (let i = 0; i < 3; i++) felt(ctx, r, 0, -112 + i * 16, 22 + i * 6, 0, roundRect(1, 0.35, 0.3), i % 2 ? C.cream : C.gold, { stitch: false });
    felt(ctx, r, 0, -96, 4, 0, circle, C.red, { stitch: false });
    key(ctx, r, -6, 30, 78, -0.55, C.gold);
    key(ctx, r, 6, 30, 78, 0.55, C.cream);
    twinkles(ctx, r, 5, [220, 240]);
  } },
  // VI · The Lovers: two dolls holding hands, a heart in the sun
  { panel: '#e9a87c', draw(ctx, r) {
    sunburst(ctx, r, 0, -66, 48, C.ochre, C.gold, 16);
    felt(ctx, r, 0, -64, 26, 0, heart, C.red);
    yarn(ctx, (c) => { c.moveTo(-26, 30); c.quadraticCurveTo(0, 42, 26, 30); }, C.skin, 5);
    peg(ctx, r, -42, 52, 38, C.teal);
    peg(ctx, r, 42, 52, 38, C.rose);
  } },
  // VII · The Chariot: a little cart with a starry canopy
  { panel: C.navy, draw(ctx, r) {
    felt(ctx, r, 0, -54, 70, 0, (c) => { c.moveTo(-1, 0.4); c.quadraticCurveTo(0, -0.9, 1, 0.4); c.closePath(); }, C.lilac);
    for (const x of [-30, 0, 30]) felt(ctx, r, x, -56, 6, 0, star(5, 0.45), C.gold, { stitch: false });
    for (const sx of [-1, 1]) yarn(ctx, (c) => { c.moveTo(sx * 62, -28); c.lineTo(sx * 58, 18); }, C.cream, 4);
    felt(ctx, r, 0, 34, 74, 0, roundRect(1, 0.42, 0.15), C.rust);
    felt(ctx, r, 0, 34, 16, 0, star(5, 0.45), C.gold);
    for (const sx of [-1, 1]) {
      felt(ctx, r, sx * 48, 78, 26, 0, ring(0.5), C.brown);
      sew(ctx, (c) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; c.moveTo(sx * 48 + Math.cos(a) * 13, 78 + Math.sin(a) * 13); c.lineTo(sx * 48 - Math.cos(a) * 13, 78 - Math.sin(a) * 13); } }, C.cream, 2, []);
    }
    yarn(ctx, (c) => { c.moveTo(-62, -40); c.lineTo(-62, -110); }, C.cream, 3);
    felt(ctx, r, -46, -100, 14, 0, poly([[-1, -0.7], [1, 0], [-1, 0.7]]), C.red, { stitch: false });
  } },
  // VIII · Strength: a gentle lion with a garland
  { panel: C.ochre, draw(ctx, r) {
    felt(ctx, r, 0, 12, 84, 0, star(16, 0.74, 0.55), C.rust);
    for (const sx of [-1, 1]) felt(ctx, r, sx * 38, -32, 13, 0, circle, C.gold);
    felt(ctx, r, 0, 16, 54, 0, blob(r, 0.04), C.gold);
    face(ctx, 0, 18, 50);
    felt(ctx, r, 0, 22, 8, Math.PI, heart, C.brown, { stitch: false });
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.15 + (i / 6) * 0.7); flower(ctx, r, Math.cos(a) * 96, 18 + Math.sin(a) * 96, 9, i % 2 ? C.rose : C.white, C.ochre); }
  } },
  // IX · The Hermit: a lantern held up on a hilltop at night
  { panel: C.night, draw(ctx, r) {
    twinkles(ctx, r, 7, [230, 120]);
    felt(ctx, r, 0, 120, 140, 0, hill, C.grey);
    const glow = ctx.createRadialGradient(34, -30, 4, 34, -30, 70);
    glow.addColorStop(0, 'rgba(255,220,140,0.75)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-40, -110, 150, 150);
    yarn(ctx, (c) => { c.moveTo(-62, 86); c.lineTo(-50, -40); }, C.brown, 5);
    peg(ctx, r, -22, 40, 46, '#6d6f7d', { arms: [[1.1, -1.1]] });
    yarn(ctx, (c) => { c.moveTo(34, -60); c.lineTo(34, -48); }, C.cream, 3);
    felt(ctx, r, 34, -28, 22, 0, roundRect(0.75, 1, 0.3), C.gold);
    felt(ctx, r, 34, -28, 10, 0, star(6, 0.45), C.white, { stitch: false });
  } },
  // X · Wheel of Fortune: a big wheel turning among clouds
  { panel: C.teal, draw(ctx, r) {
    felt(ctx, r, -78, -96, 26, 0, cloud, C.white);
    felt(ctx, r, 80, 98, 24, 0, cloud, C.white);
    felt(ctx, r, 0, 0, 88, r() * 0.1, ring(0.74), C.ochre);
    yarn(ctx, (c) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; c.moveTo(Math.cos(a) * 64, Math.sin(a) * 64); c.lineTo(-Math.cos(a) * 64, -Math.sin(a) * 64); } }, C.cream, 5);
    felt(ctx, r, 0, 0, 20, 0, blob(r, 0.05), C.rust);
    [C.red, C.gold, C.sky, C.leaf].forEach((col, i) => bead(ctx, Math.cos((i * Math.PI) / 2 - Math.PI / 4) * 76, Math.sin((i * Math.PI) / 2 - Math.PI / 4) * 76, 8, col));
  } },
  // XI · Justice: balanced scales, a heart on one side and a feather on the other
  { panel: '#b8577a', draw(ctx, r) {
    felt(ctx, r, 0, 104, 40, 0, poly([[-1, 0.5], [1, 0.5], [0.3, -0.4], [-0.3, -0.4]]), C.gold);
    yarn(ctx, (c) => { c.moveTo(0, 90); c.lineTo(0, -86); c.moveTo(-76, -60); c.lineTo(76, -60); }, C.gold, 6);
    felt(ctx, r, 0, -94, 12, 0, circle, C.gold, { stitch: false });
    for (const sx of [-1, 1]) {
      sew(ctx, (c) => { c.moveTo(sx * 72, -58); c.lineTo(sx * 52, 4); c.moveTo(sx * 72, -58); c.lineTo(sx * 92, 4); }, C.cream, 1.6, [4, 3]);
      felt(ctx, r, sx * 72, 12, 30, 0, bowl, C.gold);
    }
    felt(ctx, r, -72, -6, 13, 0, heart, C.red, { stitch: false });
    felt(ctx, r, 72, -8, 15, 1.1, leaf, C.white, { stitch: false, sx: 0.6 });
  } },
  // XII · The Hanged Man: hanging upside down from a branch, happily, with a halo
  { panel: C.mint, draw(ctx, r) {
    yarn(ctx, (c) => { c.moveTo(-110, -104); c.quadraticCurveTo(0, -116, 110, -98); }, C.brown, 9);
    for (const [x, a] of [[-80, 0.6], [-40, -0.4], [50, 0.5], [86, -0.5]]) felt(ctx, r, x, -96, 12, a, leaf, C.leaf, { stitch: false });
    sew(ctx, (c) => { c.moveTo(0, -108); c.lineTo(0, -54); }, C.brown, 2.4, []);
    const glow = ctx.createRadialGradient(0, 56, 6, 0, 56, 50);
    glow.addColorStop(0, 'rgba(255,230,150,0.9)');
    glow.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-60, 0, 120, 120);
    felt(ctx, r, 0, 60, 30, 0, ring(0.8), C.gold, { stitch: false });
    peg(ctx, r, 0, 0, 46, C.navy, { rot: Math.PI, flip: true });
  } },
  // XIII · Transformation: a butterfly over a sunrise between two towers
  { panel: '#4a3b5c', draw(ctx, r) {
    sunburst(ctx, r, 0, 112, 66, C.ochre, C.gold, 16);
    for (const sx of [-1, 1]) {
      felt(ctx, r, sx * 82, 74, 48, 0, roundRect(0.38, 1, 0.08), C.grey);
      sew(ctx, (c) => { for (let k = 0; k < 4; k++) { c.moveTo(sx * 82 - 12, 44 + k * 18); c.lineTo(sx * 82 + 12, 44 + k * 18); } }, shade(C.grey, 0.5), 1.4, [3, 3]);
    }
    for (const sx of [-1, 1]) {
      felt(ctx, r, sx * 34, -50, 40, sx * -0.5, blob(r, 0.06), C.rose, { sx: 0.8 });
      felt(ctx, r, sx * 26, -6, 28, sx * 0.5, blob(r, 0.06), C.lilac, { sx: 0.8 });
      bead(ctx, sx * 36, -54, 7, C.gold);
    }
    yarn(ctx, (c) => { c.moveTo(0, -78); c.lineTo(0, 12); }, C.ink, 7);
    sew(ctx, (c) => { c.moveTo(-2, -78); c.quadraticCurveTo(-10, -100, -24, -104); c.moveTo(2, -78); c.quadraticCurveTo(10, -100, 24, -104); }, C.ink, 2, []);
  } },
  // XIV · Temperance: water poured from one cup to another
  { panel: C.sky, draw(ctx, r) {
    felt(ctx, r, 0, 110, 120, 0, hill, C.leaf);
    felt(ctx, r, 74, -98, 18, 0, poly([[0, -1], [1, 0.8], [-1, 0.8]]), C.gold);
    yarn(ctx, (c) => { c.moveTo(-40, -36); c.bezierCurveTo(-10, -30, 40, -10, 42, 34); }, '#5fa8c8', 8);
    felt(ctx, r, -54, -48, 30, -0.9, cup, C.gold);
    felt(ctx, r, 46, 56, 30, 0, cup, C.rust);
    flower(ctx, r, -70, 86, 10, C.lilac, C.gold);
    flower(ctx, r, -42, 94, 8, C.lilac, C.gold);
  } },
  // XV · The Devil: a cheeky little imp (more mischief than menace) with a chain that's far too loose
  { panel: '#c8564b', draw(ctx, r) {
    const imp = '#e07a6a';
    for (const sx of [-1, 1]) felt(ctx, r, sx * 40, -66, 22, sx * 0.35, horn, C.cream, { sx: -sx });
    yarn(ctx, (c) => { c.moveTo(46, 40); c.bezierCurveTo(100, 60, 100, 0, 84, -20); }, shade(imp, -0.25), 6);
    felt(ctx, r, 86, -26, 10, -0.6, heart, shade(imp, -0.25), { stitch: false });
    felt(ctx, r, 0, -8, 60, 0, blob(r, 0.04), imp);
    face(ctx, 0, -8, 62);
    felt(ctx, r, 9, 12, 5, 0, poly([[-1, -1], [1, -1], [0, 1]]), C.white, { stitch: false, shadow: false });
    for (let i = 0; i < 5; i++) felt(ctx, r, -60 + i * 30, 100 + (i % 2) * 6, 13, (i % 2) * 1.57, ring(0.55), C.grey, { stitch: false });
    felt(ctx, r, 74, 92, 14, 0.3, ring(0.55), C.grey, { stitch: false }); // the one that came undone
  } },
  // XVI · The Tower: a bolt pops the top off, and the air clears
  { panel: C.night, draw(ctx, r) {
    felt(ctx, r, -70, -96, 26, 0, cloud, C.grey);
    felt(ctx, r, 0, 52, 82, 0, roundRect(0.42, 0.95, 0.06), C.grey);
    sew(ctx, (c) => { for (let k = 0; k < 6; k++) { const y = -10 + k * 22; c.moveTo(-30, y); c.lineTo(30, y); } }, shade(C.grey, 0.5), 1.4, [3, 3]);
    felt(ctx, r, 0, 110, 14, 0, roundRect(1, 1.3, 0.8), C.brown);
    felt(ctx, r, 6, 24, 9, 0, roundRect(0.8, 1, 0.8), C.gold, { stitch: false });
    felt(ctx, r, 44, -74, 34, 0.55, crown, C.gold);
    yarn(ctx, (c) => { c.moveTo(-60, -84); c.lineTo(-24, -52); c.lineTo(-40, -46); c.lineTo(0, -16); }, C.gold, 7);
    for (const [x, y] of [[70, -30], [-58, 2], [86, 4]]) felt(ctx, r, x, y, 8, r(), star(4, 0.4), C.gold, { stitch: false });
  } },
  // XVII · The Star: one big star, small ones around, water below
  { panel: C.night, draw(ctx, r) {
    felt(ctx, r, 0, -42, 62, 0, star(8, 0.42, 0.1), C.gold);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; felt(ctx, r, Math.cos(a) * 96, -42 + Math.sin(a) * 74, 10, 0, star(8, 0.45), C.white, { stitch: false }); }
    felt(ctx, r, 0, 98, 120, 0, wave, '#5fa8c8');
    felt(ctx, r, 0, 118, 120, 0, wave, C.sky, { stitch: false });
  } },
  // XVIII · The Moon: a sleepy moon over a winding path between two towers
  { panel: '#3b5b92', draw(ctx, r) {
    felt(ctx, r, 0, -62, 50, 0, blob(r, 0.03), C.cream);
    felt(ctx, r, -6, -62, 50, 0.0, crescent(0.25), C.lilac, { stitch: false, shadow: false });
    face(ctx, 10, -60, 40, { sleepy: true });
    for (let i = 0; i < 5; i++) felt(ctx, r, -50 + i * 25, 0 + (i % 2) * 10, 6, Math.PI, leaf, C.gold, { stitch: false, sx: 0.7 });
    for (const sx of [-1, 1]) {
      felt(ctx, r, sx * 82, 70, 46, 0, roundRect(0.36, 1, 0.08), C.grey);
      felt(ctx, r, sx * 82, 24, 18, 0, poly([[-1, 0.6], [1, 0.6], [0, -0.9]]), C.rust, { stitch: false });
    }
    yarn(ctx, (c) => { c.moveTo(0, 124); c.bezierCurveTo(-40, 90, 40, 70, 0, 30); }, C.ochre, 9);
  } },
  // XIX · The Sun: a beaming sun over sunflowers
  { panel: '#5fa8c8', draw(ctx, r) {
    sunburst(ctx, r, 0, -40, 78, C.ochre, C.gold, 18);
    face(ctx, 0, -40, 52);
    for (const [x, h] of [[-66, 70], [0, 92], [66, 70]]) {
      yarn(ctx, (c) => { c.moveTo(x, 130); c.lineTo(x, 130 - h); }, C.leaf, 4);
      felt(ctx, r, x + 10, 130 - h * 0.45, 9, 0.8, leaf, C.leaf, { stitch: false });
      flower(ctx, r, x, 130 - h, 19, C.gold);
    }
  } },
  // XX · Judgement: a trumpet from the clouds, three dolls cheering
  { panel: C.rose, draw(ctx, r) {
    felt(ctx, r, 30, -94, 56, 0, cloud, C.white);
    yarn(ctx, (c) => { c.moveTo(30, -76); c.lineTo(-30, -26); }, C.gold, 7);
    felt(ctx, r, -40, -18, 20, 0.7, poly([[-1, -0.9], [0.9, 0], [-1, 0.9]]), C.gold);
    felt(ctx, r, 6, -38, 18, 0.7, roundRect(1, 0.7, 0.1), C.white, { stitch: false });
    sew(ctx, (c) => { c.moveTo(-4, -46); c.lineTo(16, -30); c.moveTo(14, -48); c.lineTo(-2, -28); }, C.red, 3, []);
    peg(ctx, r, -64, 86, 28, C.teal, { arms: [[-0.6, -1.4], [0.6, -1.4]] });
    peg(ctx, r, 0, 92, 30, C.ochre, { arms: [[-0.6, -1.4], [0.6, -1.4]] });
    peg(ctx, r, 64, 86, 28, C.lilac, { arms: [[-0.6, -1.4], [0.6, -1.4]] });
  } },
  // XXI · The World: a little globe inside a leafy wreath
  { panel: C.teal, draw(ctx, r) {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      felt(ctx, r, Math.cos(a) * 74, Math.sin(a) * 100, 13, a + Math.PI / 2 + 0.5, leaf, i % 2 ? C.leaf : '#8cb35d', { stitch: false, sx: 0.7 });
    }
    for (const y of [-104, 104]) felt(ctx, r, 0, y, 13, 0, (c) => { c.moveTo(0, 0); c.lineTo(-1, -0.6); c.lineTo(-1, 0.6); c.closePath(); c.moveTo(0, 0); c.lineTo(1, -0.6); c.lineTo(1, 0.6); c.closePath(); }, C.red, { stitch: false });
    felt(ctx, r, 0, 0, 46, 0, blob(r, 0.02), '#5fa8c8');
    felt(ctx, r, -14, -14, 18, 0.4, blob(r, 0.2), C.leaf, { stitch: false });
    felt(ctx, r, 18, 16, 14, 0, blob(r, 0.25), C.leaf, { stitch: false });
    for (const [x, y, sh] of [[-104, -130, 0], [104, -130, 1], [-104, 130, 2], [104, 130, 3]])
      felt(ctx, r, x, y, 11, 0, [star(5, 0.45), heart, leaf, circle][sh], [C.gold, C.red, C.leaf, C.cream][sh], { stitch: false });
  } },
];

function ribbonText(ctx, text, y, maxW, size) {
  let s = size;
  ctx.font = `600 ${s}px Georgia, "Times New Roman", serif`;
  while (ctx.measureText(text).width > maxW && s > 12) ctx.font = `600 ${--s}px Georgia, "Times New Roman", serif`;
  ctx.fillText(text, CARD_W / 2, y);
}

function frame(ctx, r, panel) {
  paper(ctx, r, 0, 0, CARD_W, CARD_H, '#f3e8d0', 22);
  sew(ctx, (c) => c.roundRect(9, 9, CARD_W - 18, CARD_H - 18, 16), '#b59a72', 1.4, [4, 4]);
  ctx.save();
  ctx.shadowColor = 'rgba(40,22,12,0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.roundRect(22, 22, CARD_W - 44, CARD_H - 44, 14);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(22, 22, CARD_W - 44, CARD_H - 44, 14);
  ctx.clip();
  fibers(ctx, 22, 22, CARD_W - 44, CARD_H - 44, panel, r, 1.2);
  ctx.restore();
  sew(ctx, (c) => c.roundRect(31, 31, CARD_W - 62, CARD_H - 62, 10), shade(panel, 0.6), 1.8, [6, 4]);
}

/** The face of card `i` (0–21) on a canvas. */
export function drawCard(i, card) {
  const c = canvas(CARD_W, CARD_H), ctx = c.getContext('2d');
  const r = rng(1009 + i * 7919);
  const art = ART[i];
  frame(ctx, r, art.panel);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(26, 26, CARD_W - 52, CARD_H - 52, 12);
  ctx.clip();
  ctx.translate(CARD_W / 2, 232);
  art.draw(ctx, r);
  ctx.restore();
  // number on a paper tab, name on a ribbon
  paper(ctx, r, CARD_W / 2 - 34, 14, 68, 40, '#fbf3e0', 12);
  sew(ctx, (cc) => cc.roundRect(CARD_W / 2 - 29, 19, 58, 30, 8), '#c4a77a', 1.2, [3, 3]);
  ctx.fillStyle = '#3a2a3e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.fillText(card.numeral, CARD_W / 2, 35);
  paper(ctx, r, 30, CARD_H - 84, CARD_W - 60, 50, '#fbf3e0', 12);
  sew(ctx, (cc) => cc.roundRect(36, CARD_H - 78, CARD_W - 72, 38, 8), '#c4a77a', 1.2, [3, 3]);
  ctx.fillStyle = '#3a2a3e';
  ribbonText(ctx, card.name, CARD_H - 58, CARD_W - 90, 24);
  return c;
}

/** The back every card shares: plum felt, a sun holding a moon, stitched stars. */
export function drawBack() {
  const c = canvas(CARD_W, CARD_H), ctx = c.getContext('2d');
  const r = rng(77);
  frame(ctx, r, C.plum);
  sew(ctx, (cc) => cc.roundRect(44, 44, CARD_W - 88, CARD_H - 88, 8), C.gold, 1.6, [3, 5]);
  ctx.save();
  ctx.translate(CARD_W / 2, CARD_H / 2);
  sunburst(ctx, r, 0, 0, 74, C.ochre, C.gold, 16);
  felt(ctx, r, 6, 0, 34, 0.3, crescent(0.5), C.cream);
  for (const [x, y] of [[-80, -150], [80, -150], [-80, 150], [80, 150]]) bead(ctx, x, y, 9, C.gold);
  for (const [x, y] of [[0, -150], [0, 150], [-84, 0], [84, 0]]) felt(ctx, r, x, y, 10, 0, star(5, 0.45), C.cream, { stitch: false });
  twinkles(ctx, r, 10, [200, 380], shade(C.plum, 0.55));
  ctx.restore();
  return c;
}

/** The tablecloth on the reading table: plum felt, a gold stitched rim, and where each card goes. */
export function drawCloth(labels) {
  const S = 512, c = canvas(S, S), ctx = c.getContext('2d');
  const r = rng(5);
  ctx.fillStyle = '#4a2f5c';
  ctx.fillRect(0, 0, S, S);
  fibers(ctx, 0, 0, S, S, '#4a2f5c', r, 1.4);
  sew(ctx, (cc) => cc.arc(S / 2, S / 2, S / 2 - 22, 0, Math.PI * 2), C.gold, 3, [10, 7]);
  sew(ctx, (cc) => cc.arc(S / 2, S / 2, S / 2 - 40, 0, Math.PI * 2), shade(C.plum, 0.5), 2, [4, 6]);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; bead(ctx, S / 2 + Math.cos(a) * (S / 2 - 22), S / 2 + Math.sin(a) * (S / 2 - 22), 6, i % 2 ? C.gold : C.rose); }
  // the three places, with small felt words toward the reader (the bottom of this canvas)
  ctx.fillStyle = shade(C.gold, 0.2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 600 22px Georgia, "Times New Roman", serif';
  labels.forEach((l, i) => {
    const x = S / 2 + (i - 1) * 132;
    sew(ctx, (cc) => cc.roundRect(x - 52, S / 2 - 92, 104, 168, 10), shade(C.plum, 0.45), 2, [5, 5]);
    ctx.fillText(l, x, S / 2 + 106);
  });
  return c;
}
