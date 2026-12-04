import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { buildWorld, applyLookToMaterials, updateHouses } from './world.js';
import { makeAvatar, dress, stepAvatar } from './avatars.js';
import { LOOKS, MINIATURE, FEEL } from './looks.js';

const viewport = document.getElementById('viewport');
const state = {
  look: 'A',
  people: 'grownup',
  miniature: 'light',
  phone: matchMedia('(pointer: coarse)').matches,
};

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
viewport.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FEEL.fov, 1, 0.5, 600);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -48;
sun.shadow.camera.right = sun.shadow.camera.top = 48;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
scene.add(hemi);

const { houses, fountain, ball } = buildWorld(scene);

// ---------- people ----------
const player = makeAvatar(scene, { skin: '#d9a07a', shirt: '#2f7d6d', pants: '#2f3a4f', shoes: '#3a2a20', hair: '#2b1d14', body: 'slim' }, state.people, -9.5, -7.2);
const neighbours = [
  { a: makeAvatar(scene, { skin: '#8d5a3b', shirt: '#e0a43c', pants: '#5b4b3a', shoes: '#222', hair: '#121212', body: 'broad' }, state.people, -1.5, 3.2), zone: [-4.4, 4.4, -4.4, 4.4] },
  { a: makeAvatar(scene, { skin: '#f0c8a8', shirt: '#b8577a', pants: '#3a4a5a', shoes: '#4a3a30', hair: '#b5763a', body: 'slim' }, state.people, 10, -6.8), zone: [7, 16.5, -7.6, -6.4] },
];
const everyone = [player, ...neighbours.map((n) => n.a)];
for (const n of neighbours) n.wait = 1 + Math.random() * 3;

const marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.06;
scene.add(marker);
let markerT = 1;

// ---------- camera controls ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 7;
controls.maxDistance = 95;
controls.minPolarAngle = 0.3;
controls.maxPolarAngle = 1.15;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
const blockCenter = new THREE.Vector3(-3, 0, -3);
controls.target.copy(blockCenter);
camera.position.set(blockCenter.x + 20, 44, blockCenter.z + 42);
let zoomGoal = null;
renderer.domElement.addEventListener('wheel', () => (zoomGoal = null), { passive: true });
renderer.domElement.addEventListener('touchstart', (e) => { if (e.touches.length > 1) zoomGoal = null; }, { passive: true });

// tap or click the ground to walk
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
  hit.x = THREE.MathUtils.clamp(hit.x, -45, 45);
  hit.z = THREE.MathUtils.clamp(hit.z, -45, 45);
  player.target = hit.setY(0);
  marker.position.set(hit.x, 0.06, hit.z);
  markerT = 0;
});

// ---------- post-processing ----------
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1 }, con: { value: 1 }, warm: { value: 0 }, vig: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, warm, vig; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, sat);
      col = (col - 0.5) * con + 0.5;
      col += vec3(warm, warm * 0.35, -warm);
      vec2 d = vUv - 0.5;
      col *= 1.0 - dot(d, d) * vig * 2.2;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};

let composer, ao, tiltH, tiltV, grade;
function buildComposer() {
  composer?.dispose();
  const dpr = state.phone ? 1 : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  const { clientWidth: w, clientHeight: h } = viewport;
  const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: state.phone ? 2 : 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  ao = null;
  if (!state.phone) {
    ao = new GTAOPass(scene, camera, w, h);
    composer.addPass(ao);
  }
  composer.addPass(new OutputPass());
  tiltH = new ShaderPass(HorizontalTiltShiftShader);
  tiltV = new ShaderPass(VerticalTiltShiftShader);
  tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.5;
  composer.addPass(tiltH);
  composer.addPass(tiltV);
  grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  sun.shadow.mapSize.setScalar(state.phone ? 1024 : 2048);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  resize();
  applyLook();
}

function resize() {
  const { clientWidth: w, clientHeight: h } = viewport;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(() => composer && resize()).observe(viewport);

// ---------- looks ----------
const TONES = { aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping };
function applyLook() {
  const L = LOOKS[state.look];
  renderer.toneMapping = TONES[L.tone];
  renderer.toneMappingExposure = L.exposure;
  sun.color.set(L.sun.color);
  sun.intensity = L.sun.intensity;
  sun.shadow.radius = L.sun.softness;
  const dir = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - L.sun.elevation, L.sun.azimuth);
  sun.position.copy(dir.multiplyScalar(110));
  sun.target.position.set(0, 0, 0);
  hemi.color.set(L.hemi.sky);
  hemi.groundColor.set(L.hemi.ground);
  hemi.intensity = L.hemi.intensity;
  scene.environmentIntensity = L.env;
  scene.background = new THREE.Color(L.sky);
  scene.fog = new THREE.Fog(L.sky, 120, 330);
  if (ao) {
    ao.updateGtaoMaterial({ radius: L.ao.radius });
    ao.blendIntensity = L.ao.blend;
  }
  Object.assign(grade.uniforms.sat, { value: L.grade.sat });
  grade.uniforms.con.value = L.grade.con;
  grade.uniforms.warm.value = L.grade.warm;
  grade.uniforms.vig.value = L.grade.vig;
  applyLookToMaterials(L);
}

