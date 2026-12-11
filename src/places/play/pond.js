// Quiet Pond: ninety seconds by a felt pond. Tap the water to cast; a fish noses up and nibbles
// (the bobber twitches), then bites (it dips right under): tap then to land it. Too soon and it
// darts off; too late and it gets away. A golden koi is rare and counts for three.
// Drawn on a 2D canvas in the craft-box style.
import { rng, canvas as makeCanvas, felt, star, bead, shade, patch, yarn, sew } from '../felt.js';
import { sound } from '../../audio/index.js';

const ROUND = 90; // seconds
const KINDS = [
  { name: 'Button Carp', color: '#e0703c', size: 1, odds: 3 },
  { name: 'Moss Minnow', color: '#7fae55', size: 0.72, odds: 3 },
  { name: 'Blue Gill', color: '#5a7fb8', size: 0.9, odds: 3 },
  { name: 'Rosy Perch', color: '#d98a9b', size: 0.95, odds: 2 },
  { name: 'Golden Koi', color: '#f2c65a', size: 1.3, odds: 0.6, worth: 3 },
];
/** Darker (k < 0) or lighter #rrggbb, kept as #rrggbb so it can be shaded again. */
const hexShade = (c, k) => `#${[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('')}`;
const fishPath = (k) => {
  k.moveTo(1, 0);
  k.bezierCurveTo(0.6, -0.55, -0.3, -0.55, -0.55, 0);
  k.bezierCurveTo(-0.3, 0.55, 0.6, 0.55, 1, 0);
  k.closePath();
};
const tailPath = (k) => {
  k.moveTo(-0.45, 0);
  k.lineTo(-1.05, -0.48);
  k.quadraticCurveTo(-0.88, 0, -1.05, 0.48);
  k.closePath();
};

