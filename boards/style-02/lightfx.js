// Small lights without real lights: wisps, lamps and the tent's crystal light whatever is near
// them, and (with "the world answers") plants keep a fading glow where a wisp has just been.
// One cheap loop in every material's shader, so it costs the same on a phone in every direction.
import * as THREE from 'three';

export const MAX_LIGHTS = 10;
export const TRAIL = 24;

export const FX = {
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },
  uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Color(0, 0, 0)) },
  uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uRespond: { value: 0 },
  uBio: { value: 0 },
  uWashA: { value: new THREE.Color(1, 1, 1) },
  uWashB: { value: new THREE.Color(1, 1, 1) },
};

const VERT_HEAD = 'varying vec3 vSxPos;\nvarying vec3 vSxNormal;\n';
const VERT_BODY = `
  vec4 sxw = vec4(transformed, 1.0);
  vec3 sxn = objectNormal;
  #ifdef USE_INSTANCING
    sxw = instanceMatrix * sxw;
    sxn = mat3(instanceMatrix) * sxn;
  #endif
  sxw = modelMatrix * sxw;
  vSxPos = sxw.xyz;
  vSxNormal = normalize(mat3(modelMatrix) * sxn);
`;
const FRAG_HEAD = `varying vec3 vSxPos;
varying vec3 vSxNormal;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform vec4 uTrail[${TRAIL}];
uniform float uRespond;
uniform float uBio;
uniform vec3 uWashA;
uniform vec3 uWashB;
float sxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sxNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sxHash(i), sxHash(i + vec2(1.0, 0.0)), f.x), mix(sxHash(i + vec2(0.0, 1.0)), sxHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
uniform float uGain;
uniform float uBioGain;
`;
const FRAG_BODY = `
  {
    #ifdef SX_WASH
      // big soft patches of color across the land, like a painter's washes
      float wn = sxNoise(vSxPos.xz * 0.045) * 0.6 + sxNoise(vSxPos.xz * 0.13 + 7.0) * 0.4;
      diffuseColor.rgb *= mix(uWashA, uWashB, smoothstep(0.25, 0.75, wn));
    #endif
    vec3 sxL = vec3(0.0);
    vec3 sxN = normalize(vSxNormal);
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = uLightPos[i].xyz - vSxPos;
      float dist = length(d);
      float f = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
      f *= f;
      float ndl = 0.3 + 0.7 * max(dot(sxN, d / max(dist, 1e-3)), 0.0);
      sxL += uLightCol[i] * f * ndl;
    }
    totalEmissiveRadiance += diffuseColor.rgb * sxL;
    #ifdef SX_RESPOND
      float sxR = 0.0;
      for (int i = 0; i < ${TRAIL}; i++) {
        float d = length(uTrail[i].xz - vSxPos.xz);
        float f = clamp(1.0 - d / 2.6, 0.0, 1.0);
        sxR += f * f * uTrail[i].w;
      }
      totalEmissiveRadiance += diffuseColor.rgb * min(sxR, 1.4) * uRespond * uGain;
    #endif
    totalEmissiveRadiance += diffuseColor.rgb * uBio * uBioGain;
  }
`;

/** Adds the small-lights loop to a lit material. `respond` > 0 makes it answer passing wisps. */
export function patch(m, { respond = 0, bio = 0, wash = false } = {}) {
  if (m.isMeshBasicMaterial) return m;
  const own = { uGain: { value: respond }, uBioGain: { value: bio } };
  m.userData.sx = own;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FX, own);
    if (respond) sh.defines = { ...(sh.defines || {}), SX_RESPOND: '' };
    if (wash) sh.defines = { ...(sh.defines || {}), SX_WASH: '' };
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_BODY);
  };
  m.customProgramCacheKey = () => `sx${respond ? '-r' : ''}${wash ? '-w' : ''}`;
  return m;
}

/** Ink outlines: the back faces of a slightly fattened copy, drawn dark. */
export const OUTLINE = { uOutline: { value: 0.04 } };
export function outlineMaterial(color) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOutline = OUTLINE.uOutline;
    sh.vertexShader = 'uniform float uOutline;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uOutline;');
  };
  m.customProgramCacheKey = () => 'outline';
  return m;
}
