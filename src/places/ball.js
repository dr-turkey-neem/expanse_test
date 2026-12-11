// Felt ball on the page: a big stitched patchwork ball in the plaza, two felt hoops and a scoreboard.
// The block's server owns the ball (server/ball.js). This page runs the same physics (ball-rules.js) a
// step ahead, so the ball answers your own bump at once: it tells the server what it saw, ignores the
// server's older news until the server has heard, and eases any difference away instead of jumping.
import * as THREE from 'three';
import { BALL, THINGS, rollBall, pushBall } from './ball-rules.js';
import { PLAZA } from '../world/plaza.js';
import { rng, canvas, fibers, sew, shade } from './felt.js';
import { tex } from '../world/textures.js';
import { craft } from '../world/craft.js';

const PATCHES = ['#e8604c', '#f2b84b', '#4fa3a5', '#8e6cc9', '#f6efe0', '#e98fb0', '#6cae5a', '#3b6aa8'];
const HOOPS = { [-1]: { color: '#e8604c', trim: '#f6efe0' }, [1]: { color: '#3f9f95', trim: '#f2c452' } };
const KICK_EVERY = 70; // ms between bumps sent to the server, at most
const r2 = (v) => Math.round(v * 100) / 100;

function patchwork() {
  const W = 1024, H = 512, c = canvas(W, H), ctx = c.getContext('2d'), r = rng(23);
  const rows = [0, 0.17, 0.5, 0.83, 1].map((k) => k * H);
  ctx.fillStyle = '#f6efe0';
  ctx.fillRect(0, 0, W, rows[1]);
  ctx.fillStyle = '#e8604c';
  ctx.fillRect(0, rows[3], W, H - rows[3]);
  fibers(ctx, 0, 0, W, rows[1], '#f6efe0', r, 0.8, 2);
  fibers(ctx, 0, rows[3], W, H - rows[3], '#e8604c', r, 0.8, 2);
  for (let j = 1; j <= 2; j++) {
    const y0 = rows[j], y1 = rows[j + 1], off = j === 2 ? W / 12 : 0;
    for (let i = -1; i < 6; i++) {
      const x0 = off + (i * W) / 6, color = PATCHES[(i + 6 + j * 3) % PATCHES.length];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, W / 6, y1 - y0);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(x0, y0, W / 6, y1 - y0);
      fibers(ctx, x0, y0, W / 6, y1 - y0, color, r, 0.9, 2);
      ctx.restore();
      sew(ctx, (k) => { k.moveTo(x0 + 7, y0 + 4); k.lineTo(x0 + 7, y1 - 4); }, shade(color, 0.6), 3, [9, 7]);
      ctx.fillStyle = shade(color, -0.25);
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x0 - 2, y0, 4, y1 - y0);
      ctx.globalAlpha = 1;
    }
  }
  for (const y of [rows[1], rows[2], rows[3]]) {
    ctx.fillStyle = 'rgba(60,30,20,0.35)';
    ctx.fillRect(0, y - 2, W, 4);
    sew(ctx, (k) => { k.moveTo(0, y - 8); k.lineTo(W, y - 8); }, '#fff6df', 3, [9, 7]);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function drawBoard(ctx, top) {
  const W = 512, H = 320, r = rng(5);
  ctx.fillStyle = '#2f5f55';
  ctx.fillRect(0, 0, W, H);
  fibers(ctx, 0, 0, W, H, '#2f5f55', r, 1, 2);
  sew(ctx, (k) => k.roundRect(12, 12, W - 24, H - 24, 18), '#f2c452', 3, [10, 7]);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 46px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Felt ball', W / 2, 58);
  ctx.font = '700 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  if (!top.length) {
    ctx.globalAlpha = 0.75;
    ctx.fillText('· · ·', W / 2, 180);
    ctx.globalAlpha = 1;
    return;
  }
  top.slice(0, 4).forEach((e, i) => {
    const y = 120 + i * 50;
    const color = PATCHES[i % PATCHES.length];
    ctx.fillStyle = i === 0 ? '#f2c452' : '#fff3d6';
    ctx.textAlign = 'left';
    ctx.fillText(e.name.slice(0, 14), 48, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(e.n), W - 48, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(30, y, 8, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function createBall({ scene, net, you, others, colliders, bubbles }) {
  // ---------- the ball ----------
  const R = BALL.r;
  const holder = new THREE.Group(); // where it is, and its squash
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(R, 40, 28),
    new THREE.MeshStandardMaterial({ map: patchwork(), roughness: 1, bumpMap: tex('feltBump', 3), bumpScale: 1.6 }),
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  holder.add(ball);
  scene.add(holder);

  // ---------- the hoops: stitched felt arches at either end of the plaza ----------
  const hoops = {};
  for (const side of [-1, 1]) {
    const { color, trim } = HOOPS[side];
    const g = new THREE.Group();
    g.position.set(0, 0, side * BALL.goalZ);
    const A = BALL.goalHalf + 0.17, segs = 7;
    const m1 = craft('felt', color), m2 = craft('felt', trim);
    for (let k = 0; k < segs; k++) {
      const seg = new THREE.Mesh(new THREE.TorusGeometry(A, 0.2, 10, 8, Math.PI / segs + 0.01), k % 2 ? m2 : m1);
      seg.rotation.z = (k * Math.PI) / segs;
      seg.castShadow = true;
      g.add(seg);
    }
    for (const s of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.14, 16), craft('clay', '#c4b8a6'));
      foot.position.set(s * A, 0.07, 0);
      foot.castShadow = true;
      g.add(foot);
    }
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 2), craft('knit', trim, { tile: 0.3 }));
    pom.position.y = A + 0.32;
    pom.castShadow = true;
    g.add(pom);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 0.3), craft('felt', color));
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.045;
    g.add(line);
    scene.add(g);
    hoops[side] = { g, pom, wiggle: 0 };
  }

  // ---------- the scoreboard: felt on a tall toy-wood frame, high enough to read over the fountain ----------
  const boardCanvas = canvas(512, 320);
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const board = new THREE.Group();
  board.position.set(PLAZA.board.x, 0, PLAZA.board.z);
  board.rotation.y = 0.28; // toward the camera's usual side
  const wood = craft('wood', '#cf9558');
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.4, 12), wood);
  leg.position.set(0, 1.2, -0.08);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.16, 16), craft('clay', '#c4b8a6'));
  foot.position.set(0, 0.08, -0.08);
  for (const m of [leg, foot]) { m.castShadow = true; board.add(m); }
  const face = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 1 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.6, 0.1), [wood, wood, wood, wood, face, wood]);
  frame.position.y = 3.05;
  frame.castShadow = true;
  board.add(frame);
  scene.add(board);
  const setBoard = (top) => { drawBoard(boardCanvas.getContext('2d'), top || []); boardTex.needsUpdate = true; };
  setBoard([]);
  for (const c of THINGS.slice(-6, -1)) colliders.push({ x: c.x, z: c.z, r: c.r }); // hoop posts and the board's post: people walk round them

  // ---------- felt confetti ----------
  const N = 140;
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
  bits.count = 0;
  bits.frustumCulled = false;
  scene.add(bits);
  const motes = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  let confT = 99;
  function confetti(x, y, z) {
    confT = 0;
    bits.count = N;
    motes.forEach((m, i) => {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3.5;
      m.p.set(x, y, z);
      m.v.set(Math.cos(a) * s, 4 + Math.random() * 5, Math.sin(a) * s);
      m.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      bits.setColorAt(i, col.set(PATCHES[i % PATCHES.length]));
    });
    bits.instanceColor.needsUpdate = true;
  }

  // ---------- what this page believes ----------
  const sim = { x: BALL.drop[0], z: BALL.drop[1], vx: 0, vz: 0 }; // the ball as it will be, a step ahead
  const off = { x: 0, z: 0 }; // what's left to ease away after a correction
  let held = false, popT = 1, dropT = 1, squash = 0, squashT = 1;
  let kickN = 0, pending = null, lastSent = -1e9, wantSend = false, rtt = 140;
  let pingN = 0, pingT = 0, pings = 0, nextPing = 1500; // a small ping now and then keeps the round trip known
  const person = (id) => (id === net.id ? you : others.get(id));

  function bump(k) {
    if (k > 0.8) { squash = Math.min(0.22, k * 0.03); squashT = 0; }
  }
  function sendKick(now) {
    lastSent = now;
    wantSend = false;
    pending = { n: ++kickN, t: now };
    net.send({ t: 'ball', a: 'kick', n: kickN, x: r2(sim.x), z: r2(sim.z), vx: r2(sim.vx), vz: r2(sim.vz) });
  }
  function correct(s, snap = false, lead = Math.min(0.5, rtt / 1000 + 0.025)) {
    // The server takes your bump as you saw it, half a round trip later, and its news takes another half
    // to come back: so this page runs a whole round trip ahead of what it hears, always the same amount,
    // and corrections stay tiny.
    if (Math.hypot(s.vx, s.vz) > 0) rollBall(s, lead);
    if (snap || Math.hypot(sim.x - s.x, sim.z - s.z) > 3.5) off.x = off.z = 0;
    else { off.x += sim.x - s.x; off.z += sim.z - s.z; }
    Object.assign(sim, { x: s.x, z: s.z, vx: s.vx, vz: s.vz });
  }

  const api = {
    onMessage(m) {
      if (m.t !== 'ball') return;
      const now = performance.now();
      const s = { x: +m.x || 0, z: +m.z || 0, vx: +m.vx || 0, vz: +m.vz || 0 };
      if (m.a === 's') {
        if (m.top) setBoard(m.top);
        if (m.held !== undefined) { held = m.held; if (held) popT = 1; correct(s, true); return; }
        if (held) return;
        if (pending) {
          if (m.by === net.id && m.n === pending.n) {
            // the answer to my bump: it's the ball as I bumped it, exactly this long ago
            const ago = now - pending.t;
            rtt += (ago - rtt) * 0.3;
            pending = null;
            return correct(s, false, Math.min(0.6, ago / 1000));
          }
          if (now - pending.t < 800) return; // older than my bump: the server hadn't heard yet
          pending = null;
        }
        correct(s);
      } else if (m.a === 'goal') {
        held = true;
        pending = null;
        sim.vx = sim.vz = 0;
        popT = 0;
        setBoard(m.top);
        const side = m.side > 0 ? 1 : -1;
        hoops[side].wiggle = 1;
        confetti(0, 1.4, side * BALL.goalZ);
        const who = person(m.id);
        if (who) bubbles.say(who, `${m.id === net.id ? 'You score' : `${m.name} scores`}!`, { cls: 'cheer', ms: 3200 });
        else bubbles.say({ x: 0, y: 3.2, z: side * BALL.goalZ }, 'Goal!', { cls: 'cheer', ms: 2400 });
      } else if (m.a === 'pong') {
        if (m.n === pingN) rtt = pings++ ? rtt + (now - pingT - rtt) * 0.4 : now - pingT;
      } else if (m.a === 'drop') {
        held = false;
        pending = null;
        correct(s, true);
        dropT = 0;
      }
    },

    update(dt) {
      const now = performance.now();
      if (now > nextPing && Math.abs(you.root.position.x) < 30 && Math.abs(you.root.position.z) < 30) {
        nextPing = now + (pings < 4 ? 3000 : 12000);
        pingT = now;
        net.send({ t: 'ball', a: 'ping', n: ++pingN });
      }
      if (!held) {
        // you, a step ahead of the server: a bump is felt now and told to the server
        const k = pushBall(sim, you.root.position.x, you.root.position.z, you.vel.x, you.vel.z);
        if (k > 0) {
          bump(k);
          if (k > 0.05 || now - lastSent > 250) wantSend = true;
        }
        if (wantSend && now - lastSent > KICK_EVERY) sendKick(now);
        // everyone else, as this page draws them (the server's word follows soon and wins)
        for (const a of others.values()) bump(pushBall(sim, a.root.position.x, a.root.position.z, a.vel.x, a.vel.z));
        const r = rollBall(sim, dt);
        if (r.hit > 1.2) bump(r.hit);
      }
      const ease = Math.exp(-dt * 7);
      off.x *= ease;
      off.z *= ease;

      // where it's drawn: dropping in from the sky after a goal, popping away into the hoop
      dropT = Math.min(1, dropT + dt / 0.9);
      popT = Math.min(1, popT + dt / 0.35);
      let y = R;
      if (dropT < 1) {
        const f = dropT;
        y = R + (f < 0.55 ? 6 * (1 - (f / 0.55) ** 2) : Math.abs(Math.sin(((f - 0.55) / 0.45) * Math.PI)) * 0.9 * (1 - f));
        if (f >= 0.55 && f - dt / 0.9 < 0.55) { squash = 0.25; squashT = 0; }
      }
      const shown = held ? Math.max(0.001, 1 - popT) : 1;
      holder.position.set(sim.x + off.x, y * shown + (1 - shown) * 0.8, sim.z + off.z);
      // roll: turn about the axis across the way it's going
      const v = Math.hypot(sim.vx, sim.vz);
      if (v > 0.01 && !held) {
        q.setFromAxisAngle(new THREE.Vector3(sim.vz / v, 0, -sim.vx / v), (v * dt) / R);
        ball.quaternion.premultiply(q);
      }
      // squash on a hit, wobbling back
      squashT += dt;
      const sq = squash * Math.cos(squashT * 22) * Math.exp(-squashT * 6);
      holder.scale.set(shown * (1 + sq * 0.6), shown * (1 - sq), shown * (1 + sq * 0.6));

      // hoops wiggle after a goal
      for (const side of [-1, 1]) {
        const h = hoops[side];
        if (h.wiggle <= 0) continue;
        h.wiggle = Math.max(0, h.wiggle - dt * 0.9);
        const w = h.wiggle * h.wiggle;
        h.g.scale.set(1 + Math.sin(h.wiggle * 30) * 0.08 * w, 1 + Math.sin(h.wiggle * 30 + 1) * 0.1 * w, 1);
        h.pom.position.y = BALL.goalHalf + 0.49 + Math.abs(Math.sin(h.wiggle * 14)) * 0.6 * w;
      }

      // confetti falls and flutters
      if (bits.count) {
        confT += dt;
        motes.forEach((m, i) => {
          m.v.y -= 9 * dt;
          m.v.multiplyScalar(Math.exp(-dt * 1.6));
          if (m.v.y < -1.6) m.v.y = -1.6 + Math.sin(confT * 6 + i) * 0.3; // felt floats down
          m.p.addScaledVector(m.v, dt);
          if (m.p.y < 0.05) { m.p.y = 0.05; m.v.set(0, 0, 0); }
          else { m.r.x += m.w.x * dt; m.r.y += m.w.y * dt; m.r.z += m.w.z * dt; }
          const s = confT > 2.4 ? Math.max(0.001, 1 - (confT - 2.4) / 0.6) : 1;
          bits.setMatrixAt(i, m4.compose(m.p, q.setFromEuler(m.r), one.set(s, s, s)));
        });
        bits.instanceMatrix.needsUpdate = true;
        if (confT > 3) bits.count = 0;
      }
    },

    get sim() { return sim; },
    get rtt() { return rtt; },
    get shown() { return holder.position; },
  };
  if (import.meta.env.DEV) window.__ball = api;
  return api;
}