// ---------- UI hooks (the board page calls these) ----------
window.board = {
  setLook(k) { state.look = k; applyLook(); },
  setPeople(k) {
    state.people = k;
    for (const a of everyone) dress(a, k);
    applyLook();
  },
  setMiniature(k) { state.miniature = k; },
  setPhone(on) { state.phone = on; buildComposer(); },
  zoom(which) { zoomGoal = which === 'close' ? FEEL.closeDistance : FEEL.farDistance; },
  state,
};

// ---------- loop ----------
const clock = new THREE.Clock();
const stats = document.getElementById('stats');
let ema = 16, statT = 0;
const tmp = new THREE.Vector3();
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  stepAvatar(player, dt, FEEL.walkSpeed);
  for (const n of neighbours) {
    if (!n.a.target) {
      n.wait -= dt;
      if (n.wait <= 0) {
        const [x0, x1, z0, z1] = n.zone;
        const p = new THREE.Vector3(x0 + Math.random() * (x1 - x0), 0, z0 + Math.random() * (z1 - z0));
        if (p.length() < 2.8 && n.zone[0] < 0) p.setLength(3.2);
        n.a.target = p;
        n.wait = 2 + Math.random() * 4;
      }
    }
    stepAvatar(n.a, dt, FEEL.neighbourSpeed);
  }

  // camera: ease the zoom, follow you when close, frame the block when far
  const offset = tmp.subVectors(camera.position, controls.target);
  let dist = offset.length();
  if (zoomGoal !== null) {
    const nd = dist + (zoomGoal - dist) * (1 - Math.exp(-dt * FEEL.zoomEase));
    if (Math.abs(nd - zoomGoal) < 0.05) zoomGoal = null;
    camera.position.copy(controls.target).add(offset.setLength(nd));
    dist = nd;
  }
  const followW = 1 - smooth(30, 55, dist);
  const want = blockCenter.clone().lerp(player.root.position.clone().setY(0.9), followW);
  const delta = want.sub(controls.target).multiplyScalar(1 - Math.exp(-dt * FEEL.follow));
  controls.target.add(delta);
  camera.position.add(delta);
  controls.update();

  const closeness = 1 - smooth(FEEL.cutawayFrom, FEEL.cutawayTo, dist);
  updateHouses(houses, camera, closeness, dt);

  // miniature blur: only when zoomed out
  const blur = MINIATURE[state.miniature] * smooth(FEEL.blurFrom, FEEL.blurTo, dist);
  tiltH.enabled = tiltV.enabled = blur > 0.05;
  tiltH.uniforms.h.value = blur / viewport.clientWidth;
  tiltV.uniforms.v.value = blur / viewport.clientHeight;

  // small life: fountain ripples, the plaza ball, the walk marker
  for (const r of fountain.ripples) {
    const ph = (t * 0.45 + r.userData.phase) % 1;
    r.scale.setScalar(0.8 + ph * 1.2);
    r.material.opacity = 0.35 * (1 - ph);
  }
  fountain.spout.scale.y = 1 + Math.sin(t * 9) * 0.06;
  ball.position.y = 0.22 + Math.abs(Math.sin(t * 2.2)) * 0.08;
  markerT = Math.min(1, markerT + dt * 1.6);
  marker.scale.setScalar(0.6 + markerT * 1.1);
  marker.material.opacity = 0.9 * (1 - markerT);

  renderer.info.reset();
  composer.render(dt);

  ema += (dt * 1000 - ema) * 0.05;
  statT += dt;
  if (statT > 0.5) {
    statT = 0;
    stats.textContent = `${ema.toFixed(1)} ms · ${renderer.info.render.calls} draws · ${state.phone ? 'phone' : 'desktop'} quality`;
  }
  requestAnimationFrame(frame);
}

buildComposer();
document.dispatchEvent(new CustomEvent('board-ready'));
requestAnimationFrame(frame);
