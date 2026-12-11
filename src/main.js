import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, MOVE } from './config.js';
import { buildBlock } from './world/block.js';
import { createLook, timeFromClock } from './look.js';
import { makePerson, dressPerson, stepPerson, removePerson, emote } from './people/kinds.js';
import { connect } from './net.js';
import { askWhoYouAre, hud } from './hud.js';
import { createBuilder } from './build/index.js';
import { createPanel } from './panel.js';
import { saveProfile, cleanProfile, ownsForm } from './profile.js';
import { wallet } from './wallet.js';
import { createFortune } from './places/fortune.js';
import { createMarketTag } from './build/market-tag.js';
import { createCatalog } from './places/catalog.js';
import { createNews } from './places/news.js';
import { createShops } from './places/shops.js';
import { createInvite, INVITED_BY } from './invite.js';
import { markNeighbor, neighborSays } from './people/neighbors.js';
import { markNpc, npcMessage, stepNpcs } from './people/npcs.js';
import { sound } from './audio/index.js';
import { createBubbles } from './places/bubble.js';
import { createBall } from './places/ball.js';
import { createTag } from './places/tag.js';
import { createTemple } from './places/temple.js';
import { createCoins } from './places/coins.js';
import { createToys } from './places/toys.js';

const viewport = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
viewport.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, 1500);

const look = createLook(renderer, scene, camera, viewport);
look.st.phone = matchMedia('(pointer: coarse)').matches;
look.st.time = timeFromClock();
look.build();
new ResizeObserver(() => look.resize()).observe(viewport);

const { fountain, colliders, tent, shop, halos } = buildBlock(scene);
look.setHalos(halos);
if (import.meta.env.DEV) window.__game = { renderer, scene, camera, look }; // for checking draws and frame time by hand

// ---------- while you choose who you are, the camera drifts around the block ----------
let previewing = true;
const previewClock = new THREE.Clock();
(function preview() {
  if (!previewing) return;
  const t = previewClock.getElapsedTime() * 0.05 + 0.6;
  camera.position.set(Math.sin(t) * 120, 70, Math.cos(t) * 120);
  camera.lookAt(0, 0, 0);
  look.followShadow(new THREE.Vector3(), 130);
  look.setBlur(CAMERA.blur);
  look.render(0.016);
  requestAnimationFrame(preview);
})();

// ---------- you ----------
const testAs = new URLSearchParams(location.search).get('as'); // ?as=name: this tab is another player, for testing
const me = await askWhoYouAre({ invitedBy: INVITED_BY, testAs }); // { name, color, kind, look }: everyone arrives as a wisp
if (testAs) me.name = testAs.slice(0, 24);
previewing = false;
const start = new THREE.Vector3((Math.random() - 0.5) * 6, 0, 8 + Math.random() * 3); // the south side of the plaza
const you = makePerson(scene, me, start.x, start.z);
you.heading = Math.PI;
you.root.rotation.y = Math.PI;

