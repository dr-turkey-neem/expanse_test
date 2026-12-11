// The building tools: claim a plot, press Build, place, draw, paint, pick, undo.
// Everything you do becomes ops (model.js) that apply here at once, go to the room,
// and come back to everyone else. The room checks the same rules (rules.js).
import * as THREE from 'three';
import { BUILD, BLOCK } from '../config.js';
import { PIECES, PAINTS, WALL_MATS, TRAY, KITS, LEVELS } from './catalog.js';
import { applyOp, inverseOf, unpackWorld, emptyWorld, wallEnds, openingsOf, openingPose, axis, cellOf, cellMid, ck, levelY, lvOf, wallHeight } from './model.js';
import { canEdit, canPlace, canPaint, canBuildAt, openingFits, snap, zoneAt } from './rules.js';
import { roomAt } from './rooms.js';
import { createView } from './view.js';
import { createSolid } from './solid.js';
import { createWallsUI } from './walls-ui.js';
import { drawPiece, drawCells, LOOKS } from './draw.js';
import { createUI } from './ui.js';
import { createKitsUI, levelName } from './kits-ui.js';
import { createMarketUI, isLocked } from './market-ui.js';
import { createCamera } from './camera.js';
import { createLand } from './land.js';
import { createPoof } from './poof.js';
import { swatchURL } from '../world/craft.js';
import { choosePicks } from '../places/catalog.js';
import { SPACES, center, spaceAt } from '../world/layout.js';
import { wallet } from '../wallet.js';
import { toast } from '../panel.js';
import { sound } from '../audio/index.js';

const STEP = Math.PI / 4;
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const hintFor = {
  place: 'Tap where it goes, or drag it there',
  opening: 'Drop it onto a wall',
  wall: 'Drag along the ground to draw walls',
  paint: 'Brush across your land',
  floor: 'Tap inside a room to floor it, or brush',
  wallpaint: 'Brush across walls',
  idle: 'Tap something of yours to change it · drag the ground to look around',
  erase: 'Tap or brush over things to remove them · Undo brings them back',
  clear: 'Drag a box over things of yours on this storey · then Remove takes them all',
};
const BATCH = 200; // ops per message: the room takes up to 500 at a time (server/index.js)
const RED = new THREE.Color('#e0473a');

