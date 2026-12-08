// Small lights without real lights, and "the world answers" (style board 02, lightfx.js).
//   · Wisps and lamps light whatever is near them: one short loop in every craft material's
//     shader, no three.js lights, so it costs the same with one wisp or ten.
//   · Plants and lawns near a passing wisp brighten and stir, then settle: every wisp drops a
//     fading trail point now and then; materials that answer read the live ones.
// Everything lives in fixed arrays filled in place: nothing is allocated per frame.
import * as THREE from 'three';

export const MAX_LIGHTS = 12; // the nearest wisps and lamps to where you are looking
const WISP_SLOTS = 6;
export const TRAIL = 24; // live trail points, shared by every wisp
const TRAIL_EVERY = 0.4; // seconds between a moving wisp's trail points
const TRAIL_LIFE = 3.2; // seconds a trail point takes to settle
const REACH = 2.6; // meters around a trail point that answer

// soft value noise for the wash, as a texture: two lookups instead of eight hashes a pixel
function noiseTexture(n = 128) {
  const data = new Uint8Array(n * n * 4);
  let seed = 7;
  for (let i = 0; i < n * n; i++) {
    seed = (seed * 16807) % 2147483647;
    const v = Math.floor((seed / 2147483647) * 255);
    data.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const FX = {
  uWashTex: { value: noiseTexture() },
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },
  uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Color(0, 0, 0)) },
  uLightN: { value: 0 },
  uLightBox: { value: new THREE.Vector4(0, 0, 0, 0) }, // where any small light reaches (minX, minZ, maxX, maxZ)
  uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uTrailCol: { value: Array.from({ length: TRAIL }, () => new THREE.Color(1, 1, 1)) }, // each point keeps its wisp's color
  uTrailN: { value: 0 },
  uTrailBox: { value: new THREE.Vector4(0, 0, 0, 0) }, // where any trail is (minX, minZ, maxX, maxZ): outside it, nothing to do
  uRespond: { value: 1 },
  uTime: { value: 0 },
  uWashA: { value: new THREE.Color(1.06, 1.0, 0.88) }, // board 02 C: warm and cool felt patches
  uWashB: { value: new THREE.Color(0.92, 1.0, 0.96) },
};