// ---------- everyone else ----------
let builder = null; // the building tools (src/build/), made once the camera exists
let fortune = null; // the fortune teller in the plaza (src/places/fortune.js)
let catalog = null; // The Catalog in the plaza and the shelves in plots (src/places/catalog.js)
let invite = null; // the Invite button, arriving from an invite, who's here (src/invite.js)
let news = null; // the newsstand in the plaza (src/places/news.js)
let coins = null; // found coins the block drops now and then (src/places/coins.js)
let shops = null; // the market hall south of the block: rent a stall, sell felt pictures (src/places/shops.js)
let ball = null, tag = null; // the plaza's live games: Felt ball and Wisp tag (src/places/ball.js, tag.js)
let temple = null; // the temple up the path north of the block (src/places/temple.js)
const others = new Map();
if (import.meta.env.DEV) Object.assign(window.__game, { you, others });
const labels = document.getElementById('labels');
const people = () => 1 + [...others.values()].filter((a) => !a.neighbor).length; // the "here" count leaves neighbors out
function addOther(p) {
  if (others.has(p.id)) return updateOther(p);
  const a = makePerson(scene, p, p.x, p.z);
  a.remote = true; // drawn from what the room says: if a wall here disagrees, it catches up (src/build/solid.js)
  a.heading = p.h || 0;
  a.root.rotation.y = a.heading;
  a.pid = p.pid;
  a.label = document.createElement('div');
  a.label.className = 'label';
  a.label.textContent = p.name;
  labels.append(a.label);
  if (p.npc) markNpc(a, p); // the block's felt folk: shopkeeper, cat, musician, mail carrier (server/npcs.js)
  else if (p.neighbor) markNeighbor(a, p); // an agent neighbor the block runs (server/neighbors.js)
  others.set(p.id, a);
  hud.setCount(people());
}
function updateOther(p) {
  const a = others.get(p.id);
  if (!a || !p.name) return;
  const kindChanged = p.kind !== a.kind;
  if (kindChanged || p.name !== a.name || p.color !== a.color || JSON.stringify(p.look || {}) !== JSON.stringify(a.look)) {
    dressPerson(a, p, kindChanged ? 'switch' : null);
    a.label.textContent = p.name;
  }
}
const net = connect(
  { profile: () => me, pos: () => you.root.position, heading: () => you.heading, via: () => invite?.via() },
  {
    welcome(m) { for (const p of m.players) addOther(p); hud.setCount(people()); invite?.onWelcome(m); },
    join(p, m) { addOther(p); invite?.onJoin(p, m); },
    leave(id) {
      const a = others.get(id);
      if (!a) return;
      removePerson(a);
      a.label.remove();
      others.delete(id);
      hud.setCount(people());
      invite?.refresh();
    },
    pose(m) {
      const a = others.get(m.id);
      if (!a) return;
      a.target = new THREE.Vector3(m.x, 0, m.z);
      if (a.root.position.distanceTo(a.target) > 30) a.root.position.copy(a.target); // they arrived beside someone: appear there, don't glide across the block
      a.maxSpeed = a.neighbor ? m.s || MOVE.walk : Math.max(MOVE.walk, (m.s || 0) * 1.15); // neighbors stroll at the pace they were sent
    },
    emote(m) { const a = others.get(m.id); if (a) emote(a, m.e); },
    status: hud.setStatus,
    message: (m) => { if (wallet.onMessage(m) || neighborSays(m, others) || npcMessage(m, others)) return; builder?.onMessage(m); fortune?.onMessage(m); ball?.onMessage(m); tag?.onMessage(m); temple?.onMessage(m); coins?.onMessage(m); catalog?.onMessage(m); invite?.onMessage(m); news?.onMessage(m); shops?.onMessage(m); },
  },
);
wallet.connect(net);
hud.setRoom(net.room);
if (import.meta.env.DEV) window.expanse = { you, others, me }; // for poking around in the console while developing

// ---------- camera ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = CAMERA.minDistance;
controls.maxDistance = CAMERA.maxDistance;
controls.minPolarAngle = CAMERA.minPolar;
controls.maxPolarAngle = CAMERA.maxPolar;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.target.copy(you.root.position);
camera.position.copy(you.root.position).add(new THREE.Vector3(14, 30, 48).setLength(CAMERA.zoom.plot));
let zoomGoal = null;
renderer.domElement.addEventListener('wheel', () => (zoomGoal = null), { passive: true });
renderer.domElement.addEventListener('touchstart', (e) => { if (e.touches.length > 1) zoomGoal = null; }, { passive: true });
hud.onZoom((k) => { zoomGoal = CAMERA.zoom[k]; zoomBack = null; });
builder = createBuilder({ scene, camera, controls, renderer, viewport, net, you });
const marketTag = createMarketTag({ camera, viewport, you, builder, me: () => me }); // "From the Felt Market" over others' special pieces
fortune = createFortune({ scene, camera, controls, renderer, net, you, others, colliders, tent, blocked: () => builder.active || catalog?.active });
catalog = createCatalog({ scene, camera, renderer, net, you, me, builder, fortune, shop, tent, colliders });
news = createNews({ scene, net, you, blocked: () => builder.active || fortune.active || catalog.active });
shops = createShops({ scene, net, you, colliders, builder, blocked: () => builder.active || fortune.active || catalog.active || news.active });
const bubbles = createBubbles({ labels, camera, viewport });
ball = createBall({ scene, net, you, others, colliders, bubbles });
tag = createTag({ scene, net, you, others, colliders, bubbles, blocked: () => builder.active || fortune.active || catalog.active || news.active });
temple = createTemple({ scene, net, you, others, colliders, bubbles, look, blocked: () => builder.active || fortune.active || catalog.active || news.active });
coins = createCoins({ scene, net, you, others, bubbles });
const toys = createToys({ scene, net, you, others }); // mushrooms, stepping stones, pinwheels on the edges (src/places/toys.js)
if (import.meta.env.DEV) Object.assign(window.__game, { coins, toys });
invite = createInvite({
  net, me, you, others, builder,
  place(x, z, heading) { // arrive somewhere at once; the camera comes along
    const d = new THREE.Vector3(x, 0, z).sub(you.root.position).setY(0);
    you.root.position.add(d);
    you.target = null;
    you.vel.set(0, 0, 0);
    you.heading = you.root.rotation.y = heading;
    controls.target.add(d);
    camera.position.add(d);
  },
});