export function start(host, api) {
  const cv = document.createElement('canvas');
  host.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const r = rng(Date.now() & 0xffff);
  let pondArt = null;
  const fit = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = host.clientWidth; H = host.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    pondArt = null; // redrawn at the new size
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);

  // the pond: an oval of felt water in a felt meadow, drawn once per size
  const pond = () => {
    const top = 70, bottom = H - 150;
    return { cx: W / 2, cy: (top + bottom) / 2, rx: Math.min(W * 0.45, 380), ry: Math.max(90, (bottom - top) / 2) };
  };
  const inPond = (x, y, m = 0) => { const p = pond(); return ((x - p.cx) / (p.rx - m)) ** 2 + ((y - p.cy) / (p.ry - m)) ** 2 < 1; };
  function drawPondArt() {
    const c = makeCanvas(Math.ceil(W * dpr), Math.ceil(H * dpr)), g = c.getContext('2d');
    g.scale(dpr, dpr);
    const p = pond(), rr = rng(42);
    patch(g, rr, (k) => k.rect(0, 0, W, H), [0, 0, W, H], '#86ad55', { stitch: false, shadow: false, fiber: 0.5 });
    // a few felt flowers in the meadow
    for (let i = 0; i < 26; i++) {
      const a = rr() * Math.PI * 2, d = 1.12 + rr() * 0.5;
      const x = p.cx + Math.cos(a) * p.rx * d, y = p.cy + Math.sin(a) * p.ry * d;
      if (y > H - 20 || y < 8) continue;
      felt(g, rr, x, y, 5 + rr() * 4, rr() * 3, star(5, 0.5, 0.3), ['#fbf6ea', '#efb3a8', '#f2c65a'][i % 3], { stitch: false });
    }
    patch(g, rr, (k, d) => k.ellipse(p.cx, p.cy, p.rx + 10 - d, p.ry + 10 - d, 0, 0, Math.PI * 2), [p.cx - p.rx, p.cy - p.ry, p.rx * 2, p.ry * 2], '#c9a77a', { stitch: false, fiber: 0.6 });
    patch(g, rr, (k, d) => k.ellipse(p.cx, p.cy, p.rx - d, p.ry - d, 0, 0, Math.PI * 2), [p.cx - p.rx, p.cy - p.ry, p.rx * 2, p.ry * 2], '#3e7fa6', { thread: '#bfe0f0', inset: 9, fiber: 0.7 });
    patch(g, rr, (k, d) => k.ellipse(p.cx + 8, p.cy + 6, p.rx * 0.72 - d, p.ry * 0.68 - d, 0, 0, Math.PI * 2), [p.cx - p.rx, p.cy - p.ry, p.rx * 2, p.ry * 2], '#336f95', { stitch: false, shadow: false, fiber: 0.5 });
    // reeds at the edge
    for (const [a, n] of [[-2.5, 5], [0.4, 4], [2.2, 6]]) {
      const x = p.cx + Math.cos(a) * (p.rx + 4), y = p.cy + Math.sin(a) * (p.ry + 4);
      for (let i = 0; i < n; i++) yarn(g, (k) => { k.moveTo(x + (i - n / 2) * 6, y + 10); k.quadraticCurveTo(x + (i - n / 2) * 7 + 4, y - 20, x + (i - n / 2) * 9 + (rr() - 0.5) * 10, y - 34 - rr() * 18); }, i % 2 ? '#6f8a3a' : '#8a9a4a', 4);
    }
    return c;
  }

  // fish, sewn once per kind (above water when caught; dimmer under it)
  const fishArt = new Map();
  function artOf(kind, under) {
    const key = kind.name + under;
    if (!fishArt.has(key)) {
      const s = 31 * kind.size, c = makeCanvas(Math.ceil(s * 2.6 * dpr), Math.ceil(s * 1.6 * dpr)), g = c.getContext('2d');
      g.scale(dpr, dpr);
      const col = under ? hexShade(kind.color, -0.2) : kind.color;
      felt(g, r, s * 1.3, s * 0.8, s, 0, tailPath, hexShade(kind.color, under ? -0.32 : -0.12), { stitch: !under, shadow: !under });
      felt(g, r, s * 1.3, s * 0.8, s, 0, fishPath, col, { stitch: !under, shadow: !under, thread: shade(kind.color, 0.6) });
      bead(g, s * 1.3 + s * 0.52, s * 0.8 - s * 0.1, Math.max(1.6, s * 0.09), under ? '#1e3a4a' : '#2b2233');
      fishArt.set(key, { c, w: s * 2.6, h: s * 1.6 });
    }
    return fishArt.get(key);
  }
  const pickKind = () => {
    const total = KINDS.reduce((a, k) => a + k.odds, 0);
    let x = r() * total;
    for (const k of KINDS) if ((x -= k.odds) < 0) return k;
    return KINDS[0];
  };
  function spawnFish(edge) {
    const p = pond(), a = r() * Math.PI * 2, d = edge ? 0.85 : r() * 0.7;
    return { kind: pickKind(), x: p.cx + Math.cos(a) * p.rx * d, y: p.cy + Math.sin(a) * p.ry * d, h: r() * Math.PI * 2, v: 20 + r() * 20, wob: r() * 6, turn: 0, scare: 0, fade: edge ? 0 : 1 };
  }

  let st;
  function reset() {
    st = {
      t: 0, left: ROUND, score: 0, basket: [], fish: Array.from({ length: 6 }, () => spawnFish(false)),
      bob: null, // { x, y, phase: 'fly'|'float'|'nibble'|'bite'|'reel', t, fish, nibbles }
      flying: [], ripples: [], pops: [], pads: Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2 + r(), d: 0.55 + r() * 0.35, s: 14 + r() * 10, rot: r() * 6, flower: i % 2 === 0 })),
      over: false, ended: false, hint: true,
    };
  }

  const rod = () => ({ x: W / 2 + 40, y: H - 40 });

  function cast(x, y) {
    if (!inPond(x, y, 24)) { const p = pond(); const a = Math.atan2((y - p.cy) / p.ry, (x - p.cx) / p.rx); x = p.cx + Math.cos(a) * (p.rx - 30); y = p.cy + Math.sin(a) * (p.ry - 30); }
    const o = rod();
    st.bob = { x, y, fx: o.x, fy: o.y - 120, phase: 'fly', t: 0, fish: null, nibbles: 0, wait: 0.6 + r() * 1.6 };
    sound.play('cast');
    st.hint = false;
  }

  function say(text, x, y, color = '#fbf6ea', big = false) { st.pops.push({ text, x, y, t: 0, color, big }); }

  function tap(x, y) {
    if (st.over) return;
    const b = st.bob;
    if (!b || b.phase === 'fly' || b.phase === 'reel') { if (!b) cast(x, y); return; }
    if (b.phase === 'bite') {
      // landed it
      const f = b.fish, worth = f.kind.worth || 1;
      st.score += worth;
      st.basket.push(f.kind);
      st.fish = st.fish.filter((k) => k !== f);
      st.flying.push({ kind: f.kind, x: b.x, y: b.y, t: 0, from: { x: b.x, y: b.y } });
      say(worth > 1 ? `${f.kind.name}! +${worth}` : `${f.kind.name}!`, b.x, b.y - 30, f.kind.worth ? '#f2c65a' : '#fbf6ea', true);
      sound.play('splash', worth > 1);
      ripple(b.x, b.y, 3);
      st.bob = null;
      const round = st;
      setTimeout(() => { if (st === round && !st.over) st.fish.push(spawnFish(true)); }, 1200);
      return;
    }
    if (b.phase === 'nibble') {
      say('Too soon!', b.x, b.y - 26, '#fbe4c4');
      sound.play('aww');
      scare(b.fish);
      b.fish = null;
      b.phase = 'float';
      b.wait = 1.5 + r() * 2;
      return;
    }
    // just floating: reel in and cast where you tapped
    cast(x, y);
  }
  function scare(f) { if (!f) return; f.scare = 1.4; f.h += Math.PI + (r() - 0.5); f.v = 120; }
  function ripple(x, y, n = 1, big = 1) { for (let i = 0; i < n; i++) st.ripples.push({ x, y, t: -i * 0.18, big }); }

  const onDown = (e) => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    tap(e.clientX - rect.left, e.clientY - rect.top);
  };
  cv.addEventListener('pointerdown', onDown);

  function step(dt) {
    st.t += dt;
    if (!st.over) {
      st.left -= dt;
      if (st.left <= 0) {
        st.left = 0;
        if (st.bob) { scare(st.bob.fish); st.bob = null; }
        st.over = true;
        st.overT = 0;
      }
    }
    const p = pond(), b = st.bob;
    // the bobber
    if (b) {
      b.t += dt;
      if (b.phase === 'fly' && b.t > 0.55) { b.phase = 'float'; b.t = 0; ripple(b.x, b.y, 2); sound.play('plop'); }
      if (b.phase === 'float') {
        b.wait -= dt;
        if (!b.fish && b.wait <= 0) {
          // the nearest fish that isn't scared comes over
          let best = null, bd = Infinity;
          for (const f of st.fish) { const d = Math.hypot(f.x - b.x, f.y - b.y); if (f.scare <= 0 && f.fade >= 1 && d < bd) { bd = d; best = f; } }
          if (best) { b.fish = best; best.hook = b; }
        }
        if (b.fish && Math.hypot(b.fish.x - b.x, b.fish.y - b.y) < 22) { b.phase = 'nibble'; b.t = 0; b.nibbles = Math.floor(r() * 3); b.next = 0.4 + r() * 0.5; }
      }
      if (b.phase === 'nibble') {
        b.next -= dt;
        if (b.next <= 0) {
          if (b.nibbles-- > 0) { b.dip = 1; b.next = 0.5 + r() * 0.7; ripple(b.x, b.y, 1, 0.6); sound.play('nibble'); }
          else { b.phase = 'bite'; b.t = 0; b.dip = 1; ripple(b.x, b.y, 3, 1.3); sound.play('bite'); }
        }
      }
      if (b.phase === 'bite' && b.t > 0.95) {
        say('It got away', b.x, b.y - 26, '#fbe4c4');
        sound.play('aww');
        scare(b.fish);
        b.fish = null;
        b.phase = 'float';
        b.wait = 1 + r() * 2;
      }
      b.dip = Math.max(0, (b.dip || 0) - dt * 3);
    }
    // fish wander, keep to the pond, come to the bobber
    for (const f of st.fish) {
      f.fade = Math.min(1, f.fade + dt * 0.8);
      f.scare = Math.max(0, f.scare - dt);
      f.wob += dt * (f.scare > 0 ? 14 : 6);
      let want = f.h + Math.sin(st.t * 0.6 + f.wob * 0.1) * 0.6;
      if (f.hook && f.hook === st.bob && f.scare <= 0) {
        const d = Math.hypot(st.bob.x - f.x, st.bob.y - f.y);
        want = Math.atan2(st.bob.y - f.y, st.bob.x - f.x);
        f.v = d > 22 ? Math.min(70, 30 + d * 0.25) : 4; // hurries over from far, slows to nose the bobber
      } else {
        f.hook = null;
        if (f.scare <= 0) f.v += (24 - f.v) * dt;
      }
      if (!inPond(f.x + Math.cos(f.h) * 30, f.y + Math.sin(f.h) * 30, 26)) want = Math.atan2(p.cy - f.y, p.cx - f.x);
      let dh = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h));
      f.h += Math.max(-2.4 * dt, Math.min(2.4 * dt, dh));
      f.x += Math.cos(f.h) * f.v * dt;
      f.y += Math.sin(f.h) * f.v * dt;
      if (r() < dt * 0.08) ripple(f.x, f.y, 1, 0.5);
    }
    for (const q of st.ripples) q.t += dt;
    st.ripples = st.ripples.filter((q) => q.t < 1.4);
    for (const q of st.pops) q.t += dt;
    st.pops = st.pops.filter((q) => q.t < 1.6);
    for (const q of st.flying) q.t += dt;
    st.flying = st.flying.filter((q) => q.t < 0.9);
    if (st.over) {
      st.overT += dt;
      if (st.overT > 1.2 && !st.flying.length && !st.ended) { st.ended = true; api.end?.(st.score); }
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!pondArt) pondArt = drawPondArt();
    ctx.drawImage(pondArt, 0, 0, W, H);
    const p = pond();
    // fish under the water
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.cx, p.cy, p.rx - 4, p.ry - 4, 0, 0, Math.PI * 2);
    ctx.clip();
    for (const f of st.fish) {
      const a = artOf(f.kind, true);
      ctx.save();
      ctx.globalAlpha = 0.88 * f.fade;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.h);
      ctx.scale(1 + Math.sin(f.wob) * 0.05, 1);
      ctx.drawImage(a.c, -a.w / 2, -a.h / 2, a.w, a.h);
      ctx.restore();
    }
    // ripples
    for (const q of st.ripples) {
      if (q.t < 0) continue;
      const k = q.t / 1.4;
      ctx.globalAlpha = (1 - k) * 0.8;
      sew(ctx, (c) => c.ellipse(q.x, q.y, 8 + k * 40 * q.big, (8 + k * 40 * q.big) * 0.45, 0, 0, Math.PI * 2), '#d6ecf6', 1.6, [4, 4]);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // lily pads drift on top
    for (const pd of st.pads) {
      const x = p.cx + Math.cos(pd.a + st.t * 0.01) * p.rx * pd.d, y = p.cy + Math.sin(pd.a + st.t * 0.01) * p.ry * pd.d;
      felt(ctx, r, x, y, pd.s, pd.rot + Math.sin(st.t * 0.3 + pd.a) * 0.05, (k) => { k.moveTo(0, 0); k.arc(0, 0, 1, 0.3, Math.PI * 2 - 0.3); k.closePath(); }, '#6f9a4a', { thread: '#d9ecb8' });
      if (pd.flower) felt(ctx, r, x + 3, y - 2, pd.s * 0.35, 0, star(6, 0.5, 0.3), '#efb3a8', { stitch: false });
    }
    // the line and the bobber
    const o = rod(), b = st.bob;
    if (b) {
      let bx = b.x, by = b.y;
      if (b.phase === 'fly') { const k = Math.min(1, b.t / 0.55); bx = o.x + (b.x - o.x) * k; by = o.y + (b.y - o.y) * k - Math.sin(k * Math.PI) * 90; }
      const bobY = b.phase === 'fly' ? 0 : Math.sin(st.t * 3) * 1.5 + (b.dip || 0) * (b.phase === 'bite' ? 10 : 4) + (b.phase === 'bite' ? 6 : 0);
      yarn(ctx, (c) => { c.moveTo(o.x - 30, o.y - 150); c.quadraticCurveTo((o.x + bx) / 2, Math.min(o.y, by) - 40, bx, by - 8 + bobY); }, '#f4ead2', 1.6);
      ctx.save();
      if (b.phase === 'bite') { ctx.beginPath(); ctx.rect(0, 0, W, by + bobY - 2); ctx.clip(); }
      bead(ctx, bx, by + bobY - 4, 9, '#c8564b');
      ctx.fillStyle = '#fbf6ea';
      ctx.beginPath(); ctx.arc(bx, by + bobY - 4, 9, Math.PI * 0.05, Math.PI * 0.95); ctx.fill();
      ctx.restore();
      if (b.phase === 'bite') {
        for (const k of [0, 1]) sew(ctx, (c) => c.arc(bx, by - 4, 18 + k * 10 + Math.sin(b.t * 20) * 2, 0, Math.PI * 2), '#fbf6ea', 2, [5, 4]);
        ctx.font = '800 40px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbf6ea';
        ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4;
        const y = by - 38 - Math.sin(Math.min(1, b.t * 6) * Math.PI) * 8;
        ctx.strokeText('!', bx, y); ctx.fillText('!', bx, y);
      }
    }
    // the rod
    yarn(ctx, (c) => { c.moveTo(o.x + 30, o.y + 40); c.quadraticCurveTo(o.x, o.y - 60, o.x - 30, o.y - 150); }, '#a7764c', 7);
    bead(ctx, o.x + 16, o.y + 4, 11, '#5e7f6a');
    // caught fish fly to the basket
    const bk = { x: W - 70, y: H - 52 };
    for (const q of st.flying) {
      const k = Math.min(1, q.t / 0.9), a = artOf(q.kind, false);
      const x = q.from.x + (bk.x - q.from.x) * k, y = q.from.y + (bk.y - q.from.y) * k - Math.sin(k * Math.PI) * 120;
      ctx.save(); ctx.translate(x, y); ctx.rotate(k * Math.PI * 2.2); ctx.scale(1.4 - k * 0.6, 1.4 - k * 0.6);
      ctx.drawImage(a.c, -a.w / 2, -a.h / 2, a.w, a.h); ctx.restore();
    }
    // the basket, with the last few catches peeking out
    const shown = st.basket.slice(-5);
    shown.forEach((k, i) => {
      const a = artOf(k, false);
      ctx.save(); ctx.translate(bk.x - 26 + i * 13, bk.y - 16 - (i % 2) * 5); ctx.rotate(-1.2 + i * 0.5); ctx.scale(0.62, 0.62);
      ctx.drawImage(a.c, -a.w / 2, -a.h / 2, a.w, a.h); ctx.restore();
    });
    patch(ctx, r, (c, d) => c.roundRect(bk.x - 48 + d, bk.y - 14 + d, 96 - 2 * d, 46 - 2 * d, 14 - d / 2), [bk.x - 48, bk.y - 14, 96, 46], '#c9824f', { thread: '#fbe4c4', fiber: 0 });
    ctx.font = '700 20px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fbf6ea';
    ctx.fillText(st.score, bk.x, bk.y + 9);
    // time, top middle, on a paper tag
    const secs = Math.ceil(st.left);
    ctx.save();
    ctx.fillStyle = '#fffaf0e6'; ctx.shadowColor = 'rgba(40,22,12,0.25)'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.roundRect(W / 2 - 52, 12, 104, 44, 16); ctx.fill();
    ctx.restore();
    ctx.font = '700 24px Georgia, serif'; ctx.fillStyle = secs <= 10 && !st.over ? '#c8564b' : '#2b2233';
    ctx.fillText(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, 35);
    // words that pop up
    for (const q of st.pops) {
      const k = q.t / 1.6;
      ctx.globalAlpha = k < 0.75 ? 1 : (1 - k) / 0.25;
      ctx.font = `${q.big ? 800 : 700} ${q.big ? 22 : 17}px Georgia, serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = '#2b2233aa'; ctx.fillStyle = q.color;
      const y = q.y - k * 30;
      ctx.strokeText(q.text, q.x, y); ctx.fillText(q.text, q.x, y);
    }
    ctx.globalAlpha = 1;
    if (st.hint) {
      ctx.font = 'italic 600 19px Georgia, serif'; ctx.fillStyle = '#fbf6ea';
      ctx.globalAlpha = 0.75 + Math.sin(st.t * 3) * 0.25;
      ctx.fillText('Tap the water to cast', p.cx, p.cy);
      ctx.globalAlpha = 1;
    } else if (st.bob && st.bob.phase !== 'bite' && st.basket.length === 0 && st.t < 25) {
      ctx.font = 'italic 600 15px Georgia, serif'; ctx.fillStyle = '#fbf6eacc';
      ctx.fillText('wait for the dip… then tap', W / 2, 76);
    }
  }

  let raf = 0, last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (W && H) { step(dt); draw(); }
    raf = requestAnimationFrame(loop);
  };
  reset();
  raf = requestAnimationFrame(loop);

  return {
    restart() { reset(); },
    stop() { cancelAnimationFrame(raf); ro.disconnect(); cv.remove(); },
    /** For testing. */
    get state() { return st; },
    tap,
    advance(sec) { const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) step(sec / n); draw(); },
  };
}
