// Land you can see: where you may build, where you can grow, and which plots are free.
//   in build mode  a stitched felt border around your land (gold) and the shared edges (teal),
//                  "shared with …" chips, and the next tier as a dashed, hatched strip with a
//                  felt price tag you tap to buy
//   always         every plot's tiers staked out with rope and a price sign; tiers someone opened
//                  are felt lawn (they unroll when bought, and the stakes hop); free plots fly a
//                  flag with "Free plot: walk in to claim it"; a newcomer gets one gentle hint
// The rules stay in rules.js and on the server; this only draws them.
import * as THREE from 'three';
import { BLOCK, BUILD, MOVE } from '../config.js';
import { CELL, HALF, SPACES, center, plots, tiers } from '../world/layout.js';
import { zoneAt, canBuildAt, footprint } from './rules.js';
import { PIECES } from './catalog.js';
import { mat, sign } from '../world/props.js';
import { craft } from '../world/craft.js';
import { wallet } from '../wallet.js';

const CSS = `
#ld{position:fixed;inset:0;pointer-events:none;z-index:4;font:15px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;color:#243b37}
.at-fortune #ld{display:none}
#ld [hidden]{display:none!important}
#ld button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ld-at{position:absolute;left:0;top:0;will-change:transform}
/* a felt price tag on a string */
.ld-tag{pointer-events:auto;position:relative;border:0;padding:9px 14px 9px 26px;border-radius:7px 14px 14px 7px;background:#f2c45a;color:#3b2a08;
  box-shadow:0 3px 0 #c9962e,0 6px 14px #0004;transform:translate(-50%,-100%) rotate(-4deg);transform-origin:12px 50%;white-space:nowrap;text-align:left;
  background-image:radial-gradient(#fff3 1px,transparent 1.4px),radial-gradient(#0000000d 1px,transparent 1.4px);background-size:5px 5px,7px 7px;background-position:0 0,2px 3px}
.ld-tag::before{content:"";position:absolute;inset:4px;border:1.5px dashed #fff9;border-radius:5px 11px 11px 5px;pointer-events:none}
.ld-tag::after{content:"";position:absolute;left:9px;top:50%;width:9px;height:9px;margin-top:-4.5px;border-radius:50%;background:#7a5a1e;box-shadow:inset 0 1px 2px #0006}
.ld-tag b{display:block;font-size:15px;font-weight:800;letter-spacing:.01em}
.ld-tag small{display:block;font-size:12px;font-weight:650;opacity:.85}
.ld-tag.short{background-color:#f6e6c4;box-shadow:0 3px 0 #cdb58a,0 6px 14px #0003}
.ld-tag:active{transform:translate(-50%,-100%) rotate(-4deg) scale(.95)}
.ld-tag.wiggle{animation:ldwig .7s}
@keyframes ldwig{0%,100%{rotate:0deg}20%{rotate:8deg}45%{rotate:-6deg}70%{rotate:3deg}}
.ld-string{position:absolute;left:-1px;top:0;width:2px;background:#7a5a1e99;transform-origin:top}
.ld-pop{pointer-events:auto;position:absolute;width:min(270px,calc(100vw - 32px));background:#fffef9f7;border-radius:14px;padding:12px 14px;box-shadow:0 8px 28px #0004;font-size:14px;transform:translate(-50%,8px)}
.ld-pop b{display:block;font-size:15px;margin-bottom:3px}
.ld-pop p{margin:0 0 9px;color:#4a564f}
.ld-pop button{background:#245e50;color:#fff;border:0;border-radius:16px;padding:7px 16px;font-weight:650}
.ld-chip{background:#e3f3ee;border:1.5px dashed #5fa897;border-radius:12px;padding:4px 10px;font-size:12.5px;font-weight:700;color:#1f5a4d;white-space:nowrap;transform:translate(-50%,-50%);box-shadow:0 2px 8px #0002}
.ld-chip small{display:block;font-weight:600;font-size:11px;opacity:.75}
.ld-free{background:#fffef9eb;border-radius:12px;padding:5px 11px 6px;font-size:13px;font-weight:750;white-space:nowrap;transform:translate(-50%,-100%);box-shadow:0 2px 10px #0003;text-align:center;border:2px solid #e0a43c}
.ld-free small{display:block;font-size:11.5px;font-weight:600;color:#6b5320}
.ld-free.nudge{animation:ldnudge 1s ease-in-out 3}
@keyframes ldnudge{50%{scale:1.15}}
.ld-hint{pointer-events:auto;position:absolute;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 58px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;
  background:#fffef9f5;border-radius:18px;padding:9px 10px 9px 12px;box-shadow:0 6px 22px #0003;max-width:calc(100vw - 24px);animation:ldin .5s cubic-bezier(.3,1.4,.5,1)}
@media (max-width:640px){.ld-hint{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 100px)}}
.ld-hint .arrow{flex:0 0 auto;width:34px;height:34px;border-radius:50%;background:#e0a43c;display:grid;place-items:center;color:#2b1d05;font-weight:900;font-size:18px}
.ld-hint .arrow i{display:block;font-style:normal;transition:transform .2s}
.ld-hint span{font-size:14px;font-weight:600;flex:1 1 150px;min-width:0}
@media (max-width:640px){.ld-hint{flex-wrap:wrap;width:calc(100vw - 24px);row-gap:8px}.ld-hint .go{flex:1 0 100%;order:3;padding:9px}.ld-hint .x{order:2}}
.ld-hint span small{display:block;font-weight:500;color:#59645d;font-size:12.5px}
.ld-hint .go{background:#245e50;color:#fff;border:0;border-radius:14px;padding:7px 12px;font-weight:700;font-size:13px;white-space:nowrap}
.ld-hint .x{background:none;border:0;color:#59645d;font-size:18px;padding:2px 4px}
@keyframes ldin{from{opacity:0;translate:0 16px}}
`;

