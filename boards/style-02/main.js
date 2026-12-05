import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { DIRECTIONS, VIEW, BLUR } from './styles.js';
import { buildWorld, applyGlow } from './kit.js';
import { makeWisps, stepWisps, disposeWisps } from './wisps.js';
import { FX, OUTLINE } from './lightfx.js';

const viewport = document.getElementById('viewport');
const state = {
  dir: 'A',
  light: 'falls', // glow | falls | answers
  time: 'evening', // morning | evening
  evening: 'dusk', // dusk | blue
  phone: matchMedia('(pointer: coarse)').matches,
};
const QUALITY = {
  desktop: { dpr: 2, samples: 4, shadowMap: 2048, ao: true, bloom: true, kuwahara: true },
  phone: { dpr: 1, samples: 2, shadowMap: 1024, ao: false, bloom: false, kuwahara: false },
};

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
viewport.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.5, 700);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.castShadow = true;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
scene.add(hemi);
const sunDir = new THREE.Vector3();

// ---------- camera controls ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 7;
controls.maxDistance = 150;
controls.minPolarAngle = 0.3;
controls.maxPolarAngle = 1.12;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
const focus = new THREE.Vector3(...VIEW.house);
controls.target.copy(focus);
camera.position.copy(focus).add(new THREE.Vector3().setFromSphericalCoords(34, 0.88, Math.PI / 4));
let zoomGoal = null;
renderer.domElement.addEventListener('wheel', () => (zoomGoal = null), { passive: true });
renderer.domElement.addEventListener('touchstart', (e) => { if (e.touches.length > 1) zoomGoal = null; }, { passive: true });

// tap or click the ground to glide there
const ray = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 450;
  down = null;
  if (moved > 7 || !quick) return;
  const rect = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(groundPlane, hit)) return;
  focus.set(THREE.MathUtils.clamp(hit.x, -60, 30), 0, THREE.MathUtils.clamp(hit.z, -60, 30));
});

// ---------- post-processing ----------
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null }, sat: { value: 1 }, con: { value: 1 }, warm: { value: 0 }, vig: { value: 0 },
    lift: { value: new THREE.Color(0, 0, 0) }, paper: { value: 0 }, grain: { value: 0 }, time: { value: 0 }, dpr: { value: 1 },
    hatch: { value: 0 }, ink: { value: new THREE.Color(0, 0, 0) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, warm, vig, paper, grain, time, dpr, hatch; uniform vec3 lift, ink; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, sat);
      col = (col - 0.5) * con + 0.5;
      col += vec3(warm, warm * 0.35, -warm);
      col += lift * (1.0 - smoothstep(0.0, 0.55, l));
      if (hatch > 0.0) {
        // ink hatching in the shadows, drawn on the screen like a pen would
        vec2 hp = gl_FragCoord.xy / dpr;
        float line = abs(fract((hp.x + hp.y) / 5.0) - 0.5);
        float dark = 1.0 - smoothstep(0.2, 0.4, l);
        col = mix(col, ink, hatch * dark * (1.0 - smoothstep(0.1, 0.22, line)));
      }
      if (paper > 0.0) {
        vec2 px = gl_FragCoord.xy / dpr;
        float tooth = noise(px * 0.9) * 0.55 + noise(px * 0.23) * 0.3 + noise(px * vec2(0.04, 0.3)) * 0.15;
        col *= 1.0 - paper * 0.11 * tooth;
        col = mix(col, col * vec3(1.0, 0.975, 0.93), paper * 0.5);
      }
      col += (hash(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) * grain;
      vec2 d = vUv - 0.5;
      col *= 1.0 - dot(d, d) * vig * 2.2;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

// Kuwahara: flattens color into brush-like patches (the gouache look). Desktop only.
const KuwaharaShader = {
  uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() } },
  vertexShader: FinishShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 texel; varying vec2 vUv;
    #define R 3
    void main(){
      vec3 m[4]; vec3 s[4];
      for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
      for (int j = 0; j <= R; j++) for (int i = 0; i <= R; i++) {
        vec3 c;
        c = texture2D(tDiffuse, vUv + vec2(-i, -j) * texel).rgb; m[0] += c; s[0] += c * c;
        c = texture2D(tDiffuse, vUv + vec2( i, -j) * texel).rgb; m[1] += c; s[1] += c * c;
        c = texture2D(tDiffuse, vUv + vec2( i,  j) * texel).rgb; m[2] += c; s[2] += c * c;
        c = texture2D(tDiffuse, vUv + vec2(-i,  j) * texel).rgb; m[3] += c; s[3] += c * c;
      }
      float n = float((R + 1) * (R + 1));
      float best = 1e9; vec3 col = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        vec3 mu = m[k] / n;
        vec3 v = abs(s[k] / n - mu * mu);
        float sv = v.r + v.g + v.b;
        if (sv < best) { best = sv; col = mu; }
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

let composer, ao, bloom, kuwa, tiltH, tiltV, finish, dpr = 1;
function buildComposer() {
  composer?.dispose();
  const S = DIRECTIONS[state.dir];
  const q = state.phone ? QUALITY.phone : QUALITY.desktop;
  dpr = Math.min(devicePixelRatio, q.dpr, S.post.kuwahara && q.kuwahara ? 1.5 : 9);
  renderer.setPixelRatio(dpr);
  const { clientWidth: w, clientHeight: h } = viewport;
  const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: q.samples });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  ao = null;
  if (q.ao && S.post.ao) {
    ao = new GTAOPass(scene, camera, w, h);
    ao.updateGtaoMaterial({ radius: 0.9 });
    ao.blendIntensity = 1;
    // corner shading must not see glows, halos, mist or water rings
    const hide = ao._overrideVisibility.bind(ao);
    ao._overrideVisibility = () => {
      hide();
      scene.traverse((o) => {
        if ((o.isSprite || (o.isMesh && o.material.transparent)) && o.visible) { o.visible = false; ao._visibilityCache.push(o); }
      });
    };
    composer.addPass(ao);
  }
  bloom = q.bloom ? new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.55, 0.82) : null;
  if (bloom) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  kuwa = null;
  if (q.kuwahara && S.post.kuwahara) {
    kuwa = new ShaderPass(KuwaharaShader);
    composer.addPass(kuwa);
  }
  tiltH = new ShaderPass(HorizontalTiltShiftShader);
  tiltV = new ShaderPass(VerticalTiltShiftShader);
  tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.5;
  composer.addPass(tiltH);
  composer.addPass(tiltV);
  finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
  sun.shadow.mapSize.setScalar(q.shadowMap);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  resize();
  applyTime();
}