const VERT_HEAD = `varying vec3 vSxPos;
varying vec3 vSxNormal;
#ifdef SX_STIR
uniform vec4 uTrail[${TRAIL}];
uniform int uTrailN;
uniform vec4 uTrailBox;
uniform float uTime;
uniform float uStir;
#endif
`;
const VERT_BODY = `
  vec4 sxw = vec4(transformed, 1.0);
  vec3 sxn = objectNormal;
  #ifdef USE_INSTANCING
    sxw = instanceMatrix * sxw;
    sxn = mat3(instanceMatrix) * sxn;
  #endif
  sxw = modelMatrix * sxw;
  vSxNormal = normalize(mat3(modelMatrix) * sxn);
  #ifdef SX_STIR
  if (uTrailN > 0 && sxw.x > uTrailBox.x && sxw.z > uTrailBox.y && sxw.x < uTrailBox.z && sxw.z < uTrailBox.w) {
    // leaves and stems lean away from a passing wisp and sway, more at the top
    vec2 push = vec2(0.0);
    float shake = 0.0;
    for (int i = 0; i < ${TRAIL}; i++) {
      if (i >= uTrailN) break;
      vec2 d = sxw.xz - uTrail[i].xz;
      float dist = length(d);
      float f = clamp(1.0 - dist / ${REACH.toFixed(1)}, 0.0, 1.0);
      f *= f * uTrail[i].w;
      push += d / max(dist, 0.2) * f;
      shake += f;
    }
    float h = clamp(sxw.y / 1.6, 0.0, 1.0);
    float sway = sin(uTime * 7.0 + sxw.x * 1.7 + sxw.z * 1.3);
    sxw.xz += (push * 0.6 + vec2(sway, cos(uTime * 6.1 + sxw.z * 1.9)) * min(shake, 1.0) * 0.5) * uStir * h;
    sxw.y += min(shake, 1.0) * uStir * 0.25 * h * (0.5 + 0.5 * sway);
    mvPosition = viewMatrix * sxw;
    gl_Position = projectionMatrix * mvPosition;
  }
  #endif
  vSxPos = sxw.xyz;
`;
const FRAG_HEAD = `varying vec3 vSxPos;
varying vec3 vSxNormal;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform int uLightN;
uniform vec4 uLightBox;
uniform vec4 uTrail[${TRAIL}];
uniform vec3 uTrailCol[${TRAIL}];
uniform int uTrailN;
uniform vec4 uTrailBox;
uniform float uRespond;
uniform float uGain;
#ifdef SX_WASH
uniform vec3 uWashA;
uniform vec3 uWashB;
uniform sampler2D uWashTex;
#endif
`;
const FRAG_BODY = `
  {
    #ifdef SX_WASH
      // big soft patches of warmer and cooler felt across the land
      float wn = texture2D(uWashTex, vSxPos.xz * (0.045 / 128.0)).r * 0.6 + texture2D(uWashTex, vSxPos.xz * (0.13 / 128.0) + 0.3).r * 0.4;
      diffuseColor.rgb *= mix(uWashA, uWashB, smoothstep(0.25, 0.75, wn));
    #endif
    if (vSxPos.x > uLightBox.x && vSxPos.z > uLightBox.y && vSxPos.x < uLightBox.z && vSxPos.z < uLightBox.w) {
      vec3 sxL = vec3(0.0);
      vec3 sxN = normalize(vSxNormal);
      for (int i = 0; i < ${MAX_LIGHTS}; i++) {
        if (i >= uLightN) break;
        vec3 d = uLightPos[i].xyz - vSxPos;
        float dist = length(d);
        float f = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
        f *= f;
        float ndl = 0.3 + 0.7 * max(dot(sxN, d / max(dist, 1e-3)), 0.0);
        sxL += uLightCol[i] * f * ndl;
      }
      totalEmissiveRadiance += diffuseColor.rgb * sxL;
    }
    #ifdef SX_RESPOND
    if (uTrailN > 0 && vSxPos.x > uTrailBox.x && vSxPos.z > uTrailBox.y && vSxPos.x < uTrailBox.z && vSxPos.z < uTrailBox.w) {
      float sxR = 0.0;
      vec3 sxC = vec3(0.0);
      for (int i = 0; i < ${TRAIL}; i++) {
        if (i >= uTrailN) break;
        float d = length(uTrail[i].xz - vSxPos.xz);
        float f = clamp(1.0 - d / ${REACH.toFixed(1)}, 0.0, 1.0);
        f *= f * uTrail[i].w;
        sxR += f;
        sxC += uTrailCol[i] * f;
      }
      // it brightens in its own color, with a little of the wisp's light in it
      vec3 tint = sxC / max(sxR, 1e-3);
      totalEmissiveRadiance += (diffuseColor.rgb + tint * 0.12) * min(sxR, 1.4) * uRespond * uGain;
    }
    #endif
  }
`;

/**
 * Adds the small-lights loop to a lit material. `respond` > 0 makes it brighten where a wisp
 * has just been; `stir` (meters) makes it lean and sway too; `wash` lays big color patches.
 */
let phone = false;
/** Phone quality: no color wash on the ground (set before materials compile; they recompile on change). */
export function setFxPhone(on) { phone = on; }

export function patch(m, { respond = 0, stir = 0, wash = false } = {}) {
  if (!m.isMeshStandardMaterial) return m;
  const own = { uGain: { value: respond }, uStir: { value: stir } };
  m.userData.sx = own;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FX, own);
    const defs = (sh.defines ||= {});
    if (respond) defs.SX_RESPOND = '';
    if (stir) defs.SX_STIR = '';
    if (wash && !phone) defs.SX_WASH = '';
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_BODY);
  };
  m.customProgramCacheKey = () => `sx${respond ? '-r' : ''}${stir ? '-s' : ''}${wash && !phone ? '-w' : ''}`;
  return m;
}

// ---------- lamps: still lights, lit by the time of day ----------
const lamps = []; // { pos, color, radius, kind, d }
/** A lamp, window or crystal that lights its surroundings when lamps are on. */
export function addLamp(x, y, z, color, radius, kind = 'lamp') {
  const l = { pos: new THREE.Vector3(x, y, z), color: new THREE.Color(color), radius, kind, d: 0 };
  lamps.push(l);
  return l;
}
export function removeLamp(l) {
  const i = lamps.indexOf(l);
  if (i >= 0) lamps.splice(i, 1);
}

// ---------- the trail: a ring of points shared by every wisp ----------
const ring = Array.from({ length: TRAIL }, () => ({ x: 0, z: 0, age: TRAIL_LIFE, w: 0, col: new THREE.Color() }));
let ringNext = 0;
const near = []; // reused: the wisps sorted by distance
const lampPick = []; // reused: the lamps sorted by distance

