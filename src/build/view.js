// Keeps the scene in step with the built world: pieces, walls with their openings,
// painted ground and floors, roofs over rooms, plot signs, and the build-mode glow.
import * as THREE from 'three';
import { BUILD } from '../config.js';
import { PIECES, PAINTS } from './catalog.js';
import { axis, ck, cellOf, levelY } from './model.js';
import { canBuildAt } from './rules.js';
import { findRooms, wallSides } from './rooms.js';
import { drawPiece, drawCells, drawRoof, SLAB_LOOK } from './draw.js';
import { addLamp, removeLamp } from '../world/lightfx.js';
import { sign } from '../world/props.js';
import { center, plots, CELL as BUILD_CELL } from '../world/layout.js';

const CHUNK = 16; // cells per drawn chunk side
const LAMP_Y = { floorLamp: 1.5, tableLamp: 0.36 }; // where a built lamp's light sits
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/** How walls show: 'up' (all of them, roofs on), 'cutaway' (the ones in front drop, roofs lift close up), 'down' (low stubs everywhere, no roofs). */
export const WALL_VIEWS = ['up', 'cutaway', 'down'];

export function createView(scene, world, onPieces = () => {}) {
  const root = new THREE.Group();
  root.name = 'built';
  scene.add(root);
  const cellRoot = new THREE.Group();
  const roofRoot = new THREE.Group();
  const signRoot = new THREE.Group();
  root.add(cellRoot, roofRoot, signRoot);

  const objs = new Map(); // piece id → { g (holder), inner, p, wall? }
  const bounce = new Map(); // piece id → seconds since it landed
  const chunks = new Map(); // 'layer|cx,cz' → group
  let roofs = new Map(); // room key → { mesh, room }
  let rooms = [];
  let roomsDirty = true, floorsDirty = false, lifted = null;
  let level = 0; // the storey being built on
  let wallView = 'cutaway'; // your own view of walls (WALL_VIEWS); nobody else sees it
  /** How high a piece stands: on a floor if there is one under it (p.y is height above that). */
  function baseY(p) {
    const kind = PIECES[p.type]?.kind;
    if (kind === 'wall' || kind === 'opening') return levelY(p.lv);
    if (p.lv) return levelY(p.lv) + BUILD.floorTop + (p.y || 0); // upstairs floors come with the room
    return (p.y || 0) + (world.cells.f.has(ck(cellOf(p.x), cellOf(p.z))) ? BUILD.floorTop : 0);
  }

  // ---------- pieces ----------
  function dispose(g) {
    g.parent?.remove(g);
    g.traverse((o) => o.geometry?.dispose());
  }
  function removeObj(id) {
    const o = objs.get(id);
    if (!o) return;
    if (o.lamp) removeLamp(o.lamp);
    dispose(o.g);
    objs.delete(id);
  }
  function build(id) {
    const p = world.pieces.get(id);
    const def = p && PIECES[p.type];
    if (def?.kind === 'opening') return build(p.wall);
    const prevCut = objs.get(id)?.cut ?? 1;
    removeObj(id);
    if (!p) return;
    const openings = def.kind === 'wall' ? [...world.pieces.values()].filter((o) => o.wall === id) : [];
    const inner = drawPiece(p, openings);
    const g = new THREE.Group();
    g.add(inner);
    g.position.set(p.x, baseY(p), p.z);
    g.rotation.y = p.r;
    g.userData.pieceId = id;
    root.add(g);
    const anims = []; // Felt Market pieces' moving parts (market-draw.js)
    inner.traverse((q) => q.userData.anim && anims.push(q.userData.anim));
    objs.set(id, { g, inner, p, anims });
    // built lamps light their room at dusk, like the plaza's
    const lampY = LAMP_Y[p.type] ?? PIECES[p.type].lamp;
    if (lampY) objs.get(id).lamp = addLamp(p.x, g.position.y + lampY, p.z, '#ffc878', p.type === 'floorLamp' ? 5 : 3.5, 'lamp');
    for (const o of openings) {
      removeObj(o.id);
      const og = drawPiece(o);
      og.position.x = o.t;
      og.userData.pieceId = o.id;
      inner.add(og);
      objs.set(o.id, { g: og, inner: og, p: o, host: id, cut: 1 });
    }
    if (def.kind === 'wall') { objs.get(id).cut = prevCut; roomsDirty = true; }
  }

  /** Call after an op was applied to the world. `before` is the piece as it was (for moved openings). */
  function changed(op, before) {
    if (op.o !== 'cells') onPieces();
    if (op.o === 'cells') {
      for (const [ix, iz] of op.cells) dirtyChunk(op.layer, ix, iz);
      if (op.layer === 'f') roomsDirty = floorsDirty = true;
      return;
    }
    const id = op.o === 'put' ? op.p.id : op.id;
    const p = world.pieces.get(id);
    const was = before || objs.get(id)?.p;
    const kind = PIECES[(p || was)?.type]?.kind;
    if (kind === 'opening') {
      removeObj(id);
      if (was?.wall) build(was.wall);
      if (p?.wall && p.wall !== was?.wall) build(p.wall);
    } else {
      if (!p && kind === 'wall') for (const [oid, o] of objs) if (o.host === id) objs.delete(oid);
      build(id);
    }
    if (kind === 'wall') roomsDirty = true;
  }

  function rebuildAll() {
    onPieces();
    for (const id of [...objs.keys()]) removeObj(id);
    for (const p of world.pieces.values()) if (PIECES[p.type]?.kind !== 'opening') build(p.id);
    for (const g of chunks.values()) dispose(g);
    chunks.clear();
    for (const l of ['g', 'f']) for (const k of world.cells[l].keys()) { const [a, b] = k.split(',').map(Number); dirtyChunk(l, a, b); }
    roomsDirty = true;
    signs();
  }

  // ---------- painted cells, drawn per chunk ----------
  const dirtyChunks = new Set();
  function dirtyChunk(layer, ix, iz) {
    dirtyChunks.add(`${layer}|${Math.floor(ix / CHUNK)},${Math.floor(iz / CHUNK)}`);
    // floors draw their edges, so a neighbour chunk may change too
    if (layer === 'f') {
      if (((ix % CHUNK) + CHUNK) % CHUNK === 0) dirtyChunks.add(`${layer}|${Math.floor(ix / CHUNK) - 1},${Math.floor(iz / CHUNK)}`);
      if (((iz % CHUNK) + CHUNK) % CHUNK === 0) dirtyChunks.add(`${layer}|${Math.floor(ix / CHUNK)},${Math.floor(iz / CHUNK) - 1}`);
    }
  }
  function drawChunk(key) {
    const [layer, xy] = key.split('|');
    const [cx, cz] = xy.split(',').map(Number);
    if (chunks.has(key)) { dispose(chunks.get(key)); chunks.delete(key); }
    const m = world.cells[layer];
    const byLook = new Map();
    for (let ix = cx * CHUNK; ix < (cx + 1) * CHUNK; ix++)
      for (let iz = cz * CHUNK; iz < (cz + 1) * CHUNK; iz++) {
        const code = m.get(ck(ix, iz));
        if (!code) continue;
        const look = PAINTS[code].look;
        if (!byLook.has(look)) byLook.set(look, []);
        byLook.get(look).push([ix, iz]);
      }
    if (!byLook.size) return;
    const g = new THREE.Group();
    const has = (ix, iz) => m.has(ck(ix, iz));
    for (const [look, list] of byLook) {
      const mesh = drawCells(list, look, layer, has);
      if (layer === 'f') mesh.userData.floor = true;
      g.add(mesh);
    }
    cellRoot.add(g);
    chunks.set(key, g);
  }

  // ---------- rooms and roofs ----------
  function updateRooms() {
    roomsDirty = false;
    rooms = findRooms(world);
    const next = new Map();
    for (const room of rooms) {
      const old = roofs.get(room.key);
      if (old) { next.set(room.key, { ...old, room }); roofs.delete(room.key); continue; }
      // a roof on the top of a stack; upstairs rooms get a floor by themselves
      let mesh = null, slab = null;
      if (room.roofed) {
        mesh = drawRoof(room.cells, room.style);
        mesh.userData.baseY += levelY(room.lv);
        roofRoot.add(mesh);
      }
      if (room.lv > 0) {
        slab = drawCells([...room.cells].map((k) => k.split(',').map(Number)), SLAB_LOOK[room.style], 'f', (a, b) => room.cells.has(ck(a, b)));
        slab.position.y = levelY(room.lv);
        roofRoot.add(slab);
      }
      next.set(room.key, { mesh, slab, room });
    }
    for (const r of roofs.values()) { if (r.mesh) dispose(r.mesh); if (r.slab) dispose(r.slab); }
    roofs = next;
    // which room each wall closes in (for the cutaway)
    for (const o of objs.values()) {
      if (o.cut === undefined || o.host) continue;
      const [a, b] = wallSides(o.p), lv = o.p.lv || 0;
      o.room = rooms.find((rm) => rm.lv === lv && (rm.cells.has(a) || rm.cells.has(b))) || null;
    }
  }

  // ---------- plot signs ----------
  function signs() {
    for (const c of [...signRoot.children]) dispose(c);
    for (const p of plots()) {
      const [cx, cz] = center(p);
      const pl = world.plots[p.id];
      const owned = !!pl?.owner;
      sign(signRoot, cx - p.gx * 3.2, cz - p.gz * 3.2, 0, owned ? pl.name : `Plot ${p.n}`, owned ? `Plot ${p.n}` : 'free land', owned ? { bg: '#fff6e6' } : {});
    }
  }

  // ---------- build-mode glow: your land glows, everything else dims ----------
  const R = 120, PX = 2; // meters from the middle, pixels per meter
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = R * 2 * PX;
  const overlayTex = new THREE.CanvasTexture(canvas);
  overlayTex.colorSpace = THREE.SRGBColorSpace;
  const overlay = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 2, R * 2),
    new THREE.MeshBasicMaterial({ map: overlayTex, transparent: true, depthWrite: false, opacity: 0 }),
  );
  overlay.rotation.x = -Math.PI / 2;
  overlay.position.y = 0.07;
  overlay.renderOrder = 2;
  overlay.visible = false;
  root.add(overlay);
  let overlayOn = false, overlayK = 0;
  function paintOverlay(pid) {
    const n = canvas.width;
    const raw = document.createElement('canvas');
    raw.width = raw.height = n;
    const g = raw.getContext('2d');
    const img = g.createImageData(n, n);
    const glow = new THREE.Color(BUILD.glow.color);
    const gr = Math.round(glow.r * 255), gg = Math.round(glow.g * 255), gb = Math.round(glow.b * 255);
    const sh = new THREE.Color(BUILD.glow.shared), sr = Math.round(sh.r * 255), sg = Math.round(sh.g * 255), sb = Math.round(sh.b * 255);
    for (let py = 0; py < n; py++)
      for (let px = 0; px < n; px++) {
        const x = (px + 0.5) / PX - R, z = (py + 0.5) / PX - R;
        const i = (py * n + px) * 4;
        const edge = 1 - smooth(R - 30, R, Math.max(Math.abs(x), Math.abs(z)));
        if (canBuildAt(world, pid, x, z)) {
          const shared = Math.abs(Math.round(x / BUILD_CELL)) + Math.abs(Math.round(z / BUILD_CELL)) === 1; // a shared edge
          img.data[i] = shared ? sr : gr; img.data[i + 1] = shared ? sg : gg; img.data[i + 2] = shared ? sb : gb; img.data[i + 3] = 255 * BUILD.glow.opacity;
        } else {
          img.data[i] = 20; img.data[i + 1] = 18; img.data[i + 2] = 30; img.data[i + 3] = 255 * BUILD.glow.dim * edge;
        }
      }
    g.putImageData(img, 0, 0);
    const out = canvas.getContext('2d');
    out.clearRect(0, 0, n, n);
    out.filter = 'blur(3px)';
    out.drawImage(raw, 0, 0);
    out.filter = 'none';
    overlayTex.needsUpdate = true;
  }

  // ---------- every frame ----------
  const toCam = new THREE.Vector3();
  function update(dt, t, camera, target, dist, building) {
    for (const key of dirtyChunks) drawChunk(key);
    dirtyChunks.clear();
    if (roomsDirty) updateRooms();
    if (floorsDirty) {
      floorsDirty = false;
      for (const o of objs.values()) if (!o.host) o.g.position.y = baseY(o.p) + (o.lift || 0);
    }

    // drop-in bounce
    const { height, time, squash } = BUILD.drop;
    for (const [id, age] of bounce) {
      const o = objs.get(id);
      const a = age + dt;
      if (!o) { bounce.delete(id); continue; }
      if (a > time) { o.by = 0; o.bs = 0; bounce.delete(id); continue; }
      bounce.set(id, a);
      const k = a / time, fall = 0.55;
      if (k < fall) { const u = k / fall; o.by = height * (1 - u * u); o.bs = 0; }
      else { const u = (k - fall) / (1 - fall); o.by = 0; o.bs = Math.sin(u * Math.PI) * (1 - u * 0.5) * squash; }
    }

    for (const o of objs.values()) if (o.anims?.length) for (const f of o.anims) f(t, dt, o.g);

    // the picked piece floats a little
    for (const [id, o] of objs) {
      if (o.host) continue;
      if (id !== lifted && !o.lift) continue;
      const want = id === lifted ? BUILD.lift : 0;
      o.lift = (o.lift || 0) + (want - (o.lift || 0)) * (1 - Math.exp(-dt * BUILD.liftEase));
      if (Math.abs(o.lift) < 0.002 && id !== lifted) o.lift = 0;
      o.g.position.y = baseY(o.p) + o.lift;
    }

    // walls, as you choose to see them (WALL_VIEWS):
    //   cutaway  close up (or building), roofs lift off and the walls in front of a room drop low
    //   up       every wall stands and roofs stay on (while building, roofs still stay off your storey)
    //   down     every wall on your storey is a low stub and roofs are off: every room shows
    const closeness = building ? 1 : 1 - smooth(BUILD.cutaway.near, BUILD.cutaway.far, dist);
    toCam.subVectors(camera.position, target).setY(0).normalize();
    const k = 1 - Math.exp(-dt * 8);
    const mode = wallView;
    // storeys: while building, the ones above yours hide; close up (or walls down), everything above the ground does
    const showTo = building ? level : mode === 'up' ? Infinity : mode === 'down' || closeness >= 0.97 ? 0 : Infinity;
    const cutLv = building ? level : 0;
    for (const r of roofs.values()) {
      if (r.mesh) {
        // building, the roofs below your storey stay on (they're under you: toppers stand on them)
        const lift = building || mode === 'up' ? 0 : closeness * 3.5;
        r.mesh.position.y = r.mesh.userData.baseY + lift;
        r.mesh.visible = mode !== 'down' && r.room.lv < showTo && (building ? r.room.lv < level : mode === 'up' || closeness < 0.97);
      }
      if (r.slab) r.slab.visible = r.room.lv <= showTo;
    }
    for (const o of objs.values()) {
      if (!o.host) o.g.visible = (o.p.lv || 0) <= showTo;
      if (o.cut !== undefined && !o.host) {
        const p = o.p;
        const ref = o.room || target;
        const [ax, az] = axis(p.r);
        const facing = Math.abs(-az * toCam.x + ax * toCam.z) > 0.3; // its face turns toward the camera
        const inFront = (p.x - ref.x) * toCam.x + (p.z - ref.z) * toCam.z > 0.3;
        const near = o.room || Math.hypot(p.x - target.x, p.z - target.z) < 14;
        const onCut = (p.lv || 0) === cutLv;
        const want = mode === 'up' ? 1 : mode === 'down' ? (onCut ? BUILD.cutaway.low : 1) : closeness > 0.5 && facing && inFront && near && onCut ? BUILD.cutaway.low : 1;
        o.cut += (want - o.cut) * k;
      }
      if (o.host) continue;
      const bs = o.bs || 0, cut = o.cut ?? 1;
      o.inner.position.y = o.by || 0;
      o.inner.scale.set(1 + bs * 0.5, (1 - bs) * cut, 1 + bs * 0.5);
    }

    // glow
    overlayK += ((overlayOn ? 1 : 0) - overlayK) * (1 - Math.exp(-dt * 6));
    overlay.visible = overlayK > 0.01;
    overlay.material.opacity = overlayK * (1 - BUILD.glow.pulse + Math.sin(t * 2.2) * BUILD.glow.pulse);
  }

  return {
    root,
    changed,
    rebuildAll,
    signs,
    update,
    bounce(id) { bounce.set(id, 0); },
    /** Takes a piece's group out of the view without disposing it (so it can poof away). */
    detach(id) {
      const o = objs.get(id);
      if (!o) return null;
      if (o.lamp) removeLamp(o.lamp);
      objs.delete(id);
      bounce.delete(id);
      return o.g;
    },
    baseY,
    lift(id) { lifted = id; },
    setOverlay(on, pid) { if (on) paintOverlay(pid); overlayOn = on; },
    /** Build on storey `n`: the ones above hide, your land's glow rises to it. */
    setLevel(n) { level = n; overlay.position.y = levelY(n) + 0.07; },
    /** 'up', 'cutaway' or 'down' (WALL_VIEWS): how walls and roofs show, for you alone. */
    setWallView(m) { if (WALL_VIEWS.includes(m)) wallView = m; },
    get wallView() { return wallView; },
    get level() { return level; },
    get rooms() { return rooms; },
    objectOf: (id) => objs.get(id),
    /** The piece under a ray, or a floor cell. */
    pick(ray) {
      const hits = ray.intersectObjects([...objs.values()].filter((o) => !o.host && o.g.visible).map((o) => o.g), true);
      for (const h of hits) {
        let q = h.object, opening = null;
        while (q && q !== root) {
          if (q.userData.pieceId && !opening && objs.get(q.userData.pieceId)?.host) opening = q.userData.pieceId;
          if (q.userData.pieceId) return { id: opening || q.userData.pieceId, point: h.point };
          q = q.parent;
        }
      }
      return null;
    },
    pickFloor(ray) {
      const meshes = [];
      cellRoot.traverse((o) => o.userData.floor && meshes.push(o));
      const h = ray.intersectObjects(meshes, false)[0];
      return h ? h.point : null;
    },
  };
}