export function createBuilder({ scene, camera, controls, renderer, viewport, net, you }) {
  const world = emptyWorld();
  const solid = createSolid(world); // walls and solid pieces stop people (src/build/solid.js)
  const view = createView(scene, world, () => solid.dirty());
  let pid = null, ready = false, active = false;
  let tab = 'build', tool = null, rot = 0, selected = null, floorSel = null;
  let wallMat = 'plaster';
  let kit = 'cottage', level = 0; // the Build tab's kit, and the storey you build on
  const undoStack = [], redoStack = [];

  // ---------- what a change sounds like (src/audio/sfx.js): felt pops, wood knocks, clay thuds, glass tinks ----------
  function craftOf(p) {
    const d = PIECES[p?.type];
    if (!d) return 'felt';
    const W = d.kind === 'wall' ? WALL_MATS[p.mat] : null;
    if (W?.style === 'glass' || p.type === 'glassDoor') return 'glass';
    return (W || d).craft || 'felt';
  }
  /** One sound for a batch of ops (the first that makes one). g: 0–1, quieter for someone else's, further off. */
  function soundOf(op, before, g = 1) {
    if (op.o === 'del' && before) return sound.play('remove', craftOf(before), g), true;
    if (op.o !== 'put') return false;
    if (!before) return sound.play('land', craftOf(op.p), g), true;
    if (g < 1) return false; // someone else nudging their own piece: quiet
    if (before.r !== op.p.r && before.x === op.p.x && before.z === op.p.z) return sound.play('turn'), true;
    return sound.play('move', craftOf(op.p)), true;
  }

  // ---------- ops: apply here, send, remember for undo ----------
  function apply(ops, { bounce = false, send = true } = {}) {
    const inv = [];
    let heard = false;
    for (const op of ops) {
      inv.unshift(...inverseOf(world, op));
      const before = op.o === 'put' ? world.pieces.get(op.p.id) : op.o === 'del' ? world.pieces.get(op.id) : null;
      if (!heard) heard = soundOf(op, before);
      if (op.o === 'del') poof.piece(view.detach(op.id));
      applyOp(world, op);
      view.changed(op, before);
      if (bounce && op.o === 'put' && !before) view.bounce(op.p.id);
    }
    if (send) for (let i = 0; i < ops.length; i += BATCH) net.send({ t: 'ops', ops: ops.slice(i, i + BATCH) });
    return inv;
  }
  function commit(ops, opts) {
    if (!ops.length) return;
    const inv = apply(ops, opts);
    record(ops, inv);
    if (box) showBox();
  }
  function record(ops, inv) {
    undoStack.push({ ops, inv });
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
    ui.setUndo(true, false);
  }
  function undo() {
    const e = undoStack.pop();
    if (!e) return;
    apply(e.inv, { bounce: true });
    redoStack.push(e);
    afterHistory();
  }
  function redo() {
    const e = redoStack.pop();
    if (!e) return;
    e.inv = apply(e.ops, { bounce: true });
    undoStack.push(e);
    afterHistory();
  }
  function afterHistory() {
    if (selected && !world.pieces.get(selected)) select(null);
    floorSel = null;
    clearFloorSel();
    if (box) showBox();
    ui.setUndo(undoStack.length > 0, redoStack.length > 0);
  }

  // ---------- from the room ----------
  function onMessage(m) {
    if (m.t === 'world') {
      const w = unpackWorld(m.world);
      Object.assign(world.plots, w.plots);
      world.pieces = w.pieces;
      world.cells = w.cells;
      pid = m.you;
      ready = true;
      undoStack.length = redoStack.length = 0;
      select(null);
      view.rebuildAll();
      ui.setUndo(false, false);
      land.sync(false);
      if (active) { view.setOverlay(true, pid); cam.setBounds(land.bounds()); }
      refreshMain();
    } else if (m.t === 'plot') {
      const was = world.plots[m.id];
      world.plots[m.id] = m.plot;
      view.signs();
      land.sync(true);
      if (active) { view.setOverlay(true, pid); cam.setBounds(land.bounds()); if (tab === 'land') setTab('land'); }
      if (pid && m.plot.owner === pid && was?.owner !== pid) toast(`Plot ${m.id.slice(1)} is yours! Tap Build to start making it yours.`);
      refreshMain();
    } else if (m.t === 'ops' || m.t === 'fix') {
      let heard = m.t === 'fix';
      for (const op of m.ops) {
        const before = op.o === 'put' ? world.pieces.get(op.p.id) : op.o === 'del' ? world.pieces.get(op.id) : null;
        if (!heard) { const at = op.o === 'put' ? op.p : before; const g = at ? sound.near(at, 4, 20) : 0; heard = g > 0.03 && soundOf(op, before, g * 0.6); } // someone building near you
        if (op.o === 'del' && m.t === 'ops') poof.piece(view.detach(op.id));
        applyOp(world, op);
        view.changed(op, before);
        if (m.t === 'ops' && op.o === 'put' && !before) view.bounce(op.p.id);
      }
      if (selected && !world.pieces.get(selected)) select(null);
      if (box) showBox(); // the red glow keeps up with what others change
    }
  }
  const myPlot = () => Object.keys(world.plots).find((k) => world.plots[k].owner === pid);
  /** Are you standing on land you may build on (your plot, an open tier, a shared edge beside your plot)? */
  const standingOnMine = () => canBuildAt(world, pid, you.root.position.x, you.root.position.z);
  let storeHome = () => null; // your rented store at the market hall, while you're by it: { x, z, bounds } (src/places/shops.js)

  // ---------- Claim / Build ----------
  let mainKey = '';
  function refreshMain() {
    if (!ready) return ui.setMain(null);
    const mine = myPlot();
    let key, label, action, claim = false;
    if (active) key = 'none';
    else if (mine || storeHome()) { // Build opens where you stand if you may build there (or at your store), else it takes you to your plot
      const here = !!storeHome() || standingOnMine();
      key = here ? 'build' : 'build-home'; label = here ? 'Build' : 'Build on my plot'; action = enter;
    }
    else {
      const s = spaceAt(you.root.position.x, you.root.position.z);
      if (s?.kind === 'plot' && !world.plots[s.id]?.owner) {
        key = `claim-${s.id}`; label = `Claim plot ${s.n}`; claim = true;
        action = () => net.send({ t: 'claim', plot: s.id });
      } else key = 'none';
    }
    if (key === mainKey) return;
    mainKey = key;
    ui.setMain(label, action, claim);
  }

  // ---------- the next tier: one tap to buy it, while you stand on your own land ----------
  let buyKey = '', buying = false;
  function refreshBuy() {
    const mine = myPlot();
    let key = 'none', offer = null;
    if (ready && !active && mine) {
      const zn = zoneAt(you.root.position.x, you.root.position.z);
      const n = world.plots[mine].tiers.findIndex((t) => !t) + 1;
      if (n > 0 && (zn?.kind === 'plot' || zn?.kind === 'tier') && zn.plot === mine) {
        const price = BLOCK.tierPrices[n - 1];
        offer = { n, price, need: Math.max(0, price - wallet.balance()) };
        key = `${n}:${offer.need}:${buying}`;
      }
    }
    if (key === buyKey) return;
    buyKey = key;
    ui.setBuy(offer, buying, offer && (() => buyTier(mine, offer.n)));
  }
  async function buyTier(plot, n) {
    if (buying) return;
    buying = true;
    const r = await wallet.openTier(plot, n);
    buying = false;
    if (r.ok) sound.play('fanfare');
    if (r.ok) toast(active ? `Tier ${n} is yours. Build on it!` : `Tier ${n} is yours. Press Build to grow into it.`);
    else {
      ui.shakeBuy();
      toast(r.need ? `${r.need} more coin${r.need === 1 ? '' : 's'} for tier ${n}. Hang out with people, or have them over.` : r.msg);
    }
  }

  // ---------- entering and leaving build mode ----------
  const saved = {};
  const tmp = new THREE.Vector3(), sph = new THREE.Spherical();
  let glide = null, back = null;
  function enter() {
    const mine = myPlot(), store = storeHome();
    if ((!mine && !store) || active) return;
    active = true;
    sph.setFromVector3(tmp.subVectors(camera.position, controls.target));
    Object.assign(saved, { radius: sph.radius, phi: sph.phi });
    back = null;
    cam.setBuilding(true, store ? store.bounds : land.bounds()); // the camera is the builder's now: drag pans, two fingers pan, pinch and turn
    if (!store && standingOnMine()) { // build right where you are: the camera settles over you, not over your plot's middle
      const narrow = THREE.MathUtils.clamp(0.9 / camera.aspect, 1, BUILD.camera.phoneZoomOut);
      glide = { target: new THREE.Vector3(you.root.position.x, 0, you.root.position.z), dist: BUILD.camera.distance * 0.55 * narrow, polar: BUILD.camera.polar };
    } else goHome();
    view.setOverlay(true, pid);
    ui.setMode(true);
    kitsUI.showLevels(true);
    setLevel(level);
    setTab(tab);
    refreshMain();
  }
  /** Glide back over your plot: a little toward the plaza, so the house and the street both show. */
  function goHome() {
    const store = storeHome();
    if (store) { glide = { target: new THREE.Vector3(store.x, 0, store.z), dist: 28, polar: BUILD.camera.polar }; return; }
    const mine = myPlot();
    if (!mine) return;
    const [cx, cz] = center(SPACES.find((s) => s.id === mine));
    const narrow = THREE.MathUtils.clamp(0.9 / camera.aspect, 1, BUILD.camera.phoneZoomOut); // portrait phones step back a little
    glide = { target: new THREE.Vector3(cx * 0.92, 0, cz * 0.92), dist: BUILD.camera.distance * narrow, polar: BUILD.camera.polar };
  }
  function leave() {
    if (!active) return;
    active = false;
    disarm();
    marketUI.close();
    select(null);
    clearFloorSel();
    cancelGesture();
    cam.setBuilding(false);
    ui.why(null);
    glide = null;
    back = { dist: saved.radius, polar: saved.phi }; // and the camera eases back to how you had it
    view.setOverlay(false);
    ui.setMode(false);
    kitsUI.showLevels(false);
    refreshMain();
  }

  // ---------- the tray ----------
  const itemKey = (it) => `${it.tool}:${it.type || it.code || it.mat || ''}:${it.layer || ''}`;
  function itemLabel(it) {
    if (it.label) return it.label;
    if (it.type) return PIECES[it.type].label;
    if (it.code) return PAINTS[it.code].label;
    if (it.mat) return `${WALL_MATS[it.mat].label} walls`;
    if (it.tool === 'wall') return 'Wall';
    return '';
  }
  function setTab(id) {
    tab = id;
    ui.setTab(id);
    const list = (id === 'build' ? KITS[kit].tray : TRAY[id]).map((it) => ({ ...it, key: itemKey(it), label: itemLabel(it), ...thumbOf(it) }));
    kitsUI.showKits(id === 'build');
    const nt = id === 'land' && land.nextTier();
    if (nt) list.unshift({ tool: 'land', key: 'land', label: `More land · tier ${nt.n} · ${nt.price}`, cls: 'land', icon: '＋' });
    if (id === 'land' && myPlot()) list.push({ tool: 'reset', key: 'reset', label: 'Start my plot over', cls: 'reset', icon: '↺' });
    ui.setItems(list);
    ui.setArmed(tool ? itemKey(tool) : null);
    marketUI.decorate(id === 'market' ? list : []);
    if (id !== 'market') marketUI.close();
    if (id === 'market') ui.setHint('The Felt Market: special pieces. Unlock one with coins, then place it as often as you like.');
    else if (id === 'catalog') ui.setHint('Put up a shelf or a cabinet, tap it, then "Pick experiences": visitors play them from here.');
    else ui.setHint(tool ? hintFor[hintKey(tool)] : hintFor.idle);
    renderThumbs(list);
  }
  const hintKey = (t) => (t.tool === 'erase' || t.tool === 'clear' ? t.tool : t.tool === 'place' ? (PIECES[t.type].kind === 'opening' ? 'opening' : 'place') : t.tool === 'paint' && (t.layer === 'f' || PAINTS[t.code]?.layer === 'f') ? 'floor' : t.tool);
  function arm(it) {
    if (it.tool === 'land') { // "more land": glide over to the next tier; its price tag wiggles
      const at = land.focusTier();
      if (at) glide = { target: at, dist: Math.max(BUILD.camera.distance, camera.position.distanceTo(controls.target)), polar: BUILD.camera.polar };
      return;
    }
    if (it.tool === 'reset') return startOver();
    if (tool && itemKey(tool) === itemKey(it)) return disarm();
    if (it.type && isLocked(it.type)) return marketUI.offer(it.type, thumbs.get(it.type)); // a Felt Market piece you haven't unlocked
    select(null);
    clearFloorSel();
    hideGhosts();
    ui.why(null);
    tool = it;
    if (it.tool === 'wallpaint') wallMat = it.mat;
    if (it.tool === 'wall') wallMat = it.mat || (WALL_MATS[wallMat].kit ? 'plaster' : wallMat); // a kit's wall draws in its own material
    ui.setArmed(itemKey(it));
    ui.setErase(it.tool === 'erase');
    ui.setClear(it.tool === 'clear');
    if (it.tool !== 'clear') setBox(null);
    ui.setHint(hintFor[hintKey(it)]);
    ui.setTurn(it.tool === 'place' && PIECES[it.type].kind !== 'opening');
  }
  function disarm() {
    tool = null;
    hideGhosts();
    ui.why(null);
    ui.setArmed(null);
    ui.setErase(false);
    ui.setClear(false);
    setBox(null);
    ui.setHint(hintFor.idle);
    ui.setTurn(false); // nothing to turn until you pick a piece (a picked piece turns from its own row)
    hoverRing.visible = false;
  }
  const toggleErase = () => (tool?.tool === 'erase' ? disarm() : arm({ tool: 'erase' }));
  const toggleClear = () => (tool?.tool === 'clear' ? disarm() : arm({ tool: 'clear' }));

  // ---------- Clear area: drag a box, everything of yours in it glows red, one tap removes it all ----------
  let box = null, boxAbove = false; // box = { x0, x1, z0, z1 } on the storey you're on
  const boxMat = new THREE.MeshBasicMaterial({ color: '#e0473a', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const boxMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), boxMat);
  const boxEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.001, 1)), new THREE.LineBasicMaterial({ color: '#e0473a' }));
  boxMesh.add(boxEdge);
  boxMesh.visible = false;
  boxMesh.renderOrder = 4;
  scene.add(boxMesh);
  const MAXGLOW = 600;
  const glowRings = new THREE.InstancedMesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e0473a', transparent: true, opacity: 0.85, depthWrite: false }), MAXGLOW);
  glowRings.count = 0;
  glowRings.renderOrder = 4;
  glowRings.frustumCulled = false;
  scene.add(glowRings);
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3();
  /** Del ops for these pieces (a wall's doors and windows, and what rides on top, go first), each once, yours only. */
  function groupDelOps(list) {
    const seen = new Set(), ops = [];
    for (const p of list) for (const op of delOps(p)) {
      if (seen.has(op.id) || !canEdit(world, pid, world.pieces.get(op.id))) continue;
      seen.add(op.id);
      ops.push(op);
    }
    return ops;
  }
  /** Clearing painted ground and floors: one op per layer, for these cell keys. */
  function cellClearOps(keys) {
    const ops = [];
    for (const l of ['f', 'g']) {
      const cells = keys.filter((k) => world.cells[l].get(k)).map((k) => [...k.split(',').map(Number), '']);
      if (cells.length) ops.push({ o: 'cells', layer: l, cells });
    }
    return ops;
  }
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  /** What the box takes: { pieces (shown), ops, n, tiles }. */
  function boxPick() {
    if (!box) return { pieces: [], ops: [], n: 0, tiles: 0 };
    const inside = (x, z) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
    const pieces = [];
    for (const p of world.pieces.values()) {
      if (!canEdit(world, pid, p)) continue;
      const lv = lvOf(p, world);
      if (boxAbove ? lv < level : lv !== level) continue;
      const at = PIECES[p.type].kind === 'opening' ? openingPose(world, p) : p;
      if (at && inside(at.x, at.z)) pieces.push(p);
    }
    const ops = groupDelOps(pieces);
    const n = ops.length;
    const keys = [];
    if (!level) // painted ground and floors are on the ground storey
      for (let ix = cellOf(box.x0); ix <= cellOf(box.x1); ix++)
        for (let iz = cellOf(box.z0); iz <= cellOf(box.z1); iz++) {
          const k = ck(ix, iz);
          if (inside(cellMid(ix), cellMid(iz)) && (world.cells.f.get(k) || world.cells.g.get(k)) && canPaint(world, pid, ix, iz)) keys.push(k);
        }
    ops.push(...cellClearOps(keys));
    return { pieces, ops, n, tiles: keys.length };
  }
  /** Sets the box (from two ground points, or null) and redraws it and its red glow. */
  function setBox(a, b) {
    box = a && b ? { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) } : null;
    showBox();
  }
  function showBox() {
    if (!box) { boxMesh.visible = false; glowRings.count = 0; ui.clearBar(null); return; }
    const y = levelY(level) + 0.09;
    boxMesh.visible = true;
    boxMesh.position.set((box.x0 + box.x1) / 2, y, (box.z0 + box.z1) / 2);
    boxMesh.scale.set(Math.max(0.05, box.x1 - box.x0), 1, Math.max(0.05, box.z1 - box.z0));
    const pick = boxPick();
    let i = 0;
    for (const p of pick.pieces) {
      if (i >= MAXGLOW || PIECES[p.type].kind === 'opening') continue;
      const r = radiusOf(p);
      m4.compose(v3.set(p.x, 0.1 + view.baseY(p), p.z), q4, s3.set(r, 1, r));
      glowRings.setMatrixAt(i++, m4);
    }
    glowRings.count = i;
    glowRings.instanceMatrix.needsUpdate = true;
    const parts = [];
    if (pick.n || !pick.tiles) parts.push(plural(pick.n, 'piece'));
    if (pick.tiles) parts.push(plural(pick.tiles, 'painted tile'));
    ui.clearBar({ text: parts.join(' · '), above: boxAbove, n: pick.ops.length });
  }
  function clearGo() {
    const pick = boxPick();
    if (!pick.ops.length) return;
    select(null);
    clearFloorSel();
    commit(pick.ops);
    const parts = [];
    if (pick.n) parts.push(plural(pick.n, 'piece'));
    if (pick.tiles) parts.push(plural(pick.tiles, 'painted tile'));
    setBox(null);
    ui.flash(`${parts.join(' and ')} removed`);
  }

  // ---------- Start my plot over: everything of yours on your plot and tiers (not shared edges, not the land) ----------
  function plotPick() {
    const mine = myPlot();
    const ours = (x, z) => { const zn = zoneAt(x, z); return !!zn && (zn.kind === 'plot' || zn.kind === 'tier') && zn.plot === mine; };
    const pieces = [...world.pieces.values()].filter((p) => p.owner === pid && PIECES[p.type].kind !== 'opening' && ours(p.x, p.z));
    const ops = groupDelOps(pieces);
    const n = ops.length;
    const keys = new Set();
    for (const l of ['f', 'g']) for (const k of world.cells[l].keys()) {
      const [ix, iz] = k.split(',').map(Number);
      if (ours(cellMid(ix), cellMid(iz)) && canPaint(world, pid, ix, iz)) keys.add(k);
    }
    ops.push(...cellClearOps([...keys]));
    return { ops, n, tiles: keys.size, name: `Plot ${mine?.slice(1)}` };
  }
  function startOver() {
    if (!myPlot()) return;
    const pick = plotPick();
    if (!pick.ops.length) return toast(`Nothing of yours to remove on ${pick.name}.`);
    const paint = pick.tiles ? ' and its painted ground' : '';
    ui.confirm('Start my plot over?', `This removes ${pick.n === 1 ? 'your 1 piece' : `all ${pick.n} of your pieces`} on ${pick.name}${paint}. You can undo it right after.`, 'Remove them all', () => {
      const now = plotPick(); // the world may have moved on while you read
      if (!now.ops.length) return;
      disarm();
      select(null);
      clearFloorSel();
      commit(now.ops);
      ui.flash(`${now.name} cleared`);
    });
  }

  // thumbnails: each piece drawn once by a small offscreen renderer
  const thumbs = new Map();
  const thumbKey = (it) => it.type || `wall:${it.mat || 'plaster'}`;
  let thumbR = null;
  function thumbOf(it) {
    if (it.type || it.tool === 'wall') return { img: thumbs.get(thumbKey(it)) || BLANK };
    if (it.mat) { const W = WALL_MATS[it.mat]; return { swatch: `background-image:url(${swatchURL(W.craft, W.color)})` }; }
    const look = it.code ? PAINTS[it.code].look : null;
    if (!look) return { swatch: 'background:repeating-linear-gradient(45deg,#eee 0 6px,#fff 6px 12px)' };
    if (look === 'water') return { swatch: 'background:linear-gradient(160deg,#7fb8c8,#3f7f95)' };
    const L = LOOKS[look];
    return { swatch: `background-image:url(${swatchURL(L.craft, L.color)})` };
  }
  function renderThumbs(list) {
    const todo = list.filter((it) => (it.type || it.tool === 'wall') && !thumbs.has(thumbKey(it)));
    if (!todo.length) return;
    if (!thumbR) {
      thumbR = { r: new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(28, 62 / 52, 0.1, 100) };
      thumbR.r.setSize(124, 104, false);
      thumbR.r.outputColorSpace = THREE.SRGBColorSpace;
      thumbR.r.toneMapping = THREE.NeutralToneMapping;
      thumbR.scene.add(new THREE.HemisphereLight('#fff6e8', '#8a7a66', 2.2));
      const sun = new THREE.DirectionalLight('#ffe2bf', 2.4);
      sun.position.set(3, 6, 4);
      thumbR.scene.add(sun);
    }
    for (const it of todo) {
      const type = it.type || 'wall';
      const p = { id: `thumb-${type}`, type, x: 0, z: 0, r: 0, color: PIECES[type].color, len: 2, mat: it.mat || 'plaster' };
      const g = drawPiece(p);
      thumbR.scene.add(g);
      const box = new THREE.Box3().setFromObject(g);
      const size = box.getSize(new THREE.Vector3()).length();
      const mid = box.getCenter(new THREE.Vector3());
      thumbR.cam.position.copy(mid).add(new THREE.Vector3(1, 0.85, 1.4).setLength(size * 1.9));
      thumbR.cam.lookAt(mid);
      thumbR.r.render(thumbR.scene, thumbR.cam);
      const url = thumbR.r.domElement.toDataURL();
      thumbs.set(thumbKey(it), url);
      ui.setThumb(itemKey(it), url);
      thumbR.scene.remove(g);
      g.traverse((o) => o.geometry?.dispose());
    }
  }

  // ---------- pointer → world ----------
  const camRight = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function aim(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    return ray;
  }
  function ground(e) {
    const p = new THREE.Vector3();
    plane.constant = -levelY(level); // you build on the storey you're on
    return aim(e).ray.intersectPlane(plane, p) ? p : null;
  }

  // ---------- previews (see-through ghosts) ----------
  const ghostRoot = new THREE.Group();
  scene.add(ghostRoot);
  const ghosts = []; // pool: { g, key }
  function ghostAt(i, key, make) {
    let gh = ghosts[i];
    if (!gh || gh.key !== key) {
      if (gh) { ghostRoot.remove(gh.g); gh.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
      const g = make();
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.depthWrite = false;
        o.castShadow = false;
      });
      ghostRoot.add(g);
      gh = ghosts[i] = { g, key };
    }
    gh.g.visible = true;
    return gh.g;
  }
  function ghostLook(g, ok) {
    const o = ok ? BUILD.previewOpacity : BUILD.blockedOpacity;
    g.traverse((m) => {
      if (!m.isMesh) return;
      const mt = m.material;
      mt.userData.c0 ||= mt.color.clone();
      mt.color.copy(mt.userData.c0);
      if (!ok) mt.color.lerp(RED, 0.75);
      mt.opacity = o;
    });
  }
  /** A word over a piece that won't drop where it is. */
  let whyTimer = 0;
  function showWhy(text, x, y, z, h = 1) {
    clearTimeout(whyTimer);
    if (!text) return ui.why(null);
    tmp.set(x, y + h + 0.4, z).project(camera);
    if (tmp.z > 1) return ui.why(null);
    ui.why(text, ((tmp.x + 1) / 2) * viewport.clientWidth, ((1 - tmp.y) / 2) * viewport.clientHeight);
  }
  const whyLater = () => { clearTimeout(whyTimer); whyTimer = setTimeout(() => ui.why(null), 1400); };
  function hideGhosts(from = 0) {
    for (let i = from; i < ghosts.length; i++) if (ghosts[i]) ghosts[i].g.visible = false;
    if (from === 0) { seatRing.visible = false; magnet.key = null; magnet.shown = false; }
  }

  // ---------- candidates: where a piece would go ----------
  const newId = () => `${(pid || 'x').slice(0, 4)}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  function stackHeight(type, x, z, skip, lv = level) {
    if (!PIECES[type].small) return 0;
    let y = 0;
    for (const p of world.pieces.values()) {
      const d = PIECES[p.type];
      if (!d.surface || p.id === skip || (p.lv || 0) !== (lv || 0)) continue;
      const [ux, uz] = axis(p.r);
      const lx = (x - p.x) * ux + (z - p.z) * uz, lz = (x - p.x) * -uz + (z - p.z) * ux;
      if (Math.abs(lx) <= d.size[0] / 2 && Math.abs(lz) <= d.size[1] / 2) y = Math.max(y, (p.y || 0) + d.surface);
    }
    return y;
  }
  // ---------- toppers: a tower top onto its tower, a water tower onto a flat roof, a lantern onto a low wall ----------
  const MAGNET = 0.9; // meters past a base's edge where a topper still snaps on
  const near = (a, b) => Math.abs(a.x - b.x) < 0.3 && Math.abs(a.z - b.z) < 0.3;
  /** How high a base's top is (m above where it stands), or 0 if nothing stands on it. */
  const topOf = (b) => { const d = PIECES[b.type]; return d.kind === 'wall' ? (WALL_MATS[b.mat]?.low ? wallHeight(b) : 0) : (d.top ?? d.surface ?? 0) * (b.s || 1); };
  /**
   * Where a topper (PIECES[type].on) would sit if dropped near (x, z) while you build on `lv`:
   * { x, z, y, lv, r?, key, ring, ringY, up? }, { why } when its base is covered, or null (the ground).
   * It takes its base's storey, so it shows and hides with it; a roof's toppers go on the storey above.
   */
  function seatOn(type, x, z, skip, lv = level) {
    const def = PIECES[type];
    if (!def.on) return null;
    let best = null, why = null;
    for (const b of world.pieces.values()) {
      if (b.id === skip) continue;
      const bd = PIECES[b.type], blv = b.lv || 0;
      if (blv > lv || blv < lv - 1 || bd.kind === 'opening') continue;
      const isLow = bd.kind === 'wall' && WALL_MATS[b.mat]?.low;
      if (!def.on.includes(b.type) && !(isLow && def.on.includes('lowWall'))) continue;
      const top = (b.y || 0) + topOf(b);
      let s;
      if (bd.kind === 'wall') {
        const [ux, uz] = axis(b.r), lim = b.len / 2 - 0.35;
        if (lim < 0) continue;
        const t = Math.max(-lim, Math.min(lim, snap((x - b.x) * ux + (z - b.z) * uz, BUILD.grid / 2)));
        const sx = b.x + ux * t, sz = b.z + uz * t;
        const d = Math.abs((x - b.x) * -uz + (z - b.z) * ux) + Math.max(0, Math.abs((x - b.x) * ux + (z - b.z) * uz) - lim);
        if (d > 0.7) continue;
        // a wall stands on the storey itself, a piece on the floor over it: take the floor back off
        const floor = blv ? BUILD.floorTop : world.cells.f.has(ck(cellOf(sx), cellOf(sz))) ? BUILD.floorTop : 0;
        s = { x: sx, z: sz, y: Math.max(0.01, top - floor), lv: blv, r: b.r, d, key: `${b.id}:${t}`, ring: 0.45 };
      } else {
        const rad = (Math.max(bd.size[0], bd.size[1]) * (b.s || 1)) / 2, d = Math.hypot(x - b.x, z - b.z);
        if (d > rad + MAGNET) continue;
        // something already up there: a topper goes onto that instead (if it can), never into it
        if ([...world.pieces.values()].some((q) => q.id !== skip && q.id !== b.id && (q.lv || 0) === blv && Math.abs((q.y || 0) - top) < 0.05 && near(q, b))) continue;
        // the tower goes on up a storey: its top is up there
        const upOf = (lv) => [...world.pieces.values()].find((q) => q.id !== skip && q.type === b.type && (q.lv || 0) === lv + 1 && near(q, b));
        if (upOf(blv)) {
          let topLv = blv + 1;
          while (upOf(topLv)) topLv++;
          if (!why || d < why.d) why = { d, why: `the tower goes up to ${levelName(topLv)}: top it there` };
          continue;
        }
        s = { x: b.x, z: b.z, y: top, lv: blv, d, key: b.id, ring: rad + 0.08 };
      }
      s.ringY = bd.kind === 'wall' ? levelY(blv) + top : levelY(blv) + (blv ? BUILD.floorTop : view.baseY(b) - (b.y || 0)) + top;
      if (!best || s.d < best.d) best = s;
    }
    // a flat roof: the topper stands on it, a storey up (the roof of the storey you're on lifts you up there)
    if (!best && def.on.includes('roof')) {
      const k = ck(cellOf(x), cellOf(z));
      for (const rm of view.rooms) {
        if (!rm.roofed || (rm.style !== 'flat' && rm.style !== 'castle') || rm.lv < lv - 1 || rm.lv > lv || !rm.cells.has(k)) continue;
        const sx = snap(x), sz = snap(z);
        if (rm.lv + 1 < LEVELS.max) best = { x: sx, z: sz, y: 0, lv: rm.lv + 1, d: 0, key: `roof:${rm.key}`, up: rm.lv === lv };
        else best = { x: sx, z: sz, y: BUILD.wall.height + 0.06 - BUILD.floorTop, lv: rm.lv, d: 0, key: `roof:${rm.key}` }; // the very top storey: on its roof, no storey above
        break;
      }
    }
    return best || why;
  }
  let seated = null; // the seat the last candidate found (for the ghost and the drop)
  function objectCandidate(type, hit, free, base = {}) {
    const x = free ? hit.x : snap(hit.x), z = free ? hit.z : snap(hit.z);
    const p = { color: PIECES[type].color, ...base, id: base.id || newId(), type, owner: pid, x, z, r: base.r ?? rot, lv: base.id ? base.lv : level };
    const s = seatOn(type, hit.x, hit.z, p.id);
    seated = s?.why ? s : s || null;
    if (s && !s.why) {
      Object.assign(p, { x: s.x, z: s.z, lv: s.lv });
      if (s.r !== undefined) p.r = s.r;
      if (s.y) p.y = s.y; else delete p.y;
    } else {
      const y = stackHeight(type, x, z, p.id, p.lv);
      if (y) p.y = y; else delete p.y;
    }
    if (!p.lv) delete p.lv;
    return p;
  }
  /** What stands on a piece (a tower's top and the turret on that, a lamp on a table): it moves and goes with it. */
  function ridersOf(b, out = []) {
    const top = (b.y || 0) + topOf(b);
    if (!topOf(b) || PIECES[b.type].kind === 'wall') return out;
    const d = PIECES[b.type], [ux, uz] = axis(b.r), s = b.s || 1;
    for (const q of world.pieces.values()) {
      if (q.id === b.id || out.includes(q) || (q.lv || 0) !== (b.lv || 0) || !q.y || Math.abs(q.y - top) > 0.05) continue;
      const lx = (q.x - b.x) * ux + (q.z - b.z) * uz, lz = (q.x - b.x) * -uz + (q.z - b.z) * ux;
      if (Math.abs(lx) > (d.size[0] * s) / 2 + 0.01 || Math.abs(lz) > (d.size[1] * s) / 2 + 0.01) continue;
      out.push(q);
      ridersOf(q, out);
    }
    return out;
  }
  /** The nearest wall you can cut into, and where along it. */
  function openingCandidate(type, hit, base = {}) {
    let best = null;
    const lv = base.wall ? lvOf(world.pieces.get(base.wall)) : level;
    for (const w of world.pieces.values()) {
      if (PIECES[w.type].kind !== 'wall' || (w.lv || 0) !== lv || !canEdit(world, pid, w)) continue;
      const [ax, az, bx, bz] = wallEnds(w);
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      const u = Math.max(0, Math.min(1, ((hit.x - ax) * dx + (hit.z - az) * dz) / L2));
      const d = Math.hypot(ax + dx * u - hit.x, az + dz * u - hit.z);
      if (d < BUILD.openingSnap && (!best || d < best.d)) best = { w, d, t: (u - 0.5) * w.len };
    }
    if (!best) return null;
    const half = PIECES[type].size[0] / 2, lim = best.w.len / 2 - half - 0.04;
    if (lim < 0) return null;
    let t = Math.max(-lim, Math.min(lim, snap(best.t, BUILD.grid / 2)));
    const p = { color: PIECES[type].color, ...base, id: base.id || newId(), type, owner: pid, wall: best.w.id, t, x: 0, z: 0, r: 0 };
    if (!openingFits(world, best.w, p)) {
      // slide to the nearest free spot on the same wall
      let found = null;
      for (let k = 1; k < 40 && !found; k++) for (const s of [1, -1]) {
        const tt = t + s * k * (BUILD.grid / 2);
        if (Math.abs(tt) > lim) continue;
        if (openingFits(world, best.w, { ...p, t: tt })) { found = tt; break; }
      }
      if (found === null) return { p, ok: false };
      p.t = found;
    }
    return { p, ok: true };
  }
  function showPieceGhost(p, ok) {
    const def = PIECES[p.type];
    const g = ghostAt(0, `${p.type}|${p.color}|${p.len || ''}|${p.mat || ''}`, () => {
      const holder = new THREE.Group();
      holder.add(drawPiece(p));
      return holder;
    });
    if (def.kind === 'opening') {
      const pose = openingPose(world, p);
      if (!pose) { g.visible = false; return; }
      g.position.set(pose.x, levelY(lvOf(p, world)), pose.z);
      g.rotation.y = pose.r;
    } else {
      const s = seated && !seated.why ? seated : null;
      const y = view.baseY(p) + 0.04;
      if (s && s.key !== magnet.key) { magnet.from.copy(g.visible && magnet.shown ? g.position : tmp.set(p.x, y + 0.6, p.z)); magnet.t = 0; }
      magnet.key = s ? s.key : null;
      magnet.to.set(p.x, y, p.z);
      magnet.g = g;
      if (!s || magnet.t >= 1) g.position.copy(magnet.to);
      g.rotation.y = p.r;
      // a soft ring on what it snaps onto
      seatRing.visible = !!(s && s.ring && ok);
      if (seatRing.visible) { seatRing.position.set(s.x, s.ringY + 0.03, s.z); seatRing.scale.setScalar(s.ring); }
    }
    magnet.shown = true;
    ghostLook(g, ok);
    hideGhosts(1);
  }
  // the magnet: a topper's ghost hops onto its base with a little overshoot
  const magnet = { key: null, t: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), g: null, shown: false };
  const seatRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffe7a8', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  seatRing.rotation.x = -Math.PI / 2;
  seatRing.renderOrder = 3;
  seatRing.visible = false;
  scene.add(seatRing);
  function stepMagnet(dt, t) {
    if (seatRing.visible) seatRing.material.opacity = 0.55 + Math.sin(t * 6) * 0.25;
    const g = magnet.g;
    if (!g || magnet.t >= 1 || !magnet.key) return;
    magnet.t = Math.min(1, magnet.t + dt / 0.16);
    const k = magnet.t, back = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // ease out with a small overshoot
    g.position.lerpVectors(magnet.from, magnet.to, back);
    g.scale.setScalar(1 + Math.sin(Math.PI * k) * 0.07);
    if (k >= 1) g.scale.setScalar(1);
  }

  // ---------- gestures ----------
  let gesture = null;
  const pointers = new Set();
  function previewPlace(e) {
    const hit = ground(e);
    if (!hit || !tool || tool.tool !== 'place') return null;
    const def = PIECES[tool.type];
    if (def.kind === 'opening') {
      const c = openingCandidate(tool.type, hit);
      if (!c) { ghostAt(0, `none`, () => new THREE.Group()); hideGhosts(); showWhy('drop it onto your wall', hit.x, 0, hit.z, 0.6); return null; }
      showPieceGhost(c.p, c.ok);
      if (c.ok) ui.why(null);
      else { const pose = openingPose(world, c.p); if (pose) showWhy('no room on this wall', pose.x, 0, pose.z, def.height); }
      return c.ok ? c.p : null;
    }
    const p = objectCandidate(tool.type, hit, e.altKey);
    const covered = seated?.why;
    const ok = !covered && canPlace(world, pid, p);
    showPieceGhost(p, ok);
    if (ok) ui.why(null);
    else showWhy(covered || land.whyNot(p), p.x, view.baseY(p), p.z, Math.min(def.height, 2.4));
    return ok ? p : null;
  }

  // walls: drawn like a pen; a turn starts a new wall at the corner
  function wallFromRun(a, d, n) {
    const step = d % 2 ? BUILD.grid * Math.SQRT2 : BUILD.grid;
    const r = d * STEP, [ux, uz] = axis(r), len = n * step;
    const w = { id: newId(), type: 'wall', owner: pid, x: a[0] + (ux * len) / 2, z: a[1] + (uz * len) / 2, r, len, mat: wallMat, color: PIECES.wall.color };
    if (level) w.lv = level;
    return w;
  }
  function runTo(a, p) {
    const dx = p.x - a[0], dz = p.z - a[1];
    const d = ((Math.round(Math.atan2(-dz, dx) / STEP) % 8) + 8) % 8;
    const [ux, uz] = axis(d * STEP);
    const step = d % 2 ? BUILD.grid * Math.SQRT2 : BUILD.grid;
    const n = Math.max(0, Math.round((dx * ux + dz * uz) / step));
    return { d, n };
  }
  function endOf(a, d, n) {
    const step = d % 2 ? BUILD.grid * Math.SQRT2 : BUILD.grid, [ux, uz] = axis(d * STEP);
    return [snap(a[0] + ux * n * step, BUILD.grid / 2), snap(a[1] + uz * n * step, BUILD.grid / 2)];
  }
  function updateWallGesture(hit) {
    const g = gesture;
    let run = runTo(g.a, hit);
    if (g.cur.n > 0 && run.d !== g.cur.d) {
      // turned: if we're clearly off the current line, close it and start a new wall at its end
      const [ux, uz] = axis(g.cur.d * STEP);
      const off = Math.abs((hit.x - g.a[0]) * -uz + (hit.z - g.a[1]) * ux);
      if (off > 0.7) {
        g.done.push({ a: g.a, ...g.cur });
        g.a = endOf(g.a, g.cur.d, g.cur.n);
        run = runTo(g.a, hit);
      } else {
        const step = g.cur.d % 2 ? BUILD.grid * Math.SQRT2 : BUILD.grid;
        run = { d: g.cur.d, n: Math.max(0, Math.round(((hit.x - g.a[0]) * ux + (hit.z - g.a[1]) * uz) / step)) };
      }
    }
    g.cur = run;
    drawWallGhosts();
  }
  function wallsOfGesture() {
    const g = gesture;
    return [...g.done, { a: g.a, ...g.cur }].filter((s) => s.n > 0).map((s) => wallFromRun(s.a, s.d, s.n));
  }
  function drawWallGhosts() {
    const walls = wallsOfGesture();
    let why = '';
    walls.forEach((w, i) => {
      const gh = ghostAt(i, `wall|${w.len.toFixed(3)}|${w.mat}`, () => { const h = new THREE.Group(); h.add(drawPiece(w)); return h; });
      gh.position.set(w.x, 0.02 + levelY(level), w.z);
      gh.rotation.y = w.r;
      const ok = canPlace(world, pid, w);
      ghostLook(gh, ok);
      if (!ok && !why) why = land.whyNot(w);
    });
    // the pen tip
    const tip = ghostAt(walls.length, 'tip', () => {
      const h = new THREE.Group();
      h.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, BUILD.wall.height, 12), new THREE.MeshBasicMaterial({ color: '#fff8ea' })));
      h.children[0].position.y = BUILD.wall.height / 2;
      return h;
    });
    const e = endOf(gesture.a, gesture.cur.d, gesture.cur.n);
    tip.position.set(e[0], levelY(level), e[1]);
    ghostLook(tip, true);
    if (why) showWhy(why, e[0], 0, e[1], BUILD.wall.height); else ui.why(null);
    hideGhosts(walls.length + 1);
  }
  const sameWall = (a, b) => (a.lv || 0) === (b.lv || 0) && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01 && Math.abs(a.len - b.len) < 0.01 && Math.abs(Math.sin(a.r - b.r)) < 0.01;

  // paint: brush cells as you drag; one stroke is one undo
  function brush(hit, last) {
    const g = gesture;
    const layer = g.layer, code = g.code;
    const m = world.cells[layer];
    const pts = [];
    if (last) {
      const n = Math.ceil(Math.hypot(hit.x - last.x, hit.z - last.z) / 0.25);
      for (let i = 1; i <= n; i++) pts.push([last.x + ((hit.x - last.x) * i) / n, last.z + ((hit.z - last.z) * i) / n]);
    } else pts.push([hit.x, hit.z]);
    const changes = [];
    const R = BUILD.brush;
    for (const [x, z] of pts) {
      for (let ix = cellOf(x - R); ix <= cellOf(x + R); ix++)
        for (let iz = cellOf(z - R); iz <= cellOf(z + R); iz++) {
          if (Math.hypot(cellMid(ix) - x, cellMid(iz) - z) > R) continue;
          const k = ck(ix, iz);
          if ((m.get(k) || '') === code || !canPaint(world, pid, ix, iz)) continue;
          if (!g.old.has(k)) g.old.set(k, m.get(k) || '');
          changes.push([ix, iz, code]);
          g.cells.set(k, [ix, iz, code]);
        }
    }
    if (changes.length) {
      const op = { o: 'cells', layer, cells: changes };
      applyOp(world, op);
      view.changed(op);
    }
  }
  function finishPaint() {
    const g = gesture;
    let cells = [...g.cells.values()];
    // a tap with a floor inside a closed room floors the whole room
    if (g.layer === 'f' && !g.moved) {
      const [ix, iz] = [cellOf(g.start.x), cellOf(g.start.z)];
      const room = roomAt(world, ix, iz);
      if (room) {
        const m = world.cells.f;
        const extra = [];
        for (const k of room) {
          const [a, b] = k.split(',').map(Number);
          if ((m.get(k) || '') === g.code || !canPaint(world, pid, a, b)) continue;
          if (!g.old.has(k)) g.old.set(k, m.get(k) || '');
          extra.push([a, b, g.code]);
          g.cells.set(k, [a, b, g.code]);
        }
        if (extra.length) { const op = { o: 'cells', layer: 'f', cells: extra }; applyOp(world, op); view.changed(op); }
        cells = [...g.cells.values()];
      }
    }
    if (!cells.length) return;
    const op = { o: 'cells', layer: g.layer, cells };
    net.send({ t: 'ops', ops: [op] });
    record([op], [{ o: 'cells', layer: g.layer, cells: cells.map(([a, b]) => [a, b, g.old.get(ck(a, b))]) }]);
  }

  function wallUnder(e) {
    const h = view.pick(aim(e));
    const p = h && world.pieces.get(h.id);
    if (!p) return null;
    const w = PIECES[p.type].kind === 'opening' ? world.pieces.get(p.wall) : p;
    return w && PIECES[w.type].kind === 'wall' && canEdit(world, pid, w) ? w : null;
  }

  function onDown(e) {
    if (!active || !ready) return;
    pointers.add(e.pointerId);
    const take = () => { e.stopPropagation(); e.preventDefault(); };
    if (cam.down(e)) { cancelGesture(); ui.why(null); return; } // two fingers: pan, pinch and turn
    if (pointers.size > 1) return;
    if (e.button === 2) { take(); cam.grab(e, 'orbit'); return; } // right-drag turns
    if (e.button === 1 || cam.spaceHeld) { take(); cam.grab(e, 'pan'); return; } // middle-drag or Space + drag pans
    const hit = ground(e);
    if (!hit) return;
    if (tool) {
      take();
      if (tool.tool === 'clear') {
        gesture = { kind: 'box', a: hit, sx: e.clientX, sy: e.clientY, moved: false };
      } else if (tool.tool === 'erase') {
        gesture = { kind: 'erase', ops: [], inv: [], old: { f: new Map(), g: new Map() }, last: null, n: 0, label: '' };
        eraseAt(e, hit);
      } else if (tool.tool === 'place') { gesture = { kind: 'place' }; previewPlace(e); }
      else if (tool.tool === 'wall') {
        const a = [snap(hit.x), snap(hit.z)];
        gesture = { kind: 'wall', a, cur: { d: 0, n: 0 }, done: [] };
        drawWallGhosts();
      } else if (tool.tool === 'paint') {
        const layer = tool.layer || PAINTS[tool.code].layer;
        if (level) { toast(layer === 'f' ? 'Upstairs, a room gets its floor by itself once walls close it in.' : 'Paint the ground from the Ground storey.'); gesture = null; return; }
        gesture = { kind: 'paint', layer, code: tool.code, cells: new Map(), old: new Map(), start: hit, last: hit, moved: false, sx: e.clientX, sy: e.clientY };
        brush(hit);
      } else if (tool.tool === 'wallpaint') {
        gesture = { kind: 'wallpaint', ops: [], inv: [], seen: new Set() };
        paintWall(e);
      }
      return;
    }
    // nothing armed: grab the rotate ring, or a piece of yours, else the camera pans
    if (selected && ringHit(e)) { take(); gesture = { kind: 'rotate', id: selected, orig: world.pieces.get(selected) }; return; }
    const h = view.pick(aim(e));
    const p = h && world.pieces.get(h.id);
    if (p && canEdit(world, pid, p)) {
      take();
      clearFloorSel();
      select(p.id);
      gesture = { kind: 'move', id: p.id, orig: p, riders: ridersOf(p), start: hit, sx: e.clientX, sy: e.clientY, moved: false };
      return;
    }
    // empty ground: drag to look around, tap to pick a floor or painted ground
    take();
    gesture = { kind: 'tap', sx: e.clientX, sy: e.clientY, t: performance.now() };
    cam.grab(e, 'pan');
  }

  function onMove(e) {
    if (!active) return;
    if (!gesture) {
      if (cam.busy) return;
      if (tool?.tool === 'place' && e.pointerType === 'mouse' && e.target === renderer.domElement) { lastHover = e; previewPlace(e); }
      else if ((!tool || tool.tool === 'erase') && e.pointerType === 'mouse' && e.target === renderer.domElement) hover(e);
      return;
    }
    const hit = ground(e);
    if (!hit) return;
    const g = gesture;
    if (g.kind === 'place') previewPlace(e);
    else if (g.kind === 'wall') updateWallGesture(hit);
    else if (g.kind === 'paint') {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 6) g.moved = true;
      brush(hit, g.last);
      g.last = hit;
    } else if (g.kind === 'wallpaint') paintWall(e);
    else if (g.kind === 'erase') eraseAt(e, hit);
    else if (g.kind === 'box') {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 8) g.moved = true;
      if (g.moved) setBox(g.a, hit);
    } else if (g.kind === 'move') moveDrag(e, hit);
    else if (g.kind === 'rotate') rotateDrag(hit, e.altKey);
  }

  function onUp(e) {
    pointers.delete(e.pointerId);
    const g = gesture;
    if (!g) return;
    gesture = null;
    if (g.kind === 'place') {
      const p = previewPlace(e);
      const up = p && seated?.up; // onto the roof of the storey you're on: you go up there with it
      if (p) { commit([{ o: 'put', p }], { bounce: true }); }
      if (up) { setLevel(p.lv); toast(`Up on the roof · ${levelName(p.lv)}`); }
      if (e.pointerType !== 'mouse') { hideGhosts(); whyLater(); }
      else previewPlace(e);
    } else if (g.kind === 'erase') finishErase(g);
    else if (g.kind === 'box') { if (!g.moved) setBox(null); } // a tap lets go of the box
    else if (g.kind === 'wall') {
      gesture = g;
      const walls = wallsOfGesture().filter((w) => canPlace(world, pid, w) && ![...world.pieces.values()].some((o) => o.type === 'wall' && sameWall(o, w)));
      gesture = null;
      hideGhosts();
      whyLater();
      commit(walls.map((p) => ({ o: 'put', p })), { bounce: true });
    } else if (g.kind === 'paint') { gesture = g; finishPaint(); gesture = null; }
    else if (g.kind === 'wallpaint') { if (g.ops.length) { net.send({ t: 'ops', ops: g.ops }); record(g.ops, g.inv.reverse()); } }
    else if (g.kind === 'move') finishMove(g);
    else if (g.kind === 'rotate') finishRotate(g);
    else if (g.kind === 'tap') {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 8 && performance.now() - g.t < 500) tapEmpty(e);
    }
  }
  function cancelGesture() {
    const g = gesture;
    gesture = null;
    if (!g) return;
    if (g.kind === 'move' || g.kind === 'rotate') {
      for (const q of [g.orig, ...(g.riders || [])]) { const op = { o: 'put', p: q }; applyOp(world, op); view.changed(op); }
      ui.showBin(false);
    }
    if (g.kind === 'erase') {
      for (const op of g.inv) { applyOp(world, op); view.changed(op); }
      for (const l of ['f', 'g']) if (g.old[l].size) { const op = { o: 'cells', layer: l, cells: [...g.old[l]].map(([k, v]) => [...k.split(',').map(Number), v]) }; applyOp(world, op); view.changed(op); }
    }
    if (g.kind === 'paint') {
      const back = [...g.old].map(([k, v]) => { const [a, b] = k.split(',').map(Number); return [a, b, v]; });
      const op = { o: 'cells', layer: g.layer, cells: back };
      applyOp(world, op);
      view.changed(op);
    }
    if (g.kind === 'wallpaint') for (const op of g.inv) { applyOp(world, op); view.changed(op); }
    hideGhosts();
  }

  // ---------- the eraser: tap or brush; pieces poof, then floors, then painted ground ----------
  function delOps(p) {
    const ops = PIECES[p.type].kind === 'wall' ? openingsOf(world, p.id).map((o) => ({ o: 'del', id: o.id })) : ridersOf(p).map((q) => ({ o: 'del', id: q.id }));
    ops.push({ o: 'del', id: p.id });
    return ops;
  }
  function eraseAt(e, hit) {
    const g = gesture;
    const h = view.pick(aim(e));
    const p = h && world.pieces.get(h.id);
    if (p && canEdit(world, pid, p)) {
      if (selected === p.id) select(null);
      for (const op of delOps(p)) {
        g.inv.unshift(...inverseOf(world, op));
        poof.piece(view.detach(op.id));
        applyOp(world, op);
        view.changed(op);
        g.ops.push(op);
      }
      g.n++;
      g.label = PIECES[p.type].label;
      g.last = null;
      return;
    }
    // brush the ground: a floor first, else painted ground (only from the ground storey)
    if (level) return;
    const pts = [];
    if (g.last) {
      const n = Math.ceil(Math.hypot(hit.x - g.last.x, hit.z - g.last.z) / 0.25);
      for (let i = 1; i <= n; i++) pts.push([g.last.x + ((hit.x - g.last.x) * i) / n, g.last.z + ((hit.z - g.last.z) * i) / n]);
    } else pts.push([hit.x, hit.z]);
    g.last = hit;
    const changes = { f: [], g: [] }, R = BUILD.brush;
    for (const [x, z] of pts)
      for (let ix = cellOf(x - R); ix <= cellOf(x + R); ix++)
        for (let iz = cellOf(z - R); iz <= cellOf(z + R); iz++) {
          if (Math.hypot(cellMid(ix) - x, cellMid(iz) - z) > R || !canPaint(world, pid, ix, iz)) continue;
          const k = ck(ix, iz);
          const l = world.cells.f.get(k) ? 'f' : world.cells.g.get(k) ? 'g' : null;
          if (!l) continue;
          if (!g.old[l].has(k)) g.old[l].set(k, world.cells[l].get(k));
          changes[l].push([ix, iz, '']);
        }
    for (const l of ['f', 'g']) if (changes[l].length) {
      const op = { o: 'cells', layer: l, cells: changes[l] };
      applyOp(world, op);
      view.changed(op);
      if (!g.label) g.label = l === 'f' ? 'Floor' : 'Paint';
    }
  }
  function finishErase(g) {
    const ops = [...g.ops], inv = [];
    for (const l of ['f', 'g']) if (g.old[l].size) {
      const keys = [...g.old[l].keys()].map((k) => k.split(',').map(Number));
      ops.push({ o: 'cells', layer: l, cells: keys.map(([a, b]) => [a, b, '']) });
      inv.push({ o: 'cells', layer: l, cells: keys.map(([a, b]) => [a, b, g.old[l].get(ck(a, b))]) });
    }
    if (!ops.length) return;
    inv.push(...g.inv);
    net.send({ t: 'ops', ops });
    record(ops, inv);
    ui.flash(g.n > 1 ? `${g.n} things removed` : `${g.label || 'It'} removed`);
  }

  function paintWall(e) {
    const w = wallUnder(e);
    const g = gesture;
    if (!w || g.seen.has(w.id) || w.mat === tool.mat) return;
    g.seen.add(w.id);
    const op = { o: 'put', p: { ...w, mat: tool.mat } };
    g.inv.push(...inverseOf(world, op));
    g.ops.push(op);
    applyOp(world, op);
    view.changed(op);
  }

  // ---------- picking, moving, turning what you placed ----------
  function select(id) {
    selected = id;
    view.lift(id);
    if (!id) { ui.hideRow(); ui.placeDel(null); ring.visible = false; return; }
    showRow();
  }
  function showRow() {
    const p = world.pieces.get(selected);
    if (!p) return;
    const def = PIECES[p.type];
    const parts = [];
    parts.push(BUILD.colors.map((c) => ({ color: c, on: (p.color || def.color) === c, act: () => change({ color: c }) })));
    if (def.kind === 'wall') parts.push(Object.entries(WALL_MATS).map(([k, v]) => ({ label: v.label, on: p.mat === k, act: () => change({ mat: k }) })));
    const actions = [];
    if (def.picks) actions.push({ label: 'Pick experiences', act: () => choosePicks(p, (picks) => { if (world.pieces.get(p.id)) { select(p.id); change({ picks }); } }) });
    if (def.kind !== 'opening') actions.push({ label: '⟲', act: () => turnSelected(-1) }, { label: '⟳', act: () => turnSelected(1) });
    actions.push({ label: 'Copy', act: copySelected }); // removing has its own round button beside the piece
    parts.push(actions);
    ui.showRow(parts);
  }
  function change(fields) {
    const p = world.pieces.get(selected);
    if (!p) return;
    commit([{ o: 'put', p: { ...p, ...fields } }]);
    showRow();
  }
  function turnSelected(dir) {
    const p = world.pieces.get(selected);
    if (!p || PIECES[p.type].kind === 'opening') return;
    const next = { ...p, r: snapAngle(p.r - dir * STEP) };
    const y = stackHeight(p.type, p.x, p.z, p.id, p.lv);
    if (y) next.y = y;
    if (canPlace(world, pid, next)) commit([{ o: 'put', p: next }]);
  }
  const snapAngle = (r) => Math.round(r / STEP) * STEP;
  function removeSelected() {
    if (floorSel) return removeFloorSel();
    const p = world.pieces.get(selected);
    if (!p) return;
    select(null);
    commit(delOps(p));
    ui.flash(`${PIECES[p.type].label} removed`);
  }
  function copySelected() {
    const p = world.pieces.get(selected);
    if (!p) return;
    const def = PIECES[p.type];
    let copy = null;
    if (def.kind === 'opening') {
      const w = world.pieces.get(p.wall);
      for (let k = 1; k < 40 && !copy; k++) for (const s of [1, -1]) {
        const c = { ...p, id: newId(), owner: pid, t: p.t + s * k * (BUILD.grid / 2) };
        if (openingFits(world, w, c)) { copy = c; break; }
      }
    } else {
      const [ux, uz] = axis(p.r);
      const w = def.kind === 'wall' ? 1 : Math.max(def.size[0], BUILD.grid * 2), d = def.kind === 'wall' ? 1 : Math.max(def.size[1], BUILD.grid * 2);
      const tries = def.kind === 'wall' ? [[0, 1], [0, -1], [0, 2], [0, -2]] : [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2]];
      for (const [a, b] of tries) {
        const dx = ux * a * w - uz * b * d, dz = uz * a * w + ux * b * d;
        const c = { ...p, id: newId(), owner: pid, x: snap(p.x + dx), z: snap(p.z + dz) };
        const y = stackHeight(c.type, c.x, c.z, c.id, c.lv);
        if (y) c.y = y; else delete c.y;
        if (canPlace(world, pid, c)) { copy = c; break; }
      }
    }
    if (!copy) return;
    const ops = [{ o: 'put', p: copy }];
    if (def.kind === 'wall') for (const o of openingsOf(world, p.id)) ops.push({ o: 'put', p: { ...o, id: newId(), owner: pid, wall: copy.id } });
    commit(ops, { bounce: true });
    select(copy.id);
  }

  function moveDrag(e, hit) {
    const g = gesture;
    if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return;
    if (!g.moved) { ui.showBin(true); ui.placeDel(null); ui.hideRow(); }
    g.moved = true;
    g.hot = ui.binHot(e.clientX, e.clientY);
    if (g.hot) return; // over the bin: the piece waits where it was
    const o = g.orig, def = PIECES[o.type];
    let next;
    if (def.kind === 'opening') {
      const c = openingCandidate(o.type, hit, o);
      if (!c?.ok) return;
      next = c.p;
    } else if (def.kind === 'wall') {
      const [ax, az] = wallEnds(o);
      const nx = e.altKey ? ax + hit.x - g.start.x : snap(ax + hit.x - g.start.x), nz = e.altKey ? az + hit.z - g.start.z : snap(az + hit.z - g.start.z);
      next = { ...o, x: o.x + nx - ax, z: o.z + nz - az };
    } else {
      next = objectCandidate(o.type, { x: o.x + hit.x - g.start.x, z: o.z + hit.z - g.start.z }, e.altKey, o);
    }
    if (!canPlace(world, pid, next) || (def.kind !== 'opening' && def.kind !== 'wall' && seated?.why)) return; // it simply won't go there
    const op = { o: 'put', p: next };
    const before = world.pieces.get(o.id);
    applyOp(world, op);
    view.changed(op, before);
    // what stands on it comes along (up or down with it too)
    const dy = (next.y || 0) - (o.y || 0), dl = (next.lv || 0) - (o.lv || 0);
    for (const q of g.riders || []) {
      const r = { ...q, x: q.x + next.x - o.x, z: q.z + next.z - o.z, y: (q.y || 0) + dy };
      if (dl) r.lv = (q.lv || 0) + dl;
      if (!r.lv) delete r.lv;
      const rop = { o: 'put', p: r };
      applyOp(world, rop);
      view.changed(rop);
    }
  }
  function finishMove(g) {
    ui.showBin(false);
    if (g.moved && !g.hot && selected === g.id) showRow();
    const now = world.pieces.get(g.id);
    if (!g.moved || !now) return;
    if (g.hot) { // dropped in the bin
      const back = { o: 'put', p: g.orig };
      applyOp(world, back);
      view.changed(back, now);
      for (const q of g.riders || []) { const op = { o: 'put', p: q }; applyOp(world, op); view.changed(op); }
      select(null);
      commit(delOps(g.orig));
      ui.flash(`${PIECES[g.orig.type].label} removed`);
      return;
    }
    if (now.x === g.orig.x && now.z === g.orig.z && now.t === g.orig.t && now.wall === g.orig.wall && (now.lv || 0) === (g.orig.lv || 0)) return;
    const ops = [{ o: 'put', p: now }], inv = [{ o: 'put', p: g.orig }];
    for (const q of g.riders || []) { const r = world.pieces.get(q.id); if (r) { ops.push({ o: 'put', p: r }); inv.push({ o: 'put', p: q }); } }
    net.send({ t: 'ops', ops });
    record(ops, inv);
    view.bounce(g.id);
  }

  // the rotate ring
  const ring = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.85, depthWrite: false });
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 64), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: '#245e50' }));
  const knobHit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  knob.add(knobHit);
  ring.add(ringMesh, knob);
  ring.visible = false;
  ring.renderOrder = 3;
  scene.add(ring);
  const hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.5, depthWrite: false }));
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.visible = false;
  scene.add(hoverRing);
  const radiusOf = (p) => {
    const d = PIECES[p.type];
    if (d.kind === 'wall') return p.len / 2 + 0.35;
    return (Math.hypot(d.size[0], d.size[1]) * (p.s || 1)) / 2 + 0.35;
  };
  function ringHit(e) {
    if (!ring.visible) return false;
    return aim(e).intersectObject(knobHit, false).length > 0;
  }
  function rotateDrag(hit, free) {
    const g = gesture, o = g.orig;
    const a = Math.atan2(-(hit.z - o.z), hit.x - o.x); // the knob sits on the piece's +x side
    const r = free ? a : snapAngle(a);
    const next = { ...world.pieces.get(o.id), r };
    if (!canPlace(world, pid, next)) return;
    const op = { o: 'put', p: next };
    applyOp(world, op);
    view.changed(op);
  }
  function finishRotate(g) {
    const now = world.pieces.get(g.id);
    if (!now || now.r === g.orig.r) return;
    net.send({ t: 'ops', ops: [{ o: 'put', p: now }] });
    record([{ o: 'put', p: now }], [{ o: 'put', p: g.orig }]);
  }
  function hover(e) {
    const h = view.pick(aim(e));
    const p = h && world.pieces.get(h.id);
    const erasing = tool?.tool === 'erase';
    if (p && canEdit(world, pid, p) && p.id !== selected && (erasing || PIECES[p.type].kind !== 'opening')) {
      const q = PIECES[p.type].kind === 'opening' ? world.pieces.get(p.wall) : p;
      hoverRing.visible = true;
      hoverRing.material.color.set(erasing ? '#e0473a' : '#fff8ea');
      hoverRing.material.opacity = erasing ? 0.9 : 0.5;
      hoverRing.position.set(q.x, 0.07 + view.baseY(q), q.z);
      hoverRing.scale.setScalar(radiusOf(q));
      renderer.domElement.style.cursor = erasing ? 'crosshair' : 'grab';
    } else {
      hoverRing.visible = false;
      renderer.domElement.style.cursor = '';
    }
  }

  // floors and painted ground: tap one to pick all of it, then swap what it is or remove it
  let floorMesh = null;
  function clearFloorSel() {
    if (floorMesh) { scene.remove(floorMesh); floorMesh.geometry.dispose(); floorMesh = null; }
    if (floorSel) { floorSel = null; ui.hideRow(); ui.placeDel(null); }
  }
  function tapEmpty(e) {
    select(null);
    clearFloorSel();
    if (level) return; // painted floors and ground are on the ground storey
    let pt = view.pickFloor(aim(e)), layer = 'f';
    if (!pt) { pt = ground(e); layer = 'g'; }
    if (!pt) return;
    const ix = cellOf(pt.x), iz = cellOf(pt.z);
    if (!canPaint(world, pid, ix, iz)) return;
    const m = world.cells[layer], code = m.get(ck(ix, iz));
    if (!code) return;
    const cells = new Set([ck(ix, iz)]), q = [[ix, iz]];
    for (let i = 0; i < q.length && cells.size < 20000; i++) {
      const [x, z] = q[i];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = ck(x + dx, z + dz);
        if (cells.has(k) || m.get(k) !== code || !canPaint(world, pid, x + dx, z + dz)) continue;
        cells.add(k);
        q.push([x + dx, z + dz]);
      }
    }
    const list = [...cells].map((k) => k.split(',').map(Number));
    floorSel = { cells, code, at: pt, layer, list };
    floorMesh = drawCells(list, 'planks', 'g', () => true);
    floorMesh.material = new THREE.MeshBasicMaterial({ color: '#fff3d0', transparent: true, opacity: 0.35, depthWrite: false });
    floorMesh.position.y = layer === 'f' ? BUILD.floorTop - 0.03 : 0.03;
    floorMesh.renderOrder = 3;
    scene.add(floorMesh);
    const setTo = (c) => {
      commit([{ o: 'cells', layer, cells: list.map(([a, b]) => [a, b, c]) }]);
      clearFloorSel();
    };
    ui.showRow([Object.keys(PAINTS).filter((k) => PAINTS[k].layer === layer).map((k) => ({ label: PAINTS[k].label, on: k === code, act: () => setTo(k) }))]);
  }
  function removeFloorSel() {
    const f = floorSel;
    if (!f) return;
    commit([{ o: 'cells', layer: f.layer, cells: f.list.map(([a, b]) => [a, b, '']) }]);
    clearFloorSel();
    ui.flash(`${f.layer === 'f' ? 'Floor' : PAINTS[f.code]?.label || 'Paint'} removed`);
  }

  // ---------- keys ----------
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea')) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z' && active) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y' && active) { e.preventDefault(); redo(); return; }
    if (!active) { if (e.key === 'b' && (myPlot() || storeHome())) enter(); return; }
    if (e.key === 'Escape') { if (gesture) cancelGesture(); else if (tool) disarm(); else if (selected || floorSel) { select(null); clearFloorSel(); } else leave(); }
    else if (e.key === 'PageUp' || e.key === ']') { e.preventDefault(); setLevel(level + 1); }
    else if (e.key === 'PageDown' || e.key === '[') { e.preventDefault(); setLevel(level - 1); }
    else if (e.key === 'r' || e.key === 'R') turn(e.shiftKey ? -1 : 1); // Q and E turn the camera (camera.js)
    else if (e.key === 'x') toggleErase();
    else if (e.key === 'c' && !mod) toggleClear();
    else if (e.key === 'Enter' && box) clearGo();
    else if (e.key === 'h') goHome();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && (selected || floorSel)) { e.preventDefault(); removeSelected(); }
  });
  function turn(dir) {
    if (selected) return turnSelected(dir);
    rot = snapAngle(rot - dir * STEP);
    sound.play('turn');
    if (lastHover && tool?.tool === 'place') previewPlace(lastHover);
  }
  let lastHover = null;

  // ---------- wiring ----------
  const ui = createUI({
    undo, redo, done: leave, turn: () => turn(1),
    home: goHome, erase: toggleErase, remove: removeSelected,
    clear: toggleClear, clearGo, clearCancel: () => setBox(null),
    clearAbove(on) { boxAbove = on; showBox(); },
    tab: setTab,
    itemDown(it, e) {
      // a tap arms the item; dragging it up out of the tray carries it into the world
      const sx = e.clientX, sy = e.clientY, trayTop = ui.tray.getBoundingClientRect().top;
      let dragging = false;
      const move = (ev) => {
        if (it.type && isLocked(it.type)) return;
        if (!dragging && ev.clientY < trayTop - 4 && Math.abs(ev.clientY - sy) > 12) {
          dragging = true;
          if (!tool || itemKey(tool) !== itemKey(it)) arm(it);
          if (it.tool === 'place') gesture = { kind: 'place' };
        }
        if (dragging && gesture?.kind === 'place') previewPlace(ev);
      };
      const up = (ev) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', cancel);
        if (dragging) { if (gesture?.kind === 'place') onUp(ev); }
        else if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 10) arm(it);
      };
      const cancel = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', cancel);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', cancel);
    },
  });
  ui.setUndo(false, false);
  ui.setTurn(false);
  const cam = createCamera({ camera, controls, renderer, viewport });
  cam.onInterrupt(() => { glide = null; back = null; });
  const poof = createPoof(scene);
  const land = createLand({ scene, camera, renderer, world, you, pid: () => pid, buy: (plot, n) => buyTier(plot, n) });

  // ---------- kits and storeys ----------
  const kitsUI = createKitsUI(ui.tray, {
    kit(id) { kit = id; kitsUI.setKit(id); if (tab === 'build') setTab('build'); },
    level: (n) => setLevel(n),
  });
  kitsUI.setKit(kit);
  const marketUI = createMarketUI(ui.tray, { unlocked: (type) => { if (active && tab === 'market') arm({ tool: 'place', type }); } });
  // ---------- how you see walls: up, cutaway, down (yours alone, remembered) ----------
  const wallsUI = createWallsUI((m) => view.setWallView(m), (label) => toast(label));

  function setLevel(n) {
    n = Math.max(0, Math.min(LEVELS.max - 1, n));
    const moved = n !== level;
    level = n;
    view.setLevel(n);
    let top = 0;
    for (const p of world.pieces.values()) if (p.owner === pid) top = Math.max(top, p.lv || 0);
    kitsUI.setLevel(n, top);
    if (!moved) return;
    setBox(null);
    cancelGesture();
    hideGhosts();
    const p = selected && world.pieces.get(selected);
    if (p && lvOf(p, world) !== n) select(null);
    clearFloorSel();
    toast(n ? `Building on ${levelName(n)}` : 'Building on the ground');
  }

  viewport.addEventListener('pointerdown', onDown, { capture: true });
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); cancelGesture(); ui.why(null); });
  renderer.domElement.addEventListener('contextmenu', (e) => active && e.preventDefault());
  // your own zoom or turn wins over a camera glide
  renderer.domElement.addEventListener('wheel', () => { glide = null; back = null; }, { passive: true });
  renderer.domElement.addEventListener('touchstart', (e) => { if (e.touches.length > 1) glide = back = null; }, { passive: true });

  // for testing: await expanse.openTier(1) (pays, if you can)
  window.expanse = Object.assign(window.expanse || {}, {
    openTier: (n) => (myPlot() ? wallet.openTier(myPlot(), n) : Promise.resolve({ ok: false, msg: 'no plot' })),
    wallet,
    /** Where a world point is on screen (for testing). */
    screen(x, z, y = 0) {
      const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    },
    pieces: () => [...world.pieces.values()],
    setLevel: (n) => setLevel(n),
    /** For testing: build by script, as if you had (await expanse.commit([{ o: 'put', p }])). */
    commit: (ops) => commit(ops, { bounce: true }),
    claim: (plot) => net.send({ t: 'claim', plot }),
    enter: () => enter(),
    myPlot: () => myPlot(),
    setKit: (id) => { kit = id; kitsUI.setKit(id); if (active && tab === 'build') setTab('build'); },
    walls: (m) => wallsUI.set(m),
    solid,
  });

  // ---------- every frame ----------
  function update(dt, t, dist) {
    if (!active) refreshMain();
    refreshBuy();
    cam.update(dt);
    poof.update(dt);
    stepMagnet(dt, t);
    // the build camera glides in, then is yours to pan, turn and zoom
    if (glide) {
      const k = 1 - Math.exp(-dt * BUILD.camera.glide);
      const offset = tmp.subVectors(camera.position, controls.target);
      sph.setFromVector3(offset);
      glide.target.y = levelY(level); // glides land on the storey you're on
      controls.target.lerp(glide.target, k);
      sph.radius += (glide.dist - sph.radius) * k;
      sph.phi += (glide.polar - sph.phi) * k;
      camera.position.copy(controls.target).add(tmp.setFromSpherical(sph));
      if (controls.target.distanceTo(glide.target) < 0.05 && Math.abs(sph.radius - glide.dist) < 0.05) glide = null;
    }
    if (back) {
      const k = 1 - Math.exp(-dt * BUILD.camera.glide);
      sph.setFromVector3(tmp.subVectors(camera.position, controls.target));
      sph.radius += (back.dist - sph.radius) * k;
      sph.phi += (back.polar - sph.phi) * k;
      camera.position.copy(controls.target).add(tmp.setFromSpherical(sph));
      if (Math.abs(sph.radius - back.dist) < 0.05 && Math.abs(sph.phi - back.polar) < 0.002) back = null;
    }
    if (active) {
      // the camera rises with the storey you build on
      const dy = (levelY(level) - controls.target.y) * (1 - Math.exp(-dt * BUILD.camera.glide));
      controls.target.y += dy;
      camera.position.y += dy;
    }
    view.update(dt, t, camera, controls.target, dist, active);
    land.update(dt, t, active, controls.target);
    // ring and the row follow the picked piece
    const p = selected && world.pieces.get(selected);
    if (p) {
      const def = PIECES[p.type];
      const o = view.objectOf(p.id);
      let x = p.x, z = p.z, y = view.baseY(p);
      if (def.kind === 'opening') { const pose = openingPose(world, p); if (pose) { x = pose.x; z = pose.z; } y = levelY(lvOf(p, world)); }
      ring.visible = def.kind !== 'opening';
      ring.position.set(x, 0.08 + y + (o?.lift || 0), z);
      const rad = radiusOf(p);
      ringMesh.scale.setScalar(rad);
      const [ux, uz] = axis(p.r);
      knob.position.set(ux * rad, 0, uz * rad);
      const W = viewport.clientWidth, H = viewport.clientHeight;
      tmp.set(x, y + Math.min(def.height, 2.4) + 0.5, z).project(camera);
      const sx = ((tmp.x + 1) / 2) * W, top = ((1 - tmp.y) / 2) * H - 12;
      tmp.set(x, y, z).project(camera);
      const foot = ((1 - tmp.y) / 2) * H + radiusOf(p) * 18;
      if (tmp.z < 1) ui.placeRow(sx, top, foot);
      // the round remove button sits just right of the piece, as you see it
      const sy = ((1 - tmp.y) / 2) * H;
      tmp.set(x, y + Math.min(def.height, 2.4) * 0.5, z).addScaledVector(camRight.setFromMatrixColumn(camera.matrixWorld, 0), rad + 0.2).project(camera);
      if (gesture?.kind !== 'move' && tmp.z < 1) ui.placeDel(Math.max(((tmp.x + 1) / 2) * W, sx + 44) + 18, Math.min(((1 - tmp.y) / 2) * H, sy - 10));
      else ui.placeDel(null);
    } else if (floorSel) {
      tmp.set(floorSel.at.x, 0.6, floorSel.at.z).project(camera);
      const fx = ((tmp.x + 1) / 2) * viewport.clientWidth, fy = ((1 - tmp.y) / 2) * viewport.clientHeight;
      ui.placeRow(fx, fy - 12);
      ui.placeDel(fx, fy + 40);
    }
    if (!active || (tool && tool.tool !== 'erase') || selected || gesture) hoverRing.visible = false;
  }

  return {
    onMessage,
    update,
    get active() { return active; },
    get world() { return world; },
    get pid() { return pid; },
    /** Walls and solid pieces: stepPerson bumps into them, walk() finds a way round (src/build/solid.js). */
    solid,
    /** A catalog shelf's picks, changed by its owner from outside Build too (src/places/catalog.js). */
    setPicks(id, picks) { const p = world.pieces.get(id); if (p && p.owner === pid) commit([{ o: 'put', p: { ...p, picks } }]); },
    /** Puts a new piece of yours from outside Build (a framed picture from the market hall, src/places/shops.js), if it may go there. */
    place(p) { if (!pid || !canPlace(world, pid, p)) return false; commit([{ o: 'put', p }], { bounce: true }); return true; },
    /** Build at your rented market store too: `f` says where it is while you're by it (src/places/shops.js). */
    setStoreHome(f) { storeHome = f; },
    enter: () => enter(),
    myPlot: () => myPlot(),
  };
}