function resize() {
  const { clientWidth: w, clientHeight: h } = viewport;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (kuwa) kuwa.uniforms.texel.value.set(1 / (w * dpr), 1 / (h * dpr)).multiplyScalar(Math.max(1, dpr * 0.8));
  finish.uniforms.dpr.value = dpr;
}
new ResizeObserver(() => composer && resize()).observe(viewport);

// ---------- the world for the current direction ----------
let world = null, wisps = [];
function buildDirection() {
  if (world) {
    scene.remove(world.root);
    world.root.traverse((o) => o.geometry?.dispose());
    for (const m of world.mats.list) m.dispose();
    disposeWisps(wisps, scene);
  }
  const S = DIRECTIONS[state.dir];
  FX.uWashA.value.setRGB(...S.wash[0]);
  FX.uWashB.value.setRGB(...S.wash[1]);
  world = buildWorld(S);
  scene.add(world.root);
  wisps = makeWisps(S, scene, world.mats.outline);
  buildComposer();
}

const L = () => {
  const S = DIRECTIONS[state.dir];
  return S.times[state.time === 'morning' ? 'morning' : state.evening];
};

function applyTime() {
  const S = DIRECTIONS[state.dir];
  const T = L();
  renderer.toneMappingExposure = T.exposure;
  sun.color.set(T.sun.color);
  sun.intensity = T.sun.intensity;
  sunDir.setFromSphericalCoords(1, Math.PI / 2 - T.sun.elevation, T.sun.azimuth);
  hemi.color.set(T.hemi.sky);
  hemi.groundColor.set(T.hemi.ground);
  hemi.intensity = T.hemi.intensity;
  scene.environmentIntensity = T.env ?? 0.3;
  scene.background = new THREE.Color(T.sky);
  scene.fog = new THREE.Fog(T.sky, T.fog[0], T.fog[1]);
  const g = finish.uniforms;
  g.sat.value = T.grade.sat;
  g.con.value = T.grade.con;
  g.warm.value = T.grade.warm;
  g.vig.value = T.grade.vig;
  g.lift.value.set(T.grade.lift);
  g.paper.value = S.post.paper;
  g.grain.value = S.post.grain;
  g.hatch.value = S.post.hatch || 0;
  if (S.outline) g.ink.value.set(S.outline.color);
  if (bloom) {
    bloom.strength = T.bloom;
    bloom.enabled = T.bloom > 0.01;
  }
  applyGlow(world.mats, T);
  FX.uBio.value = T.bio;
  FX.uRespond.value = state.light === 'answers' ? 1 : 0;
  // lamps, the tent and the house windows: lights 4 and up (0–3 are the wisps)
  world.dyn.lights.forEach((l, i) => {
    const k = l.kind === 'crystal' ? Math.max(0.35, T.lamps) : T.lamps;
    FX.uLightPos.value[4 + i].set(l.pos.x, l.pos.y, l.pos.z, l.radius);
    FX.uLightCol.value[4 + i].copy(l.color).multiplyScalar(k * 1.1);
  });
  for (const sp of world.dyn.glows) sp.material.opacity = (sp.userData.kind === 'crystal' ? 0.5 + T.lamps * 0.4 : T.lamps * 0.75);
  for (const m of world.dyn.mist) {
    m.material.opacity = T.mist * 0.22;
    m.material.color.set(T.sky).lerp(new THREE.Color('#ffffff'), state.time === 'morning' ? 0.6 : state.evening === 'blue' ? 0.08 : 0.25);
  }
  if (world.dyn.motes) world.dyn.motes.material.opacity = 0.2 + Math.min(1, T.bio) * 0.8;
}

