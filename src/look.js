// Light, color and post-processing. Look C from style board 01 (golden warmth),
// in three times of day. All the look's values live in TIMES.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { tintMaterials } from './world/props.js';
import { QUALITY } from './config.js';

export const TIMES = {
  morning: {
    label: 'Morning',
    exposure: 1.0,
    sun: { color: '#ffd6a6', intensity: 2.7, azimuth: 1.1, elevation: 0.5 },
    hemi: { sky: '#c4d6ef', ground: '#7a6a52', intensity: 0.65 },
    env: 0.35, ao: 0.8,
    grade: { sat: 1.08, con: 1.04, warm: 0.03, vig: 0.34 },
    sky: '#ecd8c0', fog: [180, 520],
    tints: { grass: '#fff2d6', meadow: '#ffecd0' },
    glow: 0.4, bloom: 0.15,
  },
  afternoon: {
    label: 'Afternoon',
    exposure: 1.0,
    sun: { color: '#ffc48c', intensity: 3.2, azimuth: 3.9, elevation: 0.58 }, // a bit higher than the board's: long shadows hide your build
    hemi: { sky: '#9cb5dc', ground: '#6a4b3a', intensity: 0.5 },
    env: 0.28, ao: 0.85,
    grade: { sat: 1.12, con: 1.08, warm: 0.045, vig: 0.4 },
    sky: '#e7c9a6', fog: [180, 520],
    tints: { grass: '#fff0c8', meadow: '#ffe9c0' },
    glow: 0.8, bloom: 0.2,
  },
  evening: {
    label: 'Evening',
    exposure: 1.15,
    sun: { color: '#ff9455', intensity: 1.5, azimuth: 4.7, elevation: 0.16 },
    hemi: { sky: '#6d7cae', ground: '#3d302c', intensity: 0.7 },
    env: 0.18, ao: 0.9,
    grade: { sat: 1.1, con: 1.06, warm: 0.03, vig: 0.5 },
    sky: '#8e7fa2', fog: [140, 440],
    tints: { grass: '#e9e0d0', meadow: '#e2d8cc' },
    glow: 3.2, bloom: 0.75,
  },
};

/** Morning, afternoon or evening from the player's own clock. */
export function timeFromClock(d = new Date()) {
  const h = d.getHours();
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 18 ? 'afternoon' : 'evening';
}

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

export function createLook(renderer, scene, camera, viewport) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
  scene.add(hemi);

  const st = { time: 'afternoon', phone: false, composer: null, ao: null, bloom: null, tiltH: null, tiltV: null, grade: null, sunDir: new THREE.Vector3() };

  function build() {
    st.composer?.dispose();
    const q = st.phone ? QUALITY.phone : QUALITY.desktop;
    const dpr = Math.min(devicePixelRatio, q.dpr);
    renderer.setPixelRatio(dpr);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: q.samples });
    const c = new EffectComposer(renderer, rt);
    c.addPass(new RenderPass(scene, camera));
    st.ao = q.ao ? new GTAOPass(scene, camera, w, h) : null;
    if (st.ao) { st.ao.updateGtaoMaterial({ radius: 0.7 }); c.addPass(st.ao); }
    st.bloom = q.bloom ? new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.6, 0.85) : null;
    if (st.bloom) c.addPass(st.bloom);
    c.addPass(new OutputPass());
    st.tiltH = new ShaderPass(HorizontalTiltShiftShader);
    st.tiltV = new ShaderPass(VerticalTiltShiftShader);
    st.tiltH.uniforms.r.value = st.tiltV.uniforms.r.value = 0.5;
    c.addPass(st.tiltH);
    c.addPass(st.tiltV);
    st.grade = new ShaderPass(GradeShader);
    c.addPass(st.grade);
    st.composer = c;
    sun.shadow.mapSize.setScalar(q.shadowMap);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    resize();
    setTime(st.time);
  }

  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    renderer.setSize(w, h, false);
    st.composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setTime(name) {
    st.time = name;
    const L = TIMES[name];
    renderer.toneMappingExposure = L.exposure;
    sun.color.set(L.sun.color);
    sun.intensity = L.sun.intensity;
    st.sunDir.setFromSphericalCoords(1, Math.PI / 2 - L.sun.elevation, L.sun.azimuth);
    hemi.color.set(L.hemi.sky);
    hemi.groundColor.set(L.hemi.ground);
    hemi.intensity = L.hemi.intensity;
    scene.environmentIntensity = L.env;
    scene.background = new THREE.Color(L.sky);
    scene.fog = new THREE.Fog(L.sky, L.fog[0], L.fog[1]);
    if (st.ao) st.ao.blendIntensity = L.ao;
    if (st.bloom) st.bloom.strength = L.bloom;
    Object.assign(st.grade.uniforms.sat, { value: L.grade.sat });
    st.grade.uniforms.con.value = L.grade.con;
    st.grade.uniforms.warm.value = L.grade.warm;
    st.grade.uniforms.vig.value = L.grade.vig;
    tintMaterials(L);
  }

  /** Shadows cover what the camera sees: tight and sharp up close, wide when zoomed out. */
  function followShadow(target, dist) {
    const half = THREE.MathUtils.clamp(dist * 0.9, 18, 140);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = 1;
    cam.far = 600;
    cam.updateProjectionMatrix();
    // snap to the shadow map's texel grid so shadows don't shimmer while the camera glides
    const texel = (half * 2) / sun.shadow.mapSize.x;
    const tx = Math.round(target.x / texel) * texel, tz = Math.round(target.z / texel) * texel;
    sun.target.position.set(tx, 0, tz);
    sun.position.set(tx, 0, tz).addScaledVector(st.sunDir, 250);
  }

  function setBlur(px) {
    const on = px > 0.05;
    st.tiltH.enabled = st.tiltV.enabled = on;
    st.tiltH.uniforms.h.value = px / viewport.clientWidth;
    st.tiltV.uniforms.v.value = px / viewport.clientHeight;
  }

  return {
    st, build, resize, setTime, followShadow, setBlur,
    setPhone(on) { st.phone = on; build(); },
    render(dt) { st.composer.render(dt); },
  };
}
