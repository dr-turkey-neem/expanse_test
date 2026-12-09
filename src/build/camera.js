// Looking around. In build mode the camera is ours, not OrbitControls':
//   drag empty ground (or middle-drag, or Space + drag)  pans; the ground stays under your finger
//   two fingers                                          pan, pinch to zoom, twist to turn, all at once
//   right-drag                                           turns and tilts
//   wheel                                                zooms toward the pointer
//   W A S D / arrows · Q E · + −                         pan · turn · zoom
// Panning stays over your own land plus a margin. Walking keeps OrbitControls (drag turns, pinch
// zooms) and gains the same right-drag, two-finger twist, Q / E and + / −.
import * as THREE from 'three';
import { BUILD } from '../config.js';

const UP = new THREE.Vector3(0, 1, 0);
const plane = new THREE.Plane(UP, 0);

export function createCamera({ camera, controls, renderer, viewport }) {
  const dom = renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let building = false;
  let bounds = null; // { x0, x1, z0, z1 }: where the build camera may look
  const pts = new Map(); // pointerId → { x, y } of every finger or mouse that went down on the world
  let drag = null; // { kind: 'pan' | 'orbit' | 'multi', ... }
  const vel = new THREE.Vector3(); // pan inertia (m/s)
  const keys = new Set();
  let interrupted = () => {}; // called when you take the camera over (so a glide stops)
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE; // walking: right-drag turns too

  /** The point on the ground under a screen position. */
  function groundAt(x, y, out = new THREE.Vector3()) {
    const r = dom.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    camera.updateMatrixWorld();
    plane.constant = -controls.target.y; // the storey you look at (kits: the target rises with it)
    return ray.ray.intersectPlane(plane, out);
  }

  // ---------- moves, all exact: the world under your fingers stays under them ----------
  function shift(dx, dz) {
    camera.position.x += dx; camera.position.z += dz;
    controls.target.x += dx; controls.target.z += dz;
  }
  /** Turn the camera about a vertical line through c. */
  function spin(c, a) {
    for (const v of [camera.position, controls.target]) {
      const x = v.x - c.x, z = v.z - c.z, cs = Math.cos(a), sn = Math.sin(a);
      v.x = c.x + x * cs + z * sn;
      v.z = c.z - x * sn + z * cs;
    }
    camera.lookAt(controls.target);
  }
  /** Step toward or away from a ground point (s < 1 comes closer), within the zoom limits. */
  function scaleAbout(c, s) {
    const d = camera.position.distanceTo(controls.target);
    const min = building ? BUILD.camera.min : controls.minDistance, max = building ? BUILD.camera.max : controls.maxDistance;
    s = THREE.MathUtils.clamp(d * s, min, max) / d;
    camera.position.sub(c).multiplyScalar(s).add(c);
    controls.target.sub(c).multiplyScalar(s).add(c);
  }
  function tilt(dphi) {
    const off = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.phi = THREE.MathUtils.clamp(sph.phi + dphi, controls.minPolarAngle, controls.maxPolarAngle);
    camera.position.copy(controls.target).add(off.setFromSpherical(sph));
    camera.lookAt(controls.target);
  }
  function clampToLand() {
    if (!bounds) return;
    const t = controls.target;
    const x = THREE.MathUtils.clamp(t.x, bounds.x0, bounds.x1), z = THREE.MathUtils.clamp(t.z, bounds.z0, bounds.z1);
    if (x !== t.x || z !== t.z) { shift(x - t.x, z - t.z); vel.set(0, 0, 0); }
  }

  // ---------- pointers ----------
  const g1 = new THREE.Vector3(), g2 = new THREE.Vector3(), h1 = new THREE.Vector3(), h2 = new THREE.Vector3();
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function startMulti() {
    const [a, b] = [...pts.values()];
    if (!groundAt(a.x, a.y, g1) || !groundAt(b.x, b.y, g2)) return (drag = null);
    drag = { kind: 'multi', g1: g1.clone(), g2: g2.clone() };
    vel.set(0, 0, 0);
    interrupted();
  }
  function moveMulti() {
    const [a, b] = [...pts.values()];
    if (!groundAt(a.x, a.y, h1) || !groundAt(b.x, b.y, h2)) return;
    const G1 = drag.g1, G2 = drag.g2;
    const c = h1.clone().add(h2).multiplyScalar(0.5);
    // turn: the line between your fingers keeps its direction on the ground
    const ang = (v) => Math.atan2(v.x, v.z);
    let da = ang(G2.clone().sub(G1)) - ang(h2.clone().sub(h1));
    da = Math.atan2(Math.sin(da), Math.cos(da));
    spin(c, da);
    // pinch: the ground between them keeps its length
    const len = h2.distanceTo(h1);
    if (len > 0.01) scaleAbout(c, G2.distanceTo(G1) / len);
    // pan: the ground under their middle stays put
    const m = mid(a, b);
    if (groundAt(m.x, m.y, h1)) {
      const gm = G1.clone().add(G2).multiplyScalar(0.5);
      shift(gm.x - h1.x, gm.z - h1.z);
    }
    clampToLand();
  }

  /** Every pointer that lands on the world, while building. Returns true if the camera now has it (two fingers). */
  function down(e) {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && building) { startMulti(); return true; }
    return pts.size > 2;
  }
  /** The builder hands a one-finger drag to the camera: 'pan' or 'orbit'. */
  function grab(e, kind) {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    vel.set(0, 0, 0);
    if (kind === 'pan') {
      const g = groundAt(e.clientX, e.clientY);
      if (!g) return;
      drag = { kind, id: e.pointerId, g, t: performance.now() };
    } else drag = { kind, id: e.pointerId, x: e.clientX, y: e.clientY };
    dom.style.cursor = kind === 'pan' ? 'grabbing' : 'move';
  }
  function move(e) {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag || !building) return;
    if (drag.kind === 'multi') return moveMulti();
    if (e.pointerId !== drag.id) return;
    if (drag.kind === 'pan') {
      const h = groundAt(e.clientX, e.clientY, h1);
      if (!h) return;
      const dx = drag.g.x - h.x, dz = drag.g.z - h.z;
      const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
      vel.set(dx / dt, 0, dz / dt).multiplyScalar(0.5).add(vel.multiplyScalar(0.5));
      drag.t = now;
      shift(dx, dz);
      clampToLand();
      if (Math.abs(dx) + Math.abs(dz) > 0.001) interrupted();
    } else if (drag.kind === 'orbit') {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      spin(controls.target, (-dx / dom.clientHeight) * Math.PI * 1.4);
      tilt((-dy / dom.clientHeight) * Math.PI * 0.9);
      interrupted();
    }
  }
  function up(e) {
    if (!pts.delete(e.pointerId)) return;
    if (!drag) return;
    if (drag.kind === 'multi') {
      // one finger stays: carry on panning with it
      const [id, p] = [...pts.entries()][0] || [];
      drag = null;
      if (id !== undefined && building) grab({ pointerId: id, clientX: p.x, clientY: p.y }, 'pan');
      vel.set(0, 0, 0);
    } else if (e.pointerId === drag.id) {
      if (drag.kind !== 'pan' || performance.now() - drag.t > 80) vel.set(0, 0, 0); // a pan that stopped doesn't drift
      drag = null;
      dom.style.cursor = '';
    }
  }
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  // the wheel zooms toward what's under the pointer
  dom.addEventListener('wheel', (e) => {
    if (!building) return;
    e.preventDefault();
    const c = groundAt(e.clientX, e.clientY);
    if (!c) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    scaleAbout(c, Math.exp(THREE.MathUtils.clamp(dy, -120, 120) * 0.0018));
    clampToLand();
    interrupted();
  }, { passive: false });

  // walking: two fingers twist to turn (OrbitControls already pinches and drags)
  const walkPts = new Map();
  let walkAng = null;
  dom.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') walkPts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  addEventListener('pointermove', (e) => {
    if (!walkPts.has(e.pointerId)) return;
    walkPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (building || walkPts.size !== 2) return (walkAng = null);
    const [a, b] = [...walkPts.values()];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    if (walkAng !== null) {
      let d = ang - walkAng;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      spin(controls.target, -d);
    }
    walkAng = ang;
  });
  const walkUp = (e) => { walkPts.delete(e.pointerId); walkAng = null; };
  addEventListener('pointerup', walkUp);
  addEventListener('pointercancel', walkUp);

  // ---------- keys ----------
  const CAM_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e', '=', '+', '-', '_']);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && building) { keys.add(' '); e.preventDefault(); return; }
    if (!CAM_KEYS.has(k)) return;
    if (!building && !['q', 'e', '=', '+', '-', '_'].includes(k)) return; // walking: arrows and WASD stay free
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();

  function update(dt) {
    if (keys.size) {
      const dist = camera.position.distanceTo(controls.target);
      const has = (...ks) => ks.some((k) => keys.has(k));
      const turn = (has('q') ? 1 : 0) - (has('e') ? 1 : 0);
      if (turn) { spin(controls.target, turn * dt * 1.7); interrupted(); }
      const zoom = (has('-', '_') ? 1 : 0) - (has('=', '+') ? 1 : 0);
      if (zoom) {
        if (building) scaleAbout(controls.target, Math.exp(zoom * dt * 1.4));
        else {
          const off = camera.position.clone().sub(controls.target);
          off.setLength(THREE.MathUtils.clamp(off.length() * Math.exp(zoom * dt * 1.4), controls.minDistance, controls.maxDistance));
          camera.position.copy(controls.target).add(off);
        }
        interrupted();
      }
      if (building) {
        const f = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
        const r = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
        if (f || r) {
          fwd.subVectors(controls.target, camera.position).setY(0).normalize();
          right.crossVectors(fwd, UP);
          const sp = dist * 0.85 * dt;
          shift((fwd.x * f + right.x * r) * sp, (fwd.z * f + right.z * r) * sp);
          interrupted();
        }
      }
    }
    // a flicked pan glides to a stop
    if (building && !drag && vel.lengthSq() > 0.01) {
      shift(vel.x * dt, vel.z * dt);
      vel.multiplyScalar(Math.exp(-dt * 5));
    }
    if (building) clampToLand();
  }

  return {
    down, grab, update, groundAt,
    get busy() { return !!drag; },
    get spaceHeld() { return keys.has(' '); },
    /** Building: the camera is ours; `b` is where it may look. */
    setBuilding(on, b) {
      building = on;
      controls.enabled = !on;
      if (!on) { drag = null; vel.set(0, 0, 0); bounds = null; pts.clear(); dom.style.cursor = ''; }
      else if (b) bounds = b;
    },
    setBounds(b) { bounds = b; },
    onInterrupt(f) { interrupted = f; },
    /** A pointer the builder is done with (e.g. it went up outside the world). */
    forget(id) { pts.delete(id); },
  };
}

