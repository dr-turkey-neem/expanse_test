// Posters for the catalog, sewn from felt in code (the same craft box as the fortune cards):
// a paper sheet, a felt panel with the picture, and the title on a paper strip at the foot.
// One canvas per experience, cached; the shop window, the shelves and the cards all use it.
import { rng, canvas, felt, poly, star, crescent, leaf, bead, sew, yarn, paper, shade, fibers, patch } from './felt.js';

/** A felt slab in pixels, centered on (x, y). */
export const slab = (ctx, r, x, y, w, h, color, opts) =>
  patch(ctx, r, (c, d) => c.roundRect(x - w / 2 + d, y - h / 2 + d, w - 2 * d, h - 2 * d, Math.max(1, 6 - d)), [x - w / 2, y - h / 2, w, h], color, { thread: shade(color, 0.55), inset: 4, ...opts });
const oval = (ctx, r, x, y, rx, ry, color, opts) =>
  patch(ctx, r, (c, d) => c.ellipse(x, y, rx - d, ry - d, 0, 0, Math.PI * 2), [x - rx, y - ry, rx * 2, ry * 2], color, opts);

export const COVER_W = 300, COVER_H = 400;
const PANEL = { x: 18, y: 18, w: COVER_W - 36, h: COVER_H - 112 };

const cloud = (ctx) => {
  ctx.arc(-0.45, 0.1, 0.42, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(0, -0.2, 0.55, Math.PI, 0);
  ctx.arc(0.5, 0.1, 0.4, Math.PI * 1.5, Math.PI * 0.5);
  ctx.closePath();
};
const flame = (ctx) => {
  ctx.moveTo(0, -1);
  ctx.bezierCurveTo(0.35, -0.45, 0.85, -0.1, 0.6, 0.45);
  ctx.bezierCurveTo(0.45, 0.85, -0.45, 0.85, -0.6, 0.45);
  ctx.bezierCurveTo(-0.8, 0, -0.2, -0.35, 0, -1);
  ctx.closePath();
};
const drop = (ctx) => {
  ctx.moveTo(0, -1);
  ctx.bezierCurveTo(0.2, -0.6, 0.75, 0, 0.7, 0.35);
  ctx.arc(0, 0.35, 0.7, 0, Math.PI);
  ctx.bezierCurveTo(-0.75, 0, -0.2, -0.6, 0, -1);
  ctx.closePath();
};
const fish = (ctx) => {
  ctx.moveTo(1, 0);
  ctx.bezierCurveTo(0.6, -0.55, -0.3, -0.55, -0.55, 0);
  ctx.bezierCurveTo(-0.3, 0.55, 0.6, 0.55, 1, 0);
  ctx.moveTo(-0.45, 0);
  ctx.lineTo(-1, -0.45);
  ctx.quadraticCurveTo(-0.85, 0, -1, 0.45);
  ctx.closePath();
};
const pad = (ctx) => {
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 1, 0.25, Math.PI * 2 - 0.25);
  ctx.closePath();
};

function twinkles(ctx, r, n, color = '#f4ead2') {
  for (let i = 0; i < n; i++) {
    const x = PANEL.x + 14 + r() * (PANEL.w - 28), y = PANEL.y + 14 + r() * (PANEL.h * 0.5);
    felt(ctx, r, x, y, 4 + r() * 5, r() * 2, star(4, 0.35), color, { stitch: false, shadow: false });
  }
}

