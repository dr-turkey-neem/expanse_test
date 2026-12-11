// Felt Stack: felt slabs slide in from the side; tap (or Space) to drop one on the stack. Whatever
// hangs over the edge is snipped off and tumbles away, so the stack narrows unless you land it
// just right ("Perfect!", and three in a row grows it back a little). Miss the stack and it's over.
// The block's best is a dashed yarn line to aim for. Drawn on a 2D canvas in the craft-box style.
import { rng, canvas as makeCanvas, felt, star, bead, shade } from '../felt.js';
import { slab } from '../covers.js';
import { sound } from '../../audio/index.js';

const COLORS = ['#c8564b', '#e0a43c', '#6f9a4a', '#3b5b92', '#d98a9b', '#2f7d6d', '#f2c65a', '#b8577a', '#7a9fc4', '#c9824f'];
const S = {
  h: 26, // slab height (px)
  speed: 150, // px/s at first…
  faster: 8, // …and this much faster per slab…
  maxSpeed: 430, // …up to this
  perfect: 4, // px: land this close and it counts as perfect
  grow: 10, // px a slab grows back after three perfects in a row
};

export function start(host, api) {
  const cv = document.createElement('canvas');
  host.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const fit = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = host.clientWidth; H = host.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  const r = rng(Date.now() & 0xffff);

  // a slab is drawn once onto its own little canvas, then stamped every frame
  const art = (w, color) => {
    const pad = 8, c = makeCanvas(Math.ceil((w + pad * 2) * dpr), Math.ceil((S.h + pad * 2) * dpr));
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    slab(g, r, w / 2 + pad, S.h / 2 + pad, w, S.h, color, { inset: 4.5 });
    return { c, pad };
  };
  const clouds = Array.from({ length: 5 }, (_, i) => {
    const c = makeCanvas(160 * dpr, 90 * dpr), g = c.getContext('2d');
    g.scale(dpr, dpr);
    felt(g, r, 80, 50, 30, 0, (k) => { k.arc(-0.9, 0.2, 0.7, Math.PI * 0.5, Math.PI * 1.5); k.arc(0, -0.25, 0.95, Math.PI, 0); k.arc(0.9, 0.2, 0.7, Math.PI * 1.5, Math.PI * 0.5); k.closePath(); }, '#fbf6ea', { thread: '#c9d8e4' });
    return { c, x: r(), y: 0.08 + i * 0.22 + r() * 0.08, s: 0.6 + r() * 0.5, v: 4 + r() * 8 };
  });

  let st;
  function reset() {
    const baseW = Math.min((W || 360) * 0.56, 240);
    const base = { x: 0, w: baseW, color: api.color?.() || '#2f7d6d' };
    base.art = art(base.w, base.color);
    st = {
      stack: [base], scraps: [], puffs: [], cam: 0, camGoal: 0, zoom: 1, zoomGoal: 1,
      moving: null, streak: 0, over: false, overT: 0, ended: false, hintT: 0, perfectT: 0, perfectText: '', passed: false, passT: 0, squash: 0,
    };
    next();
  }
  function next() {
    const top = st.stack[st.stack.length - 1], n = st.stack.length;
    const color = COLORS[(n + 2) % COLORS.length];
    const from = n % 2 ? -1 : 1;
    const range = Math.max((W || 360) / 2 - 14, top.w * 1.1);
    st.moving = { x: from * range, w: top.w, color, dir: -from, range, art: art(top.w, color), y: n * S.h };
  }

  function drop() {
    if (!st || st.over) return;
    const m = st.moving, top = st.stack[st.stack.length - 1];
    const dx = m.x - top.x;
    st.hintT = Math.max(st.hintT, 0.01);
    if (Math.abs(dx) <= Math.max(S.perfect, m.w * 0.03)) {
      st.streak++;
      let w = m.w;
      if (st.streak >= 3 && w < st.stack[0].w) w = Math.min(st.stack[0].w, w + S.grow);
      const s = { x: top.x, w, color: m.color };
      s.art = w === m.w ? m.art : art(w, m.color);
      st.stack.push(s);
      st.perfectT = 1;
      st.perfectText = st.streak >= 3 ? `Perfect ×${st.streak}` : 'Perfect!';
      sound.play('tap', st.stack.length, st.streak);
      for (let i = 0; i < 10; i++) st.puffs.push({ x: top.x + (r() - 0.5) * w, y: m.y + S.h * 0.5, vx: (r() - 0.5) * 120, vy: 60 + r() * 120, t: 0, life: 0.7 + r() * 0.4, star: true, color: ['#f2c65a', '#fbf6ea', '#efb3a8'][i % 3] });
    } else if (Math.abs(dx) >= m.w) {
      // missed it: the slab tumbles off and that's the stack
      st.scraps.push({ x: m.x, y: m.y, w: m.w, art: m.art, vx: Math.sign(dx) * 60, vy: 0, rot: 0, vr: Math.sign(dx) * 2.2 });
      st.moving = null;
      st.over = true;
      st.streak = 0;
      sound.play('tumble');
      return;
    } else {
      st.streak = 0;
      const w = m.w - Math.abs(dx);
      const x = top.x + dx / 2;
      const s = { x, w, color: m.color };
      s.art = art(w, m.color);
      st.stack.push(s);
      const cw = Math.abs(dx), cx = x + Math.sign(dx) * (w / 2 + cw / 2);
      sound.play('tap', st.stack.length);
      sound.play('snip');
      st.scraps.push({ x: cx, y: m.y, w: cw, art: art(cw, m.color), vx: Math.sign(dx) * (40 + r() * 60), vy: 30, rot: 0, vr: Math.sign(dx) * (2 + r() * 3) });
      for (let i = 0; i < 5; i++) st.puffs.push({ x: x + Math.sign(dx) * w / 2, y: m.y + S.h * 0.3, vx: Math.sign(dx) * (20 + r() * 60), vy: 20 + r() * 50, t: 0, life: 0.5 + r() * 0.3, color: shade(m.color, 0.3) });
    }
    st.squash = 1;
    next();
  }

  const onDown = (e) => { e.preventDefault(); drop(); };
  const onKey = (e) => { if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') && !st.over) { e.preventDefault(); drop(); } };
  cv.addEventListener('pointerdown', onDown);
  addEventListener('keydown', onKey);

  // ---------- drawing ----------
  const ground = () => H - 64;
  const sy = (wy) => ground() - (wy - st.cam); // screen y of a world height (before zoom)

  function sky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    const k = Math.min(1, st.cam / 1600); // higher up, the sky deepens toward dusk
    g.addColorStop(0, k > 0.5 ? '#6f7fb8' : '#a9cde6');
    g.addColorStop(0.6, k > 0.5 ? '#d9a7b5' : '#d8e8ef');
    g.addColorStop(1, '#f6e3c4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const c of clouds) {
      const x = ((c.x * (W + 200) + performance.now() / 1000 * c.v) % (W + 200)) - 160;
      const y = ((c.y * H + st.cam * 0.25 * c.s) % (H + 90)) - 40;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(c.c, x, y, 160 * c.s, 90 * c.s);
    }
    ctx.globalAlpha = 1;
  }

  function hills() {
    const y = sy(0);
    if (y > H + 40) return;
    ctx.save();
    ctx.fillStyle = '#7aa44a';
    ctx.beginPath();
    // wide enough to fill the view when it zooms out over a tall stack
    ctx.moveTo(-W * 3, y + 12);
    for (let x = -W * 3; x <= W * 4; x += 20) ctx.lineTo(x, y + 6 + Math.sin(x * 0.03) * 5);
    ctx.lineTo(W * 4, H * 8); ctx.lineTo(-W * 3, H * 8); ctx.closePath();
    ctx.shadowColor = 'rgba(40,22,12,0.25)'; ctx.shadowBlur = 6;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#c4dca0'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = -W * 3; x <= W * 4; x += 20) ctx.lineTo(x, y + 13 + Math.sin(x * 0.03) * 5);
    ctx.stroke();
    ctx.restore();
  }

  function stamp(s, wy, extra = 0) {
    const x = W / 2 + s.x - s.w / 2 - s.art.pad, y = sy(wy + S.h) - s.art.pad;
    ctx.drawImage(s.art.c, x, y - extra, (s.w + s.art.pad * 2), (S.h + s.art.pad * 2) + extra);
  }

  function bestLine() {
    const best = api.top?.()[0];
    if (!best || best.n < 1) return;
    const wy = (best.n + 1) * S.h;
    const y = sy(wy);
    if (y < -20 || y > H + 20) return;
    const passed = st.stack.length - 1 > best.n;
    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = passed ? '#e0a43c' : '#b8577a';
    ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(W - 8, y); ctx.stroke();
    ctx.setLineDash([]);
    const text = `${best.name} · ${best.n}`;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = '#fffaf0'; ctx.shadowColor = 'rgba(40,22,12,0.25)'; ctx.shadowBlur = 4;
    ctx.beginPath(); ctx.roundRect(W - tw - 12, y - 24, tw, 20, 10); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = passed ? '#8a5f12' : '#8a3f5a';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, W - tw - 3, y - 14);
    ctx.restore();
  }

  function markers() {
    // a little felt flag every ten slabs
    ctx.save();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let n = 10; n < st.stack.length + 20; n += 10) {
      const y = sy((n + 1) * S.h);
      if (y < -20 || y > H) continue;
      ctx.fillStyle = '#8a5a3b';
      ctx.fillRect(14, y - 2, 2, 24);
      ctx.fillStyle = n < st.stack.length ? '#e0a43c' : '#fbf6ea';
      ctx.beginPath(); ctx.moveTo(16, y - 2); ctx.lineTo(42, y + 5); ctx.lineTo(16, y + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5c4a3a';
      ctx.fillText(n, 46, y + 5);
    }
    ctx.restore();
  }

  function frame(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // camera: keep the top of the stack a bit above the middle; when it's over, show the whole stack
    const n = st.stack.length;
    st.camGoal = Math.max(0, (n + 1) * S.h - (ground() - H * 0.42));
    if (st.over) {
      const tall = (n + 1) * S.h + 40;
      st.zoomGoal = Math.min(1, Math.max(0.15, ground() - Math.min(310, H * 0.5)) / tall); // the whole stack, under the score card
      st.camGoal = 0;
    }
    st.cam += (st.camGoal - st.cam) * (1 - Math.exp(-dt * 5));
    st.zoom += (st.zoomGoal - st.zoom) * (1 - Math.exp(-dt * 3));

    sky();
    ctx.save();
    // zoom out around the ground's middle
    ctx.translate(W / 2, ground());
    ctx.scale(st.zoom, st.zoom);
    ctx.translate(-W / 2, -ground());
    hills();
    markers();
    bestLine();
    // the stack (only what's on screen); the top slab squashes a little as it lands
    st.squash = Math.max(0, st.squash - dt * 5);
    for (let i = 0; i < n; i++) {
      if (i === n - 1 && st.squash > 0) {
        const k = Math.sin(st.squash * Math.PI) * 4;
        stamp(st.stack[i], i * S.h, -k);
      } else stamp(st.stack[i], i * S.h);
    }
    // the moving slab
    const m = st.moving;
    if (m && !st.over) {
      const speed = Math.min(S.maxSpeed, S.speed + (n - 1) * S.faster);
      m.x += m.dir * speed * dt;
      if (m.x > m.range) { m.x = m.range; m.dir = -1; }
      if (m.x < -m.range) { m.x = -m.range; m.dir = 1; }
      stamp(m, m.y + Math.sin(performance.now() / 160) * 1.2);
    }
    // snipped pieces tumbling away
    for (const s of st.scraps) {
      s.vy -= 900 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
      ctx.save();
      ctx.translate(W / 2 + s.x, sy(s.y + S.h / 2));
      ctx.rotate(s.rot);
      ctx.drawImage(s.art.c, -s.w / 2 - s.art.pad, -S.h / 2 - s.art.pad, s.w + s.art.pad * 2, S.h + s.art.pad * 2);
      ctx.restore();
    }
    st.scraps = st.scraps.filter((s) => sy(s.y) < H / st.zoom + 200);
    // felt puffs and sparkles
    for (const p of st.puffs) {
      p.t += dt; p.vy -= 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.t / p.life;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      if (p.star) felt(ctx, r, W / 2 + p.x, sy(p.y), 6 * a + 2, p.t * 4, star(4, 0.4), p.color, { stitch: false, shadow: false });
      else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(W / 2 + p.x, sy(p.y), 4 * a + 1, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    st.puffs = st.puffs.filter((p) => p.t < p.life);
    ctx.restore();

    // the score, on a paper tag (the end card shows it once it's over)
    const score = n - 1;
    ctx.save();
    if (st.ended) ctx.globalAlpha = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 40px Georgia, serif';
    ctx.fillStyle = '#fffaf0e6'; ctx.shadowColor = 'rgba(40,22,12,0.25)'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.roundRect(W / 2 - 44, 14, 88, 56, 18); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#2b2233';
    ctx.fillText(score, W / 2, 44);
    // hints and cheers
    if (st.hintT < 1) {
      if (st.hintT > 0) st.hintT += dt * 2;
      ctx.globalAlpha = 1 - Math.max(0, st.hintT);
      ctx.font = 'italic 600 18px Georgia, serif';
      ctx.fillStyle = '#5b3a6e';
      ctx.fillText('Tap to drop it on the stack', W / 2, 96);
      ctx.globalAlpha = 1;
    }
    if (st.perfectT > 0) {
      st.perfectT = Math.max(0, st.perfectT - dt * 1.3);
      const p = 1 - st.perfectT;
      ctx.globalAlpha = Math.min(1, st.perfectT * 3);
      ctx.font = `700 ${22 + Math.sin(Math.min(1, p * 3) * Math.PI) * 6}px Georgia, serif`;
      ctx.fillStyle = '#8a5f12';
      ctx.fillText(st.perfectText, W / 2, 96 - p * 10);
      ctx.globalAlpha = 1;
    }
    const best = api.top?.()[0];
    if (best && !st.passed && score > best.n && best.name !== api.name?.()) { st.passed = true; st.passT = 1.8; }
    if (st.passT > 0) {
      st.passT -= dt;
      ctx.globalAlpha = Math.min(1, st.passT * 2);
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillStyle = '#8a5f12';
      ctx.fillText(`Past ${best?.name}'s best!`, W / 2, 124);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (st.over) {
      st.overT += dt;
      if (st.overT > 1.1 && !st.ended) { st.ended = true; api.end?.(score); }
    }
  }

  let raf = 0, last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (W && H) frame(dt);
    raf = requestAnimationFrame(loop);
  };
  reset();
  raf = requestAnimationFrame(loop);

  return {
    restart() { reset(); },
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('keydown', onKey);
      cv.remove();
    },
    /** For testing: drop now, and peek at the stack. */
    drop,
    get state() { return st; },
    advance(sec) { const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) frame(sec / n); },
  };
}