// ---------- the "You" panel: the camera comes close and steps aside so you can see yourself ----------
let zoomBack = null; // the distance to return to when the panel closes
const shift = { x: 0, y: 0, gx: 0, gy: 0 }; // pixels the view slides so you stay clear of the panel
let helloTimer;
function changeMe(patch, how) {
  Object.assign(me, cleanProfile({ ...me, ...patch }));
  if (!testAs) saveProfile(me); // a ?as= test player never overwrites your real profile
  dressPerson(you, me, how);
  panel.render();
  clearTimeout(helloTimer);
  helloTimer = setTimeout(net.rehello, 120); // everyone else sees the change too
}
const panel = createPanel({
  me,
  onChange: changeMe,
  onOpen(el) {
    zoomBack = camera.position.distanceTo(controls.target);
    zoomGoal = Math.min(zoomBack, CAMERA.panelZoom);
    const sheet = matchMedia('(max-width: 640px)').matches; // a sheet from below on phones, a side panel otherwise
    shift.gx = sheet ? 0 : (el.offsetWidth + 16) / 2;
    shift.gy = sheet ? el.offsetHeight / 2 : 0;
  },
  onClose() {
    if (zoomBack !== null) zoomGoal = zoomBack;
    zoomBack = null;
    shift.gx = shift.gy = 0;
  },
});
hud.setCoins(wallet.balance());
wallet.onChange(() => {
  hud.setCoins(wallet.balance());
  if (!ownsForm(me.kind)) changeMe({ kind: 'wisp' }, 'switch'); // the ledger says this body isn't yours
});

// ---------- the coin moment: a little "+2" rises from you ----------
const pops = [];
const WHY = { hangout: 'together', visitor: 'a visitor', reading: 'a reading', play: 'a game', dev: 'a gift', goal: 'a goal', tag: 'won tag', calm: 'sitting together', found: 'found a coin', golden: 'a golden coin!' };
wallet.onEarn((n, why) => {
  const el = document.createElement('div');
  el.className = 'coinpop';
  el.innerHTML = `<b><i class="coin"></i>+${n}</b>${WHY[why] ? `<small>${WHY[why]}</small>` : ''}`;
  labels.append(el);
  pops.push({ el, t: performance.now() });
});
hud.onEmote((k) => { emote(you, k); net.emote(k); sound.play('emote', k); });
WHY.calm = 'calm'; WHY.blessing = 'a blessing'; WHY.riddle = 'a riddle'; // the temple (src/places/temple.js)
WHY.sale = 'a sale'; // a picture sold at the market hall (src/places/shops.js)

// ---------- tap or click to walk; double-tap or a far tap to jog ----------
const ray = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const marker = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 40), new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0, depthWrite: false }));
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.06;
scene.add(marker);
let markerT = 1, down = null, lastTap = 0;
renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || builder.active || fortune.active || catalog.active || news.active || shops.active) return (down = null);
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 450;
  down = null;
  if (moved > 8 || !quick) return;
  if (catalog.tap(e)) return; // a poster in The Catalog's window
  const rect = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(floor, hit)) return;
  temple?.tapFloor?.(ray.ray, hit); // the temple hall's floor is raised
  const lim = 240;
  hit.set(THREE.MathUtils.clamp(hit.x, -lim, lim), 0, THREE.MathUtils.clamp(hit.z, -lim, lim));
  const now = performance.now();
  const far = hit.distanceTo(you.root.position) > MOVE.jogIfFartherThan;
  const jog = far || now - lastTap < MOVE.doubleTapMs;
  lastTap = now;
  builder.solid.walk(you, hit); // round walls, in through a door (hit becomes where you'll end up)
  you.maxSpeed = jog ? MOVE.jog : MOVE.walk;
  marker.position.set(hit.x, 0.06, hit.z);
  marker.material.color.set(jog ? '#ffd79a' : '#fff8ea');
  markerT = 0;
  sound.play(jog ? 'jog' : 'walk');
});

// ---------- loop ----------
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const v = new THREE.Vector3();
let ema = 16, statT = 0;
const everyone = []; // reused every frame