// ---------- UI hooks (the board page calls these) ----------
const views = { house: VIEW.house, plaza: VIEW.plaza, block: VIEW.blockTarget };
window.board = {
  setDirection(k) { state.dir = k; buildDirection(); },
  setLight(k) { state.light = k; applyTime(); },
  setEvening(k) { state.evening = k; state.time = 'evening'; applyTime(); },
  setTime(k) { state.time = k; applyTime(); },
  setPhone(on) { state.phone = on; buildComposer(); },
  view(which) {
    focus.set(...views[which]);
    zoomGoal = which === 'block' ? VIEW.block : VIEW.close;
  },
  state,
};

// ---------- loop ----------
const clock = new THREE.Timer();
const stats = document.getElementById('stats');
let ema = 16, statT = 0;
const tmp = new THREE.Vector3();
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

function followShadow(target, dist) {
  const half = THREE.MathUtils.clamp(dist * 0.85, 16, 110);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -half;
  cam.right = cam.top = half;
  cam.near = 1;
  cam.far = 500;
  cam.updateProjectionMatrix();
  const texel = (half * 2) / sun.shadow.mapSize.x;
  const tx = Math.round(target.x / texel) * texel, tz = Math.round(target.z / texel) * texel;
  sun.target.position.set(tx, 0, tz);
  sun.position.set(tx, 0, tz).addScaledVector(sunDir, 200);
  sun.shadow.radius = dist < 40 ? 3 : 1.5;
}

function frame(now) {
  clock.update(now);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsed();
  const S = DIRECTIONS[state.dir];
  const T = L();

  stepWisps(wisps, dt, t, S, T, state.light, 0);

  // camera: glide the focus and the zoom
  const offset = tmp.subVectors(camera.position, controls.target);
  let dist = offset.length();
  if (zoomGoal !== null) {
    const nd = dist + (zoomGoal - dist) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(nd - zoomGoal) < 0.05) zoomGoal = null;
    camera.position.copy(controls.target).add(offset.setLength(nd));
    dist = nd;
  }
  const delta = focus.clone().sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 3.5));
  controls.target.add(delta);
  camera.position.add(delta);
  controls.update();
  followShadow(controls.target, dist);
  if (S.outline) OUTLINE.uOutline.value = Math.min(S.outline.width * dist, 0.13);
  if (world.mats.creases) world.mats.creases.opacity = 1 - smooth(35, 110, dist) * 0.65;

  // miniature blur: only when zoomed out
  const blur = BLUR * smooth(VIEW.blurFrom, VIEW.blurTo, dist);
  tiltH.enabled = tiltV.enabled = blur > 0.05;
  tiltH.uniforms.h.value = blur / viewport.clientWidth;
  tiltV.uniforms.v.value = blur / viewport.clientHeight;

  // small life: fountain, mist, motes
  for (const r of world.dyn.ripples) {
    const ph = (t * 0.45 + r.userData.phase) % 1;
    r.scale.setScalar(0.8 + ph * 1.2);
    r.material.opacity = 0.35 * (1 - ph);
  }
  if (world.dyn.spout) world.dyn.spout.scale.y = 1 + Math.sin(t * 9) * 0.06;
  world.dyn.mist.forEach((m, i) => m.material.map.offset.set(t * 0.004 * (i + 1), t * 0.0025 * (2 - i)));
  if (world.dyn.motes) {
    const p = world.dyn.motes.geometry.attributes.position, b = world.dyn.motes.geometry.userData.base;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, b[i * 3] + Math.sin(t * 0.3 + i) * 0.6, b[i * 3 + 1] + Math.sin(t * 0.7 + i * 1.7) * 0.35, b[i * 3 + 2] + Math.cos(t * 0.25 + i * 0.6) * 0.6);
    p.needsUpdate = true;
  }
  finish.uniforms.time.value = t;

  renderer.info.reset();
  composer.render(dt);

  ema += (dt * 1000 - ema) * 0.05;
  statT += dt;
  if (statT > 0.5) {
    statT = 0;
    stats.textContent = `${ema.toFixed(1)} ms · ${renderer.info.render.calls} draws · ${Math.round(renderer.info.render.triangles / 1000)}k tris · ${state.phone ? 'phone' : 'desktop'} quality`;
  }
  requestAnimationFrame(frame);
}

buildDirection();
requestAnimationFrame(frame);