/** The pictures, drawn into PANEL. Add one here and name it in experiences.js. */
const ART = {
  canvas(ctx, r) {
    const cx = PANEL.x + PANEL.w / 2, cy = PANEL.y + PANEL.h / 2 + 4;
    twinkles(ctx, r, 9);
    // a painted swirl, the canvas itself
    yarn(ctx, (c) => {
      for (let i = 0; i <= 80; i++) {
        const a = i * 0.16, rad = 6 + i * 0.95;
        const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad * 0.9;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
    }, '#f2c65a', 6);
    felt(ctx, r, cx - 70, cy - 62, 34, -0.2, flame, '#e0703c', { thread: '#fbd9a0' });
    felt(ctx, r, cx - 70, cy - 52, 17, -0.2, flame, '#f2c65a', { stitch: false });
    felt(ctx, r, cx + 72, cy - 58, 30, 0.15, drop, '#6fa8dc', { thread: '#e6f2fb' });
    felt(ctx, r, cx - 66, cy + 70, 32, 0.7, leaf, '#6f9a4a', { thread: '#d9ecb8' });
    felt(ctx, r, cx + 70, cy + 70, 40, 0, cloud, '#f4ead2', { thread: '#b59a72' });
    bead(ctx, cx, cy, 11, '#f2c65a');
  },
  tent(ctx, r) {
    const cx = PANEL.x + PANEL.w / 2, base = PANEL.y + PANEL.h - 18;
    twinkles(ctx, r, 12, '#f2c65a');
    felt(ctx, r, PANEL.x + PANEL.w - 56, PANEL.y + 52, 30, 0.3, crescent(0.55), '#f2c65a', { thread: '#fff3c4' });
    // the tent: a felt cone with stripes and a gold knob
    felt(ctx, r, cx, base - 78, 86, 0, poly([[0, -1], [0.95, 0.9], [-0.95, 0.9]]), '#c9824f', { thread: '#fbe4c4' });
    for (const k of [-0.45, 0, 0.45]) felt(ctx, r, cx + k * 70, base - 30, 22, 0, poly([[0, -1.6], [0.45, 1], [-0.45, 1]]), '#8a3f5a', { stitch: false, shadow: false });
    felt(ctx, r, cx, base - 34, 34, 0, poly([[0, -1.3], [0.62, 1], [-0.62, 1]]), '#2b2233', { stitch: false, shadow: false });
    bead(ctx, cx, base - 166, 9, '#f2c65a');
    // a crystal ball and a card
    bead(ctx, cx - 74, base - 18, 17, '#b49cff');
    ctx.save();
    ctx.translate(cx + 74, base - 26);
    ctx.rotate(0.18);
    paper(ctx, r, -17, -26, 34, 52, '#f4ead2', 5);
    felt(ctx, r, 0, 0, 9, 0, star(5, 0.45), '#5b3a6e', { stitch: false, shadow: false });
    ctx.restore();
  },
  stack(ctx, r) {
    const cx = PANEL.x + PANEL.w / 2, base = PANEL.y + PANEL.h - 14;
    felt(ctx, r, PANEL.x + 58, PANEL.y + 46, 30, 0, cloud, '#fbf6ea', { thread: '#c9d8e4' });
    felt(ctx, r, PANEL.x + PANEL.w - 50, PANEL.y + 92, 22, 0, cloud, '#fbf6ea', { thread: '#c9d8e4' });
    const cols = ['#c8564b', '#e0a43c', '#6f9a4a', '#3b5b92', '#d98a9b', '#2f7d6d', '#f2c65a'];
    let w = 150, x = cx;
    for (let i = 0; i < 7; i++) {
      const y = base - 14 - i * 27;
      slab(ctx, r, x, y, w, 24, cols[i]);
      x += (r() - 0.5) * 16;
      w -= 6 + r() * 8;
    }
    // one more, sliding in from the side
    slab(ctx, r, cx + 52, base - 14 - 7 * 27 - 20, w, 24, '#b8577a');
    ctx.globalAlpha = 0.6;
    yarn(ctx, (c) => { c.moveTo(cx + 52 - w / 2 - 34, base - 211); c.lineTo(cx + 52 - w / 2 - 12, base - 211); }, '#fbf6ea', 3);
    ctx.globalAlpha = 1;
  },
  pond(ctx, r) {
    const cx = PANEL.x + PANEL.w / 2, cy = PANEL.y + PANEL.h / 2 + 10;
    oval(ctx, r, cx, cy, 112, 96, '#3e7fa6', { thread: '#bfe0f0', inset: 7 });
    oval(ctx, r, cx + 6, cy + 4, 84, 70, '#2f6a8e', { stitch: false, shadow: false });
    felt(ctx, r, cx - 70, cy - 52, 24, 0.6, pad, '#6f9a4a', { thread: '#d9ecb8' });
    felt(ctx, r, cx + 78, cy + 44, 20, 2.4, pad, '#7fae55', { thread: '#d9ecb8' });
    felt(ctx, r, cx - 60, cy - 58, 6, 0, star(6, 0.5), '#efb3a8', { stitch: false });
    felt(ctx, r, cx - 30, cy + 30, 26, 0.25, fish, '#e0703c', { thread: '#fbd9a0' });
    bead(ctx, cx - 14, cy + 25, 2.6, '#2b2233');
    felt(ctx, r, cx + 46, cy - 20, 19, Math.PI - 0.3, fish, '#f2c65a', { thread: '#fff3c4' });
    // the bobber and its ripples
    for (const k of [1, 1.7]) sew(ctx, (c) => c.ellipse(cx + 26, cy + 52, 14 * k, 6 * k, 0, 0, Math.PI * 2), '#bfe0f0', 1.6, [4, 4]);
    bead(ctx, cx + 26, cy + 46, 9, '#c8564b');
    ctx.fillStyle = '#fbf6ea';
    ctx.beginPath();
    ctx.arc(cx + 26, cy + 46, 9, Math.PI * 0.05, Math.PI * 0.95);
    ctx.fill();
    yarn(ctx, (c) => { c.moveTo(cx + 26, cy + 37); c.quadraticCurveTo(cx + 60, PANEL.y + 20, PANEL.x + PANEL.w - 8, PANEL.y + 8); }, '#f4ead2', 2);
  },
};

function titleText(ctx, text, x, y, maxW, size, weight = 600, family = 'Georgia, "Times New Roman", serif') {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > 11) ctx.font = `${weight} ${--s}px ${family}`;
  ctx.fillText(text, x, y);
}

