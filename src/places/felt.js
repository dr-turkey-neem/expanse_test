// Craft-box drawing on a 2D canvas: felt pieces with fibers and a running stitch, paper, beads.
// Shapes are paths drawn around (0, 0) at roughly unit size; felt() places, scales and sews them.

/** A small seeded random, so a card looks the same every time it's drawn. */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Lighter (k > 0) or darker (k < 0) version of a #rrggbb color. */
export function shade(c, k) {
  return `rgb(${hex(c).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(',')})`;
}

/** Fine fibers over the current clip: short strokes a little lighter and darker than the base. */
export function fibers(ctx, x0, y0, w, h, color, r, n = 0.9, px = 1) {
  const count = Math.round((w * h) / (px * px) * 0.012 * n);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, a = r() * Math.PI * 2, l = (2 + r() * 5) * px;
    ctx.strokeStyle = shade(color, r() < 0.5 ? 0.16 + r() * 0.1 : -0.12 - r() * 0.1);
    ctx.globalAlpha = 0.35 + r() * 0.35;
    ctx.lineWidth = (0.5 + r() * 0.7) * px;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * Sews one felt piece onto the canvas: a soft shadow, the fill, fibers, and a running stitch just inside the edge.
 * `path(ctx)` draws the shape around (0, 0) at about unit size; `s` scales it to pixels.
 */
export function felt(ctx, r, x, y, s, rot, path, color, { stitch = true, thread = null, inset = 0.82, shadow = true, sx = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s * sx, s);
  if (shadow) {
    ctx.shadowColor = 'rgba(40,22,12,0.38)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2.5;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  path(ctx);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.clip();
  fibers(ctx, -1.6, -1.6, 3.2, 3.2, color, r, 1, 1 / s);
  // a soft rim: felt edges look a touch darker
  ctx.lineWidth = 3 / s;
  ctx.strokeStyle = shade(color, -0.18);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  path(ctx);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
  if (stitch) {
    ctx.save();
    ctx.scale(inset, inset);
    const k = s * inset;
    ctx.setLineDash([4.5 / k, 3.5 / k]);
    ctx.lineWidth = 1.5 / k;
    ctx.lineCap = 'round';
    ctx.strokeStyle = thread || shade(color, 0.55);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    path(ctx);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ---------- shapes (paths around 0, 0) ----------

/** A hand-cut circle: never quite round. */
export const blob = (r, wob = 0.05, n = 28) => {
  const o = Array.from({ length: n }, () => 1 + (r() - 0.5) * 2 * wob);
  return (ctx) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, k = o[i % n];
      const px = Math.cos(a) * k, py = Math.sin(a) * k;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
};
export const circle = (ctx) => ctx.arc(0, 0, 1, 0, Math.PI * 2);
export const poly = (pts) => (ctx) => {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};
export const roundRect = (w, h, rr) => (ctx) => ctx.roundRect(-w, -h, w * 2, h * 2, rr);
export const star = (n, inner = 0.45, soft = 0.12) => (ctx) => {
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? inner : 1;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (!i) ctx.moveTo(px, py);
    else {
      const pa = ((i - 0.5) / (n * 2)) * Math.PI * 2 - Math.PI / 2, pr = (i % 2 ? 1 : inner) * (1 - soft) + soft * 0.7;
      ctx.quadraticCurveTo(Math.cos(pa) * pr, Math.sin(pa) * pr, px, py);
    }
  }
  ctx.closePath();
};
export const crescent = (k = 0.62) => (ctx) => {
  ctx.arc(0, 0, 1, -Math.PI / 2, Math.PI / 2, false);
  ctx.bezierCurveTo(k, 0.7, k, -0.7, 0, -1);
  ctx.closePath();
};
export const heart = (ctx) => {
  ctx.moveTo(0, 0.95);
  ctx.bezierCurveTo(-1.25, 0.05, -0.75, -1.05, 0, -0.42);
  ctx.bezierCurveTo(0.75, -1.05, 1.25, 0.05, 0, 0.95);
  ctx.closePath();
};
export const leaf = (ctx) => {
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(0.75, 0, 0, 1);
  ctx.quadraticCurveTo(-0.75, 0, 0, -1);
  ctx.closePath();
};
export const ring = (inner) => (ctx) => {
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.moveTo(inner, 0);
  ctx.arc(0, 0, inner, 0, Math.PI * 2, true);
};

// ---------- small things ----------

/** A clay bead with a shine. */
export function bead(ctx, x, y, rad, color) {
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
  g.addColorStop(0, shade(color, 0.55));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
}

/** A running stitch along any path drawn by `path(ctx)` in canvas pixels. */
export function sew(ctx, path, color, w = 1.6, dash = [5, 4]) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.beginPath();
  path(ctx);
  ctx.stroke();
  ctx.restore();
}

/** A thick yarn line: a soft cord with a highlight. */
export function yarn(ctx, path, color, w = 7) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(40,22,12,0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  path(ctx);
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  ctx.setLineDash([w * 0.9, w * 0.7]);
  ctx.strokeStyle = shade(color, 0.3);
  ctx.lineWidth = w * 0.35;
  ctx.beginPath();
  path(ctx);
  ctx.stroke();
  ctx.restore();
}

/** Paper: a warm sheet with flecks. */
export function paper(ctx, r, x, y, w, h, color = '#f3e8d0', rad = 18) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(120,90,50,0.06)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + r() * w, y + r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(110,70,30,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/**
 * A felt piece drawn in canvas pixels (felt() above works in unit shapes): `shape(ctx, d)` draws the
 * outline shrunk by d pixels, so the stitch can run a fixed distance inside the edge. `box` is
 * [x, y, w, h] around it, for the fibers.
 */
export function patch(ctx, r, shape, box, color, { thread = null, stitch = true, shadow = true, inset = 5, fiber = 1 } = {}) {
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(40,22,12,0.38)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2.5;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  shape(ctx, 0);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.clip();
  if (fiber) fibers(ctx, box[0], box[1], box[2], box[3], color, r, fiber);
  ctx.lineWidth = 3;
  ctx.strokeStyle = shade(color, -0.18);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  shape(ctx, 0);
  ctx.stroke();
  ctx.restore();
  if (stitch) sew(ctx, (c) => shape(c, inset), thread || shade(color, 0.55), 1.5, [4.5, 3.5]);
  ctx.restore();
}