hud.onTime((k) => look.setTime(k));
hud.onPhone((on) => look.setPhone(on));
hud.onChangeMe(() => (panel.isOpen ? panel.close() : panel.open()));
hud.init({ time: look.st.time, phone: look.st.phone });

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  stepPerson(you, dt, t, colliders, builder.solid);
  if (panel.isOpen && !you.target && you.speed < 0.2) {
    // while you dress up, turn to face the camera like a mirror
    let dh = Math.atan2(camera.position.x - you.root.position.x, camera.position.z - you.root.position.z) - you.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    you.heading += dh * (1 - Math.exp(-dt * 4));
    you.root.rotation.y = you.heading;
  }
  if (!you.target && you.speed < 0.2) you.maxSpeed = MOVE.walk;
  for (const a of others.values()) stepPerson(a, dt, t, colliders, builder.solid);
  stepNpcs(you, others, t);
  net.tick(performance.now(), you.speed);

  // camera: glide between zoom levels; follow you
  const offset = tmp.subVectors(camera.position, controls.target);
  let dist = offset.length();
  if (zoomGoal !== null) {
    const nd = dist + (zoomGoal - dist) * (1 - Math.exp(-dt * CAMERA.zoomEase));
    if (Math.abs(nd - zoomGoal) < 0.05) zoomGoal = null;
    camera.position.copy(controls.target).add(offset.setLength(nd));
    dist = nd;
  }
  if (!builder.active && !fortune.active) { // while building, the camera is free to pan around your land; at the fortune teller it looks at the table
    const want = v.copy(you.root.position).setY(you.root.position.y + you.height * 0.5);
    const delta = want.sub(controls.target).multiplyScalar(1 - Math.exp(-dt * CAMERA.follow));
    controls.target.add(delta);
    camera.position.add(delta);
  }
  builder.update(dt, t, dist);
  fortune.update(dt, t);
  catalog.update(dt, t);
  news.update(dt, t);
  marketTag.update(dt);
  ball.update(dt, t);
  tag.update(dt, t);
  temple.update(dt, t);
  coins.update(dt, t);
  toys.update(dt, t);
  bubbles.update();
  shops.update(dt, t);
  if (document.body.classList.contains('at-fortune') !== fortune.active) document.body.classList.toggle('at-fortune', fortune.active); // Build and Open tier step aside at the table
  controls.update();
  shift.x += (shift.gx - shift.x) * (1 - Math.exp(-dt * 6));
  shift.y += (shift.gy - shift.y) * (1 - Math.exp(-dt * 6));
  if (Math.abs(shift.x) + Math.abs(shift.y) > 0.5) {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    camera.setViewOffset(w, h, shift.x, shift.y, w, h);
  } else if (camera.view?.enabled) camera.clearViewOffset();

  look.followShadow(controls.target, dist);
  // wisps light what's near them, and plants they pass brighten and stir
  everyone.length = 0;
  everyone.push(you);
  for (const a of others.values()) everyone.push(a);
  look.step(everyone, controls.target, dt, t);
  look.setBlur(CAMERA.blur * smooth(CAMERA.blurFrom, CAMERA.blurTo, dist));

  // small life
  for (const r of fountain.ripples) {
    const ph = (t * 0.45 + r.userData.phase) % 1;
    r.scale.setScalar(0.8 + ph * 1.2);
    r.material.opacity = 0.35 * (1 - ph);
  }
  fountain.spout.scale.y = 1 + Math.sin(t * 9) * 0.06;
  markerT = Math.min(1, markerT + dt * 1.6);
  marker.scale.setScalar(0.6 + markerT * 1.2);
  marker.material.opacity = 0.9 * (1 - markerT);

  // name tags over everyone else
  const w = viewport.clientWidth, h = viewport.clientHeight;
  for (const a of others.values()) {
    tmp.copy(a.root.position).setY(a.root.position.y + a.height + 0.45).project(camera);
    const vis = tmp.z < 1 && dist < 110;
    a.label.style.display = vis ? '' : 'none';
    if (vis) a.label.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, -100%)`;
  }

  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], age = (performance.now() - p.t) / 1600;
    if (age >= 1) { p.el.remove(); pops.splice(i, 1); continue; }
    tmp.copy(you.root.position).setY(you.height + 0.6).project(camera);
    const rise = 18 + 46 * (1 - (1 - age) ** 2);
    p.el.style.opacity = age < 0.12 ? age / 0.12 : age > 0.7 ? (1 - age) / 0.3 : 1;
    p.el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h - rise}px) translate(-50%, -100%) scale(${age < 0.12 ? 0.6 + age * 3.4 : 1})`;
  }

  sound.update(dt, look.st.time, you.root.position); // the ambience follows the time of day and you (src/audio/)
  look.render(dt);

  ema += (dt * 1000 - ema) * 0.05;
  statT += dt;
  if (statT > 0.5) { statT = 0; hud.setStats(`${ema.toFixed(1)} ms`); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
