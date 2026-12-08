// Light, color and post-processing: style board 02, look C (felt and clay), in three times of
// day: a soft morning, the golden afternoon and golden dusk with the lamps lit.
// All the look's values live in TIMES.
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
import { lightGlows, setCraftQuality } from './world/craft.js';
import { setFxLight, stepFx } from './world/lightfx.js';
import { QUALITY } from './config.js';

// sun: color, intensity, where it stands (radians). hemi: sky light (its color is the color of
// shadows). grade: the finishing pass (lift tints the darks). glow: lamps and windows (0 day,
// 1 lit). lamps: how much lamplight falls around them. wisp: how much a wisp's light shows.
export const TIMES = {
  morning: {
    label: 'Morning',
    exposure: 1.0,
    sun: { color: '#ffe8c8', intensity: 2.7, azimuth: 1.0, elevation: 0.68 },
    hemi: { sky: '#cfdcf2', ground: '#a8946e', intensity: 0.75 },
    env: 0.4, ao: 1,
    grade: { sat: 1.08, con: 1.02, warm: 0.025, vig: 0.34, lift: '#14100c' },
    sky: '#eee0c8', fog: [130, 440],
    glow: 0.3, lamps: 0, wisp: 0.35, bloom: 0.15,
  },
  afternoon: {
    label: 'Afternoon',
    exposure: 1.0,
    sun: { color: '#ffd7a0', intensity: 2.9, azimuth: 3.9, elevation: 0.6 }, // fairly high: long shadows hide your build
    hemi: { sky: '#c4d2ee', ground: '#a48a62', intensity: 0.72 },
    env: 0.35, ao: 1,
    grade: { sat: 1.1, con: 1.03, warm: 0.035, vig: 0.38, lift: '#16100a' },
    sky: '#ecd5b2', fog: [130, 440],
    glow: 0.45, lamps: 0, wisp: 0.5, bloom: 0.18,
  },
  evening: {
    label: 'Dusk',
    exposure: 1.0,
    sun: { color: '#ffa060', intensity: 2.0, azimuth: 5.7, elevation: 0.34 },
    hemi: { sky: '#8c86c4', ground: '#5c4636', intensity: 0.7 },
    env: 0.25, ao: 1,
    grade: { sat: 1.1, con: 1.04, warm: 0.04, vig: 0.46, lift: '#1c0e24' },
    sky: '#d9a283', fog: [80, 320], // closer than the others: the golden haze is the dusk
    glow: 1.3, lamps: 1.0, wisp: 1.0, bloom: 0.3,
  },
};

/** Morning, afternoon or evening from the player's own clock. */
export function timeFromClock(d = new Date()) {
  const h = d.getHours();
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 18 ? 'afternoon' : 'evening';
}

// The finishing pass: saturation, contrast, warmth, lifted darks, a fine grain, a vignette.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, sat: { value: 1 }, con: { value: 1 }, warm: { value: 0 }, vig: { value: 0 },
    lift: { value: new THREE.Color(0, 0, 0) }, grain: { value: 0.035 }, time: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, warm, vig, grain, time; uniform vec3 lift; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, sat);
      col = (col - 0.5) * con + 0.5;
      col += vec3(warm, warm * 0.35, -warm);
      col += lift * (1.0 - smoothstep(0.0, 0.55, l));
      if (grain > 0.0) col += (hash(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) * grain;
      vec2 d = vUv - 0.5;
      col *= 1.0 - dot(d, d) * vig * 2.2;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};

export function createLook(renderer, scene, camera, viewport) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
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

  const st = { time: 'afternoon', phone: false, halos: null, composer: null, ao: null, bloom: null, tiltH: null, tiltV: null, grade: null, sunDir: new THREE.Vector3() };

  function build() {
    st.composer?.dispose();
    const q = st.phone ? QUALITY.phone : QUALITY.desktop;
    setCraftQuality(st.phone);
    const dpr = Math.min(devicePixelRatio, q.dpr);
    renderer.setPixelRatio(dpr);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: q.samples });
    const c = new EffectComposer(renderer, rt);
    c.addPass(new RenderPass(scene, camera));
    st.ao = q.ao ? new GTAOPass(scene, camera, w, h) : null;
    if (st.ao) {
      st.ao.updateGtaoMaterial({ radius: 0.9 });
      // corner shading must not see glows, halos, ripples or trails (they'd come out as dark smudges)
      const hide = st.ao._overrideVisibility.bind(st.ao);
      st.ao._overrideVisibility = () => {
        hide();
        scene.traverseVisible((o) => {
          if ((o.isSprite || o.isPoints || ((o.isMesh || o.isLine) && o.material.transparent)) && o.visible) { o.visible = false; st.ao._visibilityCache.push(o); }
        });
      };
      c.addPass(st.ao);
    }
    st.bloom = q.bloom ? new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.6, 0.85) : null;
    if (st.bloom) c.addPass(st.bloom);
    c.addPass(new OutputPass());
    st.tiltH = new ShaderPass(HorizontalTiltShiftShader);
    st.tiltV = new ShaderPass(VerticalTiltShiftShader);
    st.tiltH.uniforms.r.value = st.tiltV.uniforms.r.value = 0.5;
    c.addPass(st.tiltH);
    c.addPass(st.tiltV);
    st.grade = new ShaderPass(GradeShader);
    st.grade.uniforms.grain.value = st.phone ? 0 : 0.035; // film grain: desktop only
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
    const g = st.grade.uniforms;
    g.sat.value = L.grade.sat;
    g.con.value = L.grade.con;
    g.warm.value = L.grade.warm;
    g.vig.value = L.grade.vig;
    g.lift.value.set(L.grade.lift);
    lightGlows(Math.min(1, L.glow));
    setFxLight({ wisp: L.wisp, lamps: L.lamps, respond: 1 });
    if (st.halos) { st.halos.opacity = L.lamps * 0.75; st.halos.visible = L.lamps > 0.01; } // no draws by day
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
    sun.shadow.radius = dist < 40 ? 3 : 1.5; // softer up close, where you edit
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
    /** The lamp halos' material: they light up at dusk. */
    setHalos(material) { st.halos = material; setTime(st.time); },
    /** Once a frame: wisps and lamps light the world, and the world answers. */
    step(people, focus, dt, t) {
      stepFx(people, focus, dt, t, st.phone);
      st.grade.uniforms.time.value = t;
    },
    render(dt) { st.composer.render(dt); },
  };
}