const GOLD = new THREE.Color('#f0c35a'), TEAL = new THREE.Color('#73c2ae'), THREAD = new THREE.Color('#fff7e2'), DASH = new THREE.Color('#f2a93a');

/** Lets someone else choose the newcomer's hint: `pick(freeFlags)` → { flag, title, small } or null (src/invite.js points it at the plot beside your friend's). */
export const landHint = { pick: null };

export function createLand({ scene, camera, renderer, world, you, pid: getPid, buy }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = 'ld';
  document.body.append(el);
  const root = new THREE.Group();
  root.name = 'land';
  scene.add(root);
  const W = () => renderer.domElement.clientWidth, H = () => renderer.domElement.clientHeight;
  const tmp = new THREE.Vector3();
  /** Screen position of a world point, or null if behind the camera. */
  function screen(x, y, z) {
    tmp.set(x, y, z).project(camera);
    if (tmp.z > 1) return null;
    return [((tmp.x + 1) / 2) * W(), ((1 - tmp.y) / 2) * H()];
  }
  const PLOTS = plots();
  const plotOf = (id) => SPACES.find((s) => s.id === id);

  // ---------- stakes and rope around every tier (one draw for all stakes, one for all ropes) ----------
  const stakes = []; // { plot, n, x, z, line }
  const ropes = []; // { plot, n, x, z, len, along }
  for (const p of PLOTS) for (const t of tiers(p)) {
    const o = t.outer;
    const lines = [[[p.gx * (CELL / 2), p.gz * o], [p.gx * o, p.gz * o]], [[p.gx * o, p.gz * (CELL / 2)], [p.gx * o, p.gz * o]]];
    for (const [[x0, z0], [x1, z1]] of lines) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 4));
      for (let i = 0; i <= n; i++) stakes.push({ plot: p.id, n: t.n, x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, k: i / n });
      ropes.push({ plot: p.id, n: t.n, x: (x0 + x1) / 2, z: (z0 + z1) / 2, sx: Math.abs(x1 - x0) || 0.04, sz: Math.abs(z1 - z0) || 0.04 });
    }
  }
  const stakeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 6), mat.woodDark, stakes.length);
  const ropeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat.rope, ropes.length);
  stakeMesh.castShadow = ropeMesh.castShadow = true;
  stakeMesh.receiveShadow = ropeMesh.receiveShadow = true;
  root.add(stakeMesh, ropeMesh);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const hops = new Map(); // 'plot:n' → seconds since the hop began
  function placeStakes() {
    stakes.forEach((s, i) => {
      const age = hops.get(`${s.plot}:${s.n}`);
      let y = 0.35, sy = 1;
      if (age !== undefined) {
        const a = age - s.k * 0.35; // a wave along the rope
        if (a > 0 && a < 0.5) { const u = a / 0.5; y += Math.sin(u * Math.PI) * 0.7; sy = 1 + Math.sin(u * Math.PI * 2) * 0.25; }
      }
      m4.compose(v3.set(s.x, y * sy, s.z), q0, s3.set(1, sy, 1));
      stakeMesh.setMatrixAt(i, m4);
    });
    ropes.forEach((r, i) => {
      const age = hops.get(`${r.plot}:${r.n}`);
      const y = 0.62 + (age !== undefined && age < 0.85 ? Math.sin(Math.min(1, age / 0.85) * Math.PI) * 0.45 : 0);
      m4.compose(v3.set(r.x, y, r.z), q0, s3.set(r.sx, 0.04, r.sz));
      ropeMesh.setMatrixAt(i, m4);
    });
    stakeMesh.instanceMatrix.needsUpdate = ropeMesh.instanceMatrix.needsUpdate = true;
  }
  placeStakes();

  // price signs; a tier someone opened loses its sign
  const signs = new Map(); // 'plot:n' → { g, gone }
  for (const p of PLOTS) for (const t of tiers(p)) {
    const g = sign(root, p.gx * (CELL / 2 + 3 + t.n * 1.5), p.gz * t.outer, 0, `Tier ${t.n}`, `${t.price} coins`, { bg: '#fff6e6' });
    signs.set(`${p.id}:${t.n}`, { g, gone: 0 });
  }

  // ---------- opened tiers are felt lawn, and unroll when bought ----------
  const lawns = new Map(); // 'plot:n' → { g, parts, rolls, k, w, inner }
  const unitRoll = new THREE.CylinderGeometry(1, 1, 1, 20, 1);
  function flatRect(x0, z0, x1, z1, px, pz, y) {
    const g = new THREE.BufferGeometry();
    const xs = [x0, x1, x1, x0], zs = [z0, z0, z1, z1];
    const pos = [], uv = [], tile = mat.grass.userData.tile || 7.8;
    for (let i = 0; i < 4; i++) { pos.push(xs[i] - px, y, zs[i] - pz); uv.push(xs[i] / tile, -zs[i] / tile); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    // wind upward whichever way the signs flip the rectangle
    const up = (x1 - x0) * (z1 - z0) > 0;
    g.setIndex(up ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    return g;
  }
  function makeLawn(p, t) {
    const sx = p.gx, sz = p.gz, a = CELL / 2, i = t.inner, o = t.outer, y = 0.026;
    const g = new THREE.Group();
    const mk = (geo, px, pz) => { const m = new THREE.Mesh(geo, mat.grass); m.position.set(px, 0, pz); m.receiveShadow = true; g.add(m); return m; };
    const parts = {
      x: mk(flatRect(sx * i, sz * a, sx * o, sz * i, sx * i, 0, y), sx * i, 0), // the strip beside the plot's outer x side
      z: mk(flatRect(sx * a, sz * i, sx * i, sz * o, 0, sz * i, y), 0, sz * i),
      c: mk(flatRect(sx * i, sz * i, sx * o, sz * o, sx * i, sz * i, y), sx * i, sz * i), // the corner
    };
    const rolls = [0, 1].map(() => { const r = new THREE.Mesh(unitRoll, mat.grass); r.castShadow = true; r.visible = false; g.add(r); return r; });
    root.add(g);
    return { g, parts, rolls, k: 1, w: o - i, inner: i, p };
  }
  function setLawn(L, k) {
    L.k = k;
    const { x, z, c } = L.parts;
    const e = Math.max(k, 0.0001);
    x.scale.set(e, 1, 1); z.scale.set(1, 1, e); c.scale.set(e, 1, e);
    const sx = L.p.gx, sz = L.p.gz, a = CELL / 2, d = L.inner + L.w * k;
    const r = 0.08 + 0.55 * Math.sqrt(1 - k), on = k < 1;
    const [rx, rz] = L.rolls;
    rx.visible = rz.visible = on;
    if (!on) return;
    // along the x strip's leading edge (a line of constant x), and the z strip's (constant z)
    // the roll lies along each strip's leading edge and turns as it goes
    const spin = k * 14;
    rx.position.set(sx * d, r, (sz * (a + d)) / 2);
    rx.scale.set(r, d - a, r);
    rx.rotation.set(Math.PI / 2, spin * sx, 0, 'XYZ');
    rz.position.set((sx * (a + d)) / 2, r, sz * d);
    rz.scale.set(r, d - a, r);
    rz.rotation.set(0, spin * sz, Math.PI / 2, 'ZYX');
  }
  const unrolls = []; // { L, t, plot, n }

  // ---------- free plots fly a flag ----------
  const flags = new Map(); // plot id → { g, cloth, ring, k }
  const pennant = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(1.5, -0.45); s.lineTo(0, -0.9); s.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 2 });
  })();
  const clothMat = craft('felt', '#e8a83a');
  for (const p of PLOTS) {
    const [cx, cz] = center(p);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 8), mat.woodDark);
    pole.position.y = 2.3;
    pole.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), craft('felt', '#fff2cf'));
    knob.position.y = 4.65;
    const cloth = new THREE.Group();
    cloth.position.y = 4.45;
    const c = new THREE.Mesh(pennant, clothMat);
    c.castShadow = true;
    cloth.add(c);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 48), new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: 0.5, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.075;
    g.add(pole, knob, cloth, ring);
    g.visible = false;
    root.add(g);
    const label = document.createElement('div');
    label.className = 'ld-at ld-free';
    label.hidden = true;
    el.append(label);
    flags.set(p.id, { g, cloth, ring, k: 0, label, p });
  }

  // ---------- build mode: the stitched border, shared chips, the next tier for sale ----------
  const buildRoot = new THREE.Group();
  buildRoot.visible = false;
  root.add(buildRoot);
  const fades = []; // [material, full opacity]
  let fadeK = 0, active = false;
  const ribbonMat = craft('felt', '#ffffff', { vertexColors: true });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const stitchMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const hatchMat = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#ffd27a';
    g.lineWidth = 12;
    for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.55 });
  })();
  fades.push([glowMat, 1], [stitchMat, 1], [hatchMat, 0.55]);
  let borderParts = [];
  const chips = []; // { el, x, z }
  let tagInfo = null; // { plot, n, price, inner, outer, gx, gz }
  const tagWrap = document.createElement('div');
  tagWrap.className = 'ld-at';
  tagWrap.hidden = true;
  const string = document.createElement('div');
  string.className = 'ld-string';
  const tag = document.createElement('button');
  tag.className = 'ld-tag';
  tagWrap.append(tag);
  el.append(tagWrap);
  const pop = document.createElement('div');
  pop.className = 'ld-at ld-pop';
  pop.hidden = true;
  el.append(pop);
  tag.addEventListener('pointerdown', (e) => e.stopPropagation());
  pop.addEventListener('pointerdown', (e) => e.stopPropagation());
  tag.onclick = () => {
    if (!tagInfo) return;
    const need = tagInfo.price - wallet.balance();
    if (need > 0) return showShort(tagInfo, need);
    pop.hidden = true;
    buy(tagInfo.plot, tagInfo.n);
  };
  function showShort(t, need) {
    pop.innerHTML = `<b>${need} more coin${need === 1 ? '' : 's'} for tier ${t.n}</b><p>Tier ${t.n} costs ${t.price}; you have ${wallet.balance()}. Coins come from spending time near other people and from having visitors on your land.</p><button>Got it</button>`;
    pop.querySelector('button').onclick = () => (pop.hidden = true);
    pop.hidden = false;
    popT = 0;
  }
  let popT = 0;

  /** Who may build on a 1 m cell: 0 nobody, 1 you (plot, open tiers), 2 you and a neighbor (edge), 3 your next tier. */
  function classAt(pid, x, z, next) {
    const zn = zoneAt(x, z);
    if (!zn) return 0;
    if (zn.kind === 'tier' && next && zn.plot === next.plot && zn.n === next.n) return 3;
    if (!canBuildAt(world, pid, x, z)) return 0;
    return zn.kind === 'edge' ? 2 : 1;
  }
  function clearBorder() {
    for (const m of borderParts) { buildRoot.remove(m); m.geometry.dispose(); m.dispose?.(); }
    borderParts = [];
    for (const c of chips) c.el.remove();
    chips.length = 0;
  }
  function paintBorder() {
    clearBorder();
    const pid = getPid();
    const mine = myPlotId();
    if (!pid || !mine) return;
    const next = nextTier();
    const R = Math.ceil(HALF + BLOCK.tiers.reduce((a, b) => a + b, 0)) + 2, N = R * 2;
    const cls = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cls[j * N + i] = classAt(pid, i - R + 0.5, j - R + 0.5, next);
    const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : cls[j * N + i]);
    // edges between cells, merged into runs: { kind, c, x0, z0, x1, z1, nx, nz }
    const runs = [];
    const kindOf = (a, b) => {
      // a is on the side the normal points to
      const ba = a === 1 || a === 2, bb = b === 1 || b === 2;
      const out = [];
      if (ba && !bb) out.push(['edge', a]);
      if (a === 3 && b !== 3) out.push(['dash', 3]);
      if (a === 1 && b === 2) out.push(['seam', 0]);
      return out;
    };
    for (const dir of ['x', 'z']) {
      for (let line = 0; line <= N; line++) {
        let open = {};
        for (let s = 0; s <= N; s++) {
          const kinds = [];
          if (s < N) {
            const lo = dir === 'x' ? at(line - 1, s) : at(s, line - 1), hi = dir === 'x' ? at(line, s) : at(s, line);
            for (const [k, c] of kindOf(hi, lo)) kinds.push(`${k}|${c}|1`);
            for (const [k, c] of kindOf(lo, hi)) kinds.push(`${k}|${c}|-1`);
          }
          for (const key of Object.keys(open)) if (!kinds.includes(key)) {
            const [k, c, sg] = key.split('|');
            const a = open[key] - R, b = s - R, L = line - R, n = +sg;
            runs.push(dir === 'x' ? { kind: k, c: +c, x0: L, z0: a, x1: L, z1: b, nx: n, nz: 0 } : { kind: k, c: +c, x0: a, z0: L, x1: b, z1: L, nx: 0, nz: n });
            delete open[key];
          }
          for (const key of kinds) if (!(key in open)) open[key] = s;
        }
      }
    }
    // the felt ribbon, the glow inside it, and stitches
    const rib = { pos: [], col: [], uv: [], idx: [] }, glow = { pos: [], col: [], idx: [] };
    const st = []; // [x, z, angle, len, width, color]
    const band = (o, x0, z0, x1, z1, nx, nz, w, y, ca, cb) => {
      const b = o.pos.length / 3;
      o.pos.push(x0, y, z0, x1, y, z1, x1 + nx * w, y, z1 + nz * w, x0 + nx * w, y, z0 + nz * w);
      for (const c of [ca, ca, cb, cb]) o.col.push(...c);
      if (o.uv) o.uv.push(x0 / 0.9, z0 / 0.9, x1 / 0.9, z1 / 0.9, (x1 + nx * w) / 0.9, (z1 + nz * w) / 0.9, (x0 + nx * w) / 0.9, (z0 + nz * w) / 0.9);
      // keep the face up whichever way it runs
      const ux = x1 - x0, uz = z1 - z0, up = ux * nz - uz * nx < 0;
      o.idx.push(...(up ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2]));
    };
    for (const r of runs) {
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), ux = (r.x1 - r.x0) / len, uz = (r.z1 - r.z0) / len;
      const ang = Math.atan2(-uz, ux);
      if (r.kind === 'edge') {
        const col = r.c === 2 ? TEAL : GOLD;
        band(rib, r.x0, r.z0, r.x1, r.z1, r.nx, r.nz, 0.6, 0.1, [col.r, col.g, col.b], [col.r, col.g, col.b]);
        band(glow, r.x0, r.z0, r.x1, r.z1, r.nx, r.nz, 2.6, 0.085, [col.r, col.g, col.b, 0.55], [col.r, col.g, col.b, 0]);
        for (let d = 0.35; d < len - 0.2; d += 0.62) st.push([r.x0 + ux * d + r.nx * 0.3, r.z0 + uz * d + r.nz * 0.3, ang, 0.34, 0.07, THREAD, 0.13]);
      } else if (r.kind === 'seam') {
        for (let d = 0.4; d < len - 0.2; d += 0.9) st.push([r.x0 + ux * d, r.z0 + uz * d, ang, 0.4, 0.06, THREAD, 0.1]);
      } else if (r.kind === 'dash') {
        for (let d = 0.5; d < len - 0.5; d += 1.7) st.push([r.x0 + ux * d + r.nx * 0.35, r.z0 + uz * d + r.nz * 0.35, ang, 0.95, 0.16, DASH, 0.1]);
      }
    }
    const mesh = (o, m, attrs) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, attrs));
      if (o.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
      g.setIndex(o.idx);
      g.computeVertexNormals();
      const ms = new THREE.Mesh(g, m);
      ms.renderOrder = 3;
      buildRoot.add(ms);
      borderParts.push(ms);
      return ms;
    };
    if (glow.pos.length) mesh(glow, glowMat, 4).renderOrder = 2;
    if (rib.pos.length) mesh(rib, ribbonMat, 3).receiveShadow = true;
    if (st.length) {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stitchMat, st.length);
      const e = new THREE.Euler(), q = new THREE.Quaternion();
      st.forEach(([x, z, a, l, w, c, y], i) => {
        m4.compose(v3.set(x, y, z), q.setFromEuler(e.set(0, a, 0)), s3.set(l, 0.03, w));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, c);
      });
      im.renderOrder = 4;
      buildRoot.add(im);
      borderParts.push(im);
    }
    // the next tier: hatched "for sale"
    if (next) {
      const p = plotOf(next.plot), t = tiers(p)[next.n - 1], a = CELL / 2, sx = p.gx, sz = p.gz;
      for (const [x0, z0, x1, z1] of [[t.inner, a, t.outer, t.outer], [a, t.inner, t.inner, t.outer]]) {
        const g = flatRect(sx * x0, sz * z0, sx * x1, sz * z1, 0, 0, 0.08);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getX(i) / 3, g.attributes.position.getZ(i) / 3);
        const ms = new THREE.Mesh(g, hatchMat);
        ms.renderOrder = 2;
        buildRoot.add(ms);
        borderParts.push(ms);
      }
    }
    // shared edges say who you share them with
    const me = plotOf(mine);
    for (const s of SPACES.filter((s) => s.kind === 'edge' && s.plots.includes(me.n))) {
      const other = `p${s.plots.find((n) => n !== me.n)}`;
      const o = world.plots[other];
      const chip = document.createElement('div');
      chip.className = 'ld-at ld-chip';
      chip.innerHTML = o?.owner ? `Shared with ${esc(o.name || 'a neighbor')}<small>you can both build here</small>` : `Shared edge<small>yours to build on, next to a free plot</small>`;
      el.append(chip);
      const [cx, cz] = center(s);
      chips.push({ el: chip, x: cx, z: cz });
    }
    tagInfo = next ? { ...next, p: plotOf(next.plot) } : null;
    renderTag();
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let tagKey = '';
  function renderTag() {
    if (!tagInfo) { tagKey = ''; return; }
    const need = Math.max(0, tagInfo.price - wallet.balance());
    const key = `${tagInfo.plot}:${tagInfo.n}:${need}`;
    if (key === tagKey) return;
    tagKey = key;
    tag.classList.toggle('short', need > 0);
    tag.innerHTML = `<b>Tier ${tagInfo.n} · ${tagInfo.price} coins</b><small>${need > 0 ? `${need} more coin${need === 1 ? '' : 's'} to go` : 'Tap to buy this land'}</small>`;
  }
  wallet.onChange(renderTag);

  // ---------- state ----------
  const seen = {}; // plot id → 'owner|t1t2t3' as last drawn
  function myPlotId() { const pid = getPid(); return pid && Object.keys(world.plots).find((k) => world.plots[k].owner === pid); }
  function nextTier() {
    const mine = myPlotId();
    if (!mine) return null;
    const n = world.plots[mine].tiers.findIndex((t) => !t) + 1;
    return n > 0 ? { plot: mine, n, price: BLOCK.tierPrices[n - 1] } : null;
  }
  /** After the world or a plot changed. `animate`: tiers that just opened unroll. */
  function sync(animate) {
    for (const p of PLOTS) {
      const pl = world.plots[p.id] || {};
      const ts = tiers(p);
      for (const t of ts) {
        const key = `${p.id}:${t.n}`, open = !!pl.tiers?.[t.n - 1];
        let L = lawns.get(key);
        if (open && !L) {
          L = makeLawn(p, t);
          lawns.set(key, L);
          if (animate) { setLawn(L, 0); unrolls.push({ L, t: 0, key }); signs.get(key).gone = 0.0001; }
          else { setLawn(L, 1); signs.get(key).g.visible = false; signs.get(key).gone = 1; }
        } else if (!open && L) {
          root.remove(L.g);
          lawns.delete(key);
          const s = signs.get(key);
          s.g.visible = true; s.gone = 0; s.g.scale.setScalar(1); s.g.position.y = 0;
        }
      }
      const f = flags.get(p.id);
      const free = !pl.owner;
      if (free && !f.g.visible) { f.g.visible = true; f.k = animate ? 0 : 1; }
      if (!free) f.want = 0; else f.want = 1;
      seen[p.id] = `${pl.owner || ''}|${(pl.tiers || []).join('')}`;
    }
    if (active) paintBorder();
  }

  // ---------- the newcomer's hint ----------
  let hintEl = null, hintDone = false, readyAt = 0;
  function showHint(target, say) {
    hintEl = document.createElement('div');
    hintEl.className = 'ld-hint';
    hintEl.innerHTML = `<div class="arrow"><i>➜</i></div><span>${say?.title || `Plot ${target.p.n} is free`}<small>${say?.small || 'Walk in to claim it, it’s yours to build on'}</small></span><button class="go">Take me there</button><button class="x" aria-label="Close">×</button>`;
    hintEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    hintEl.querySelector('.x').onclick = () => hideHint();
    hintEl.querySelector('.go').onclick = () => {
      const [cx, cz] = center(target.p);
      you.target = new THREE.Vector3(cx * 0.8, 0, cz * 0.8);
      you.maxSpeed = MOVE.jog;
      hideHint();
    };
    el.append(hintEl);
    hintEl.target = target;
    target.label.classList.add('nudge');
  }
  function hideHint() {
    hintDone = true;
    if (hintEl) { hintEl.target.label.classList.remove('nudge'); hintEl.remove(); hintEl = null; }
  }

  // ---------- every frame ----------
  let hopsLive = false;
  function update(dt, t, building) {
    if (building !== active) {
      active = building;
      if (active) paintBorder(); else { clearBorder(); tagWrap.hidden = true; pop.hidden = true; }
    }
    // unrolling lawns; when the felt reaches the rope, the stakes hop
    for (let i = unrolls.length - 1; i >= 0; i--) {
      const u = unrolls[i];
      u.t += dt;
      const k = Math.min(1, u.t / 1.25);
      setLawn(u.L, 1 - (1 - k) ** 3);
      if (k >= 1) { unrolls.splice(i, 1); hops.set(u.key, 0); }
    }
    if (hops.size || hopsLive) {
      for (const [k, a] of hops) { if (a > 1.2) hops.delete(k); else hops.set(k, a + dt); }
      placeStakes();
      hopsLive = hops.size > 0;
    }
    for (const s of signs.values()) {
      if (!(s.gone > 0 && s.gone < 1)) continue;
      s.gone = Math.min(1, s.gone + dt / 0.6);
      const u = s.gone;
      s.g.position.y = Math.sin(u * Math.PI) * 1.2;
      s.g.rotation.y = u * 5;
      s.g.scale.setScalar(Math.max(0.001, 1 - u * u));
      if (u >= 1) s.g.visible = false;
    }
    // flags wave; a claimed plot's flag shrinks away
    const mine = myPlotId();
    for (const f of flags.values()) {
      if (!f.g.visible) { f.label.hidden = true; continue; }
      f.k += ((f.want ?? 1) - f.k) * (1 - Math.exp(-dt * 5));
      if (f.want === 0 && f.k < 0.02) { f.g.visible = false; f.label.hidden = true; continue; }
      const k = f.k;
      f.g.scale.set(k, k, k);
      f.cloth.rotation.y = Math.sin(t * 1.7 + f.p.n) * 0.35;
      f.cloth.children[0].rotation.y = Math.sin(t * 3.1 + f.p.n * 2) * 0.12;
      const ph = (t * 0.5 + f.p.n * 0.25) % 1;
      f.ring.scale.setScalar(0.7 + ph * 0.8);
      f.ring.material.opacity = 0.55 * (1 - ph) * k;
      // its words, from the plaza
      const sp = !building && f.want !== 0 && screen(f.g.position.x, 5.3, f.g.position.z);
      const far = camera.position.distanceTo(f.g.position) > 230;
      f.label.hidden = !sp || far;
      if (sp && !far) {
        const want = mine ? 'Free plot' : `Free plot<small>walk in to claim it</small>`;
        if (f.label.dataset.t !== want) { f.label.innerHTML = want; f.label.dataset.t = want; }
        f.label.style.transform = `translate(${sp[0]}px,${sp[1]}px) translate(-50%,-100%)`;
      }
    }
    // one gentle hint for someone who hasn't claimed a plot yet
    const now = performance.now() / 1000; // real seconds, whatever the frame rate
    if (getPid() && !readyAt) readyAt = now;
    if (!hintDone && readyAt && now - readyAt > 3 && !building) {
      const free = [...flags.values()].filter((f) => f.want !== 0);
      const inFree = free.some((f) => Math.abs(you.root.position.x - f.g.position.x) < CELL / 2 && Math.abs(you.root.position.z - f.g.position.z) < CELL / 2);
      if (mine || !free.length) hideHint();
      else if (!hintEl && !inFree) {
        const say = landHint.pick?.(free);
        const near = say?.flag || free.sort((a, b) => a.g.position.distanceTo(you.root.position) - b.g.position.distanceTo(you.root.position))[0];
        showHint(near, say);
      }
      if (hintEl && (inFree || now - readyAt > 45)) hideHint();
    }
    if (hintEl) {
      // the arrow points at the plot on screen
      const f = hintEl.target, sp = screen(f.g.position.x, 2, f.g.position.z), r = hintEl.querySelector('.arrow').getBoundingClientRect();
      if (sp) hintEl.querySelector('.arrow i').style.transform = `rotate(${Math.atan2(sp[1] - (r.top + r.height / 2), sp[0] - (r.left + r.width / 2))}rad)`;
    }

    // build mode fades in
    fadeK += ((active ? 1 : 0) - fadeK) * (1 - Math.exp(-dt * 6));
    buildRoot.visible = fadeK > 0.01;
    const pulse = 0.88 + Math.sin(t * 2.2) * 0.12;
    for (const [m, o] of fades) m.opacity = o * fadeK * (m === glowMat ? pulse : 1);
    hatchMat.map.offset.x = (t * 0.08) % 1;
    for (const c of chips) {
      const sp = screen(c.x, 0.4, c.z);
      c.el.hidden = !sp || fadeK < 0.5;
      if (sp) { const hw = c.el.offsetWidth / 2 + 6; c.el.style.transform = `translate(${THREE.MathUtils.clamp(sp[0], hw, W() - hw)}px,${sp[1]}px) translate(-50%,-50%)`; }
    }
    // the price tag hangs over the stretch of the next tier that's on screen, nearest the middle
    if (active && tagInfo) {
      const p = tagInfo.p, tt = tiers(p)[tagInfo.n - 1], midQ = (tt.inner + tt.outer) / 2, a = CELL / 2 + 3;
      const trayTop = H() - (document.querySelector('.bx-tray')?.offsetHeight || 0);
      let best = null;
      for (let i = 0; i <= 24; i++) {
        const u = a + ((midQ - a) * (i % 13)) / 12; // along one arm, then the other
        const [qx, qz] = i < 13 ? [midQ, u] : [u, midQ];
        const sp = screen(qx * p.gx, 0, qz * p.gz);
        if (!sp) continue;
        const inside = sp[0] > 100 && sp[0] < W() - 100 && sp[1] > 110 && sp[1] < trayTop - 20;
        const score = Math.hypot(sp[0] - W() / 2, sp[1] - trayTop / 2) + (inside ? 0 : 5000);
        if (!best || score < best.score) best = { score, x: qx * p.gx, z: qz * p.gz };
      }
      if (best) {
        const k = tagAt.x === null || Math.hypot(best.x - tagAt.x, best.z - tagAt.z) > 30 ? 1 : 1 - Math.exp(-dt * 5);
        tagAt.x = tagAt.x === null ? best.x : tagAt.x + (best.x - tagAt.x) * k;
        tagAt.z = tagAt.z === null ? best.z : tagAt.z + (best.z - tagAt.z) * k;
      }
      const sp = tagAt.x !== null && screen(tagAt.x, 0.6, tagAt.z);
      tagWrap.hidden = !sp;
      if (sp) {
        const x = THREE.MathUtils.clamp(sp[0], 100, W() - 100), y = THREE.MathUtils.clamp(sp[1], 110, trayTop - 20);
        tagWrap.style.transform = `translate(${x}px,${y}px)`;
        if (!pop.hidden) pop.style.transform = `translate(calc(${THREE.MathUtils.clamp(x, 150, W() - 150)}px - 50%),${y + 10}px)`;
      }
    } else tagWrap.hidden = true;
    if (!pop.hidden && (popT += dt) > 9) pop.hidden = true;
  }
  const tagAt = { x: null, z: null };
  const camTarget = new THREE.Vector3();

  return {
    sync,
    update(dt, t, building, target) { camTarget.copy(target); update(dt, t, building); },
    nextTier,
    /** Glide here to see the next tier; the tag wiggles. */
    focusTier() {
      const nt = nextTier();
      if (!nt) return null;
      const p = plotOf(nt.plot), tt = tiers(p)[nt.n - 1], m = (tt.inner + tt.outer) / 2;
      tag.classList.remove('wiggle'); void tag.offsetWidth; tag.classList.add('wiggle');
      tagAt.x = tagAt.z = null;
      return new THREE.Vector3(p.gx * m * 0.85, 0, p.gz * m * 0.85);
    },
    /** Where the build camera may look: your plot, its edges, open tiers and the next one, plus a margin. */
    bounds() {
      const mine = myPlotId();
      if (!mine) return null;
      const p = plotOf(mine), ts = world.plots[mine].tiers;
      let far = HALF;
      tiers(p).forEach((t, i) => { if (ts[i] || i === ts.findIndex((x) => !x)) far = t.outer; });
      const m = BUILD.camera.margin, lo = -CELL / 2 - m, hi = far + m;
      const [x0, x1] = p.gx > 0 ? [lo, hi] : [-hi, -lo], [z0, z1] = p.gz > 0 ? [lo, hi] : [-hi, -lo];
      return { x0, x1, z0, z1 };
    },
    /** In a word or two, why a piece won't go here. */
    whyNot(p) {
      const pid = getPid(), def = PIECES[p.type];
      if (!def) return '';
      if (def.kind === 'opening') return 'drop it onto a wall';
      for (const [x, z] of footprint(world, p)) {
        if (canBuildAt(world, pid, x, z)) continue;
        const zn = zoneAt(x, z);
        if (!zn) return 'outside the block';
        if (zn.kind === 'plaza') return 'the plaza is for everyone';
        if (zn.kind === 'store') return world.stores?.[zn.n]?.owner === pid ? 'your rent has run out' : world.stores?.[zn.n]?.owner ? 'someone else’s store' : 'rent this store first';
        if (zn.kind === 'tier' && world.plots[zn.plot]?.owner === pid) return `buy tier ${zn.n} first`;
        if (zn.kind === 'plot' && world.plots[zn.plot]?.owner) return `${world.plots[zn.plot].name || 'a neighbor'}’s land`;
        return 'not your land';
      }
      return '';
    },
  };
}