const cache = new Map();
const waiting = new Map();

/**
 * The poster for experience `x` on a canvas (COVER_W × COVER_H), cached.
 * With `cover.image`, the picture arrives a moment later: `onReady(canvas)` runs then.
 */
export function coverCanvas(x, onReady) {
  if (cache.has(x.id)) {
    if (onReady && waiting.has(x.id)) waiting.get(x.id).push(onReady);
    return cache.get(x.id);
  }
  const c = canvas(COVER_W, COVER_H), ctx = c.getContext('2d');
  const r = rng([...x.id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0);
  const bg = x.cover?.bg || '#2f7d6d';
  paper(ctx, r, 0, 0, COVER_W, COVER_H, '#f3e8d0', 18);
  sew(ctx, (k) => k.roundRect(8, 8, COVER_W - 16, COVER_H - 16, 13), '#b59a72', 1.4, [4, 4]);
  ctx.save();
  ctx.shadowColor = 'rgba(40,22,12,0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.clip();
  fibers(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, bg, r, 1.1);
  (ART[x.cover?.art] || ART.stack)(ctx, r);
  ctx.restore();
  sew(ctx, (k) => k.roundRect(PANEL.x + 8, PANEL.y + 8, PANEL.w - 16, PANEL.h - 16, 8), shade(bg, 0.55), 1.6, [6, 4]);
  // the title strip
  ctx.fillStyle = '#2b2233';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  titleText(ctx, x.title, COVER_W / 2, COVER_H - 52, COVER_W - 40, 30);
  ctx.fillStyle = '#7a6550';
  titleText(ctx, `by ${x.maker}`, COVER_W / 2, COVER_H - 24, COVER_W - 60, 16, 600, 'system-ui, -apple-system, sans-serif');
  cache.set(x.id, c);
  if (x.cover?.image) {
    waiting.set(x.id, onReady ? [onReady] : []);
    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
      ctx.clip();
      const k = Math.max(PANEL.w / img.width, PANEL.h / img.height);
      ctx.drawImage(img, PANEL.x + (PANEL.w - img.width * k) / 2, PANEL.y + (PANEL.h - img.height * k) / 2, img.width * k, img.height * k);
      ctx.restore();
      urls.delete(x.id);
      for (const f of waiting.get(x.id) || []) f(c);
      waiting.delete(x.id);
    };
    img.src = x.cover.image;
  }
  return c;
}

const urls = new Map();
/** The poster as an image URL, for the cards and the catalog sheet. */
export function coverURL(x) {
  if (!urls.has(x.id)) urls.set(x.id, coverCanvas(x).toDataURL('image/jpeg', 0.88));
  return urls.get(x.id);
}