const level = { wisp: 1, lamps: 0 };
/** How much wisps and lamps light things right now (read by the wisps' own glow). */
export const fxLevel = level;
/** Called when the time of day changes: how much wisps and lamps light things. */
export function setFxLight({ wisp, lamps: lampLevel, respond }) {
  level.wisp = wisp;
  level.lamps = lampLevel;
  FX.uRespond.value = respond;
}

/**
 * Once a frame. `people` is any iterable of { root, color: THREE.Color-ish, speed, fx } where
 * fx is a small scratch object the person keeps (made on first use). `focus` is where the
 * camera looks; `phone` halves the work.
 */
export function stepFx(people, focus, dt, t, phone) {
  FX.uTime.value = t;
  // wisps drop trail points while they move
  near.length = 0;
  for (const a of people) {
    if (a.kind !== 'wisp' || !a.root.visible) continue;
    const s = (a.fx ||= { trailT: Math.random() * TRAIL_EVERY, col: new THREE.Color(), hex: null, lx: 1e9, lz: 1e9, d: 0, strength: 1 });
    if (s.hex !== a.color) { s.hex = a.color; s.col.set(a.color); }
    s.trailT -= dt;
    const p = a.root.position;
    if (s.trailT <= 0 && Math.hypot(p.x - s.lx, p.z - s.lz) > 0.35) {
      s.trailT = TRAIL_EVERY;
      s.lx = p.x; s.lz = p.z;
      const r = ring[ringNext];
      ringNext = (ringNext + 1) % TRAIL;
      r.x = p.x; r.z = p.z; r.age = 0; r.col.copy(s.col);
    }
    s.d = (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2;
    near.push(a);
  }
  // live trail points go first; a box around them lets far-off shaders skip the loop
  let n = 0;
  const box = FX.uTrailBox.value.set(1e9, 1e9, -1e9, -1e9);
  const cap = phone ? TRAIL / 2 : TRAIL;
  for (let k = 0; k < TRAIL && n < cap; k++) {
    const r = ring[(ringNext - 1 - k + TRAIL * 2) % TRAIL]; // newest first
    r.w = Math.max(0, 1 - r.age / TRAIL_LIFE);
    if (r.w <= 0.01) continue;
    FX.uTrailCol.value[n].copy(r.col);
    FX.uTrail.value[n++].set(r.x, 0, r.z, r.w * (0.55 + 0.45 * Math.min(1, level.wisp)));
    box.x = Math.min(box.x, r.x - REACH); box.y = Math.min(box.y, r.z - REACH);
    box.z = Math.max(box.z, r.x + REACH); box.w = Math.max(box.w, r.z + REACH);
  }
  for (const r of ring) r.age += dt;
  FX.uTrailN.value = n;

  // small lights: the wisps nearest to where you look, then the nearest lamps
  near.sort((a, b) => a.fx.d - b.fx.d);
  const maxL = phone ? MAX_LIGHTS / 2 : MAX_LIGHTS;
  let L = 0;
  const wispSlots = Math.min(near.length, phone ? WISP_SLOTS / 2 : WISP_SLOTS);
  for (let i = 0; i < wispSlots; i++) {
    const a = near[i], p = a.root.position;
    FX.uLightPos.value[L].set(p.x, 1.2, p.z, 5.5);
    FX.uLightCol.value[L].copy(a.fx.col).multiplyScalar(level.wisp * 0.9 * (a.fx.strength ?? 1));
    L++;
  }
  if (level.lamps > 0.01) {
    lampPick.length = 0;
    for (const l of lamps) { l.d = (l.pos.x - focus.x) ** 2 + (l.pos.z - focus.z) ** 2; lampPick.push(l); }
    lampPick.sort((a, b) => a.d - b.d);
    for (let i = 0; i < lampPick.length && L < maxL; i++) {
      const l = lampPick[i];
      const k = l.kind === 'crystal' ? Math.max(0.35, level.lamps) : level.lamps;
      FX.uLightPos.value[L].set(l.pos.x, l.pos.y, l.pos.z, l.radius);
      FX.uLightCol.value[L].copy(l.color).multiplyScalar(k * 1.1);
      L++;
    }
  }
  FX.uLightN.value = L;
  const lb = FX.uLightBox.value.set(1e9, 1e9, -1e9, -1e9);
  for (let i = 0; i < L; i++) {
    const p = FX.uLightPos.value[i];
    lb.x = Math.min(lb.x, p.x - p.w); lb.y = Math.min(lb.y, p.z - p.w);
    lb.z = Math.max(lb.z, p.x + p.w); lb.w = Math.max(lb.w, p.z + p.w);
  }
}
