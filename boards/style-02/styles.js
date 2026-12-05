// The four directions on board 02. Everything a direction changes lives here:
// palette, how materials are made, light for each time of day, and the finishing pass.
import * as THREE from 'three';
import { tex, rampTex } from './textures.js';

// What each material key is, so a direction knows how to make it.
export const CAT = {
  meadow: 'ground', lawn: 'ground', path: 'ground', pavers: 'ground', soil: 'ground', sand: 'ground',
  stone: 'stone', trim: 'solid', door: 'solid', metal: 'metal', tentTrim: 'metal',
  wood: 'wood', woodDark: 'wood', trunk: 'wood',
  plaster: 'wall', roof: 'roof', tent: 'cloth', cloth: 'cloth',
  leaf: 'leaf', leafDark: 'leaf', leafWarm: 'leaf', leafAutumn: 'leaf', hedge: 'hedge', reed: 'leaf', lily: 'leaf',
  flower: 'flower', water: 'water', window: 'glow', lamp: 'glow', crystal: 'glow', fruit: 'glow', cap: 'glow',
};

// Which surfaces answer a passing wisp (only with "the world answers"), and how much.
export const RESPOND = { lawn: 0.32, meadow: 0.32, hedge: 0.35, leaf: 0.25, leafDark: 0.25, flower: 1.4, fruit: 1.6, cap: 1.2, reed: 0.3, lily: 0.6 };

// Light for each time, per direction:
//   sun, hemi (sky light: its color is the color of shadows), sky (background and fog),
//   grade (finishing), glow (lamps and windows), lamps (how far lamplight falls),
//   wisp (how much a wisp's light shows), bloom (desktop only), mist (spirit world)
const T = (o) => ({ exposure: 1, fog: [90, 260], bloom: 0.15, mist: 0, bio: 0, ...o });

export const DIRECTIONS = {
  // ------------------------------------------------------------------ A
  A: {
    name: 'Gouache',
    tone: 'neutral',
    post: { kuwahara: true, paper: 0.55, grain: 0.04, ao: 0, hatch: 0 },
    wash: [[1.12, 1.03, 0.78], [0.8, 0.98, 1.1]], // light multipliers: warm yellow-green to cool blue-green patches
    palette: {
      meadow: '#a4bd55', lawn: '#88b84a', path: '#e3cba3', pavers: '#e8d3ac', soil: '#8a6446', sand: '#ead7ad',
      stone: '#cdb999', trim: '#f7ecd6', door: '#3f7372', metal: '#3d4a4a', tentTrim: '#ecc56a',
      wood: '#b87d4b', woodDark: '#7d5034', trunk: '#7d5338',
      plaster: '#f3e0bf', roof: '#cf6440', tent: '#7f3f7d', cloth: '#3e2c4e',
      leaf: '#6a9a47', leafDark: '#40744a', leafWarm: '#bfae42', leafAutumn: '#db8a40', hedge: '#557f40', reed: '#93a24e', lily: '#6ea750',
      water: '#5ea6b6', window: '#ffe3a8', lamp: '#fff0c8', crystal: '#cfc2ff', fruit: '#ffcf6e', cap: '#f2d6a0',
      flowers: ['#ea6559', '#f5c34f', '#fbf3e4', '#b78ad8', '#f29bbe', '#ef8b47'],
    },
    ramp: [0.42, 0.72, 1.0],
    material(cat, color) {
      const ramp = this._ramp ??= rampTex(this.ramp, true);
      const map = cat === 'ground' ? tex('brushGround') : cat === 'wall' || cat === 'wood' || cat === 'roof' || cat === 'cloth' ? tex('brushWall') : tex('brushDab');
      const tile = cat === 'ground' ? 7 : cat === 'leaf' || cat === 'hedge' || cat === 'flower' ? 1.6 : 2.4;
      if (cat === 'glow') return { m: new THREE.MeshBasicMaterial({ color }), tile };
      const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, map });
      if (cat === 'water') m.color.multiplyScalar(1.05);
      return { m, tile };
    },
    wisp: { core: 'toon', halo: 'brush', haloSize: 2.6, haloOpacity: 0.75, tail: 0.4, sparks: 4, outline: false },
    times: {
      morning: T({ sun: { color: '#ffe2b4', intensity: 2.5, azimuth: 1.0, elevation: 0.62 }, hemi: { sky: '#a7b2e8', ground: '#b49a70', intensity: 1.25 }, sky: '#f3e3c8', grade: { sat: 1.12, con: 1.04, warm: 0.02, vig: 0.28, lift: '#1a1030' }, glow: 0.3, lamps: 0, wisp: 0.35 }),
      dusk: T({ exposure: 1.02, sun: { color: '#ff9660', intensity: 1.9, azimuth: 5.7, elevation: 0.34 }, hemi: { sky: '#8a78c4', ground: '#6a4a48', intensity: 1.05 }, sky: '#e2a088', fog: [80, 230], grade: { sat: 1.15, con: 1.05, warm: 0.03, vig: 0.42, lift: '#24103a' }, glow: 1.2, lamps: 1.0, wisp: 1.0, bloom: 0.35 }),
      blue: T({ exposure: 1.05, sun: { color: '#a6b4ff', intensity: 0.65, azimuth: 0.5, elevation: 0.75 }, hemi: { sky: '#5a64a8', ground: '#2e2840', intensity: 0.95 }, sky: '#3c4678', fog: [70, 210], grade: { sat: 1.12, con: 1.06, warm: 0.0, vig: 0.5, lift: '#101438' }, glow: 1.8, lamps: 1.5, wisp: 1.5, bloom: 0.55 }),
    },
  },

  // ------------------------------------------------------------------ B
  B: {
    name: 'Spirit garden',
    tone: 'neutral',
    post: { kuwahara: false, paper: 0, grain: 0.02, ao: 0, hatch: 0 },
    wash: [[1.08, 0.95, 1.06], [0.9, 1.05, 1.02]],
    palette: {
      meadow: '#9fd0a4', lawn: '#86caa0', path: '#f2dccc', pavers: '#e6cfe0', soil: '#9c8296', sand: '#f4e6d8',
      stone: '#d8cfe4', trim: '#fff6ec', door: '#7090cc', metal: '#6c6a8c', tentTrim: '#ffe4a0',
      wood: '#caa07e', woodDark: '#957087', trunk: '#8e7393',
      plaster: '#fbefe2', roof: '#a294da', tent: '#8d5cc4', cloth: '#4a3a6a',
      leaf: '#93d4bc', leafDark: '#72bab4', leafWarm: '#f5bccb', leafAutumn: '#f8d2a0', hedge: '#86c8b0', reed: '#a8d8b8', lily: '#9ee0c0',
      water: '#96dceb', window: '#ffe6b0', lamp: '#fff2cc', crystal: '#d8ccff', fruit: '#ffd77a', cap: '#ffb3d9',
      flowers: ['#ffd56e', '#8ff2e2', '#ff9fd2', '#c8aaff', '#fff4b4'],
    },
    material(cat, color) {
      const tile = cat === 'ground' ? 9 : 3;
      if (cat === 'glow' || cat === 'flower') {
        // these glow on their own; "bio" brightens them at night
        const m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25 });
        m.userData.bio = cat === 'flower' ? 1 : 1.4;
        return { m, tile };
      }
      const m = new THREE.MeshLambertMaterial({ color, map: cat === 'ground' ? tex('mottle') : null });
      if (cat === 'water') { m.emissive.set(color); m.emissiveIntensity = 0.15; m.transparent = true; m.opacity = 0.9; m.userData.bio = 0.5; }
      if (cat === 'leaf' || cat === 'hedge') { m.emissive.set(color); m.emissiveIntensity = 0; m.userData.bio = 0.22; }
      return { m, tile };
    },
    wisp: { core: 'basic', halo: 'soft', haloSize: 4.2, haloOpacity: 0.9, tail: 0.45, sparks: 8, outline: false },
    times: {
      morning: T({ exposure: 0.95, sun: { color: '#fff0e0', intensity: 1.35, azimuth: 1.0, elevation: 0.75 }, hemi: { sky: '#e2d6ff', ground: '#b8d6c6', intensity: 0.95 }, sky: '#efe2ef', fog: [80, 260], grade: { sat: 1.15, con: 1.06, warm: 0.0, vig: 0.26, lift: '#140c24' }, glow: 0.3, lamps: 0, wisp: 0.45, mist: 0.12, bio: 0.08, bloom: 0.12 }),
      dusk: T({ sun: { color: '#ffa48c', intensity: 1.0, azimuth: 5.7, elevation: 0.32 }, hemi: { sky: '#a88ad8', ground: '#5e7090', intensity: 0.85 }, sky: '#cf9cc4', fog: [95, 290], grade: { sat: 1.05, con: 0.98, warm: 0.0, vig: 0.38, lift: '#2a1848' }, glow: 1.3, lamps: 1.0, wisp: 1.2, mist: 0.4, bio: 0.8, bloom: 0.5 }),
      blue: T({ exposure: 1.0, sun: { color: '#8f9cff', intensity: 0.35, azimuth: 0.5, elevation: 0.8 }, hemi: { sky: '#343a7a', ground: '#12303c', intensity: 0.6 }, sky: '#1a1e4a', fog: [60, 210], grade: { sat: 1.15, con: 1.06, warm: 0.0, vig: 0.5, lift: '#060a24' }, glow: 1.6, lamps: 1.0, wisp: 1.5, mist: 0.6, bio: 1.8, bloom: 0.45 }),
    },
  },

  // ------------------------------------------------------------------ C
  C: {
    name: 'Felt and clay',
    tone: 'neutral',
    post: { kuwahara: false, paper: 0, grain: 0.035, ao: 1, hatch: 0 },
    wash: [[1.06, 1.0, 0.88], [0.92, 1.0, 0.96]],
    palette: {
      meadow: '#9cb05a', lawn: '#7aa44a', path: '#ddc6a2', pavers: '#dcbd98', soil: '#8c6448', sand: '#e6d2ac',
      stone: '#c4b8a6', trim: '#f7efe0', door: '#3f7c8c', metal: '#4a4a52', tentTrim: '#f2c452',
      wood: '#cf9558', woodDark: '#905c38', trunk: '#a06c44',
      plaster: '#f0e2c6', roof: '#c9563c', tent: '#8e406f', cloth: '#3c2c4c',
      leaf: '#62a04a', leafDark: '#40804c', leafWarm: '#ccb442', leafAutumn: '#e3823c', hedge: '#4f8a44', reed: '#8ca450', lily: '#64aa52',
      water: '#4ea0c4', window: '#ffe0a0', lamp: '#fff0c8', crystal: '#d0c4ff', fruit: '#ffcf6e', cap: '#f0d2a0',
      flowers: ['#e9524a', '#f7c646', '#f8f2e6', '#9c6cd2', '#f18eb4', '#ff8c3c'],
    },
    material(cat, color, key) {
      if (key === 'lawn' || key === 'meadow') {
        const m = new THREE.MeshStandardMaterial({ color, roughness: 1, map: tex('patch'), bumpMap: tex('feltBump', 6), bumpScale: 1.4 });
        return { m, tile: key === 'lawn' ? 7.8 : 16 };
      }
      const felt = cat === 'ground' || cat === 'leaf' || cat === 'hedge' || cat === 'roof' || cat === 'cloth' || cat === 'flower';
      const clay = cat === 'wall' || cat === 'stone' || cat === 'solid';
      const tile = cat === 'ground' ? 2.2 : felt ? 0.9 : 1.4;
      if (cat === 'glow') return { m: new THREE.MeshBasicMaterial({ color }), tile };
      if (cat === 'water') return { m: new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1 }), tile };
      if (cat === 'metal') return { m: new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 }), tile };
      const m = new THREE.MeshStandardMaterial({
        color,
        roughness: felt ? 1 : clay ? 0.62 : 0.75,
        map: felt ? tex(cat === 'hedge' || cat === 'roof' ? 'stitch' : 'felt') : clay ? tex('clay') : tex('woodToy'),
        bumpMap: felt ? tex('feltBump') : clay ? tex('clayBump') : null,
        bumpScale: felt ? 1.6 : 2.2,
      });
      return { m, tile };
    },
    round: 0.16, // every box gets soft, pressed edges
    wisp: { core: 'felt', halo: 'soft', haloSize: 2.4, haloOpacity: 0.6, tail: 0.3, sparks: 4, outline: false },
    times: {
      morning: T({ sun: { color: '#ffe8c8', intensity: 2.7, azimuth: 1.0, elevation: 0.68 }, hemi: { sky: '#cfdcf2', ground: '#a8946e', intensity: 0.75 }, sky: '#eee0c8', grade: { sat: 1.08, con: 1.02, warm: 0.025, vig: 0.34, lift: '#14100c' }, glow: 0.3, lamps: 0, wisp: 0.35, env: 0.4 }),
      dusk: T({ sun: { color: '#ffa060', intensity: 2.0, azimuth: 5.7, elevation: 0.34 }, hemi: { sky: '#8c86c4', ground: '#5c4636', intensity: 0.7 }, sky: '#d9a283', fog: [80, 230], grade: { sat: 1.1, con: 1.04, warm: 0.03, vig: 0.46, lift: '#1c0e24' }, glow: 1.3, lamps: 1.0, wisp: 1.0, env: 0.25, bloom: 0.3 }),
      blue: T({ exposure: 1.05, sun: { color: '#a4b6ff', intensity: 0.6, azimuth: 0.5, elevation: 0.78 }, hemi: { sky: '#505a98', ground: '#2a2232', intensity: 0.75 }, sky: '#38406e', fog: [70, 210], grade: { sat: 1.1, con: 1.05, warm: 0.0, vig: 0.52, lift: '#0c1030' }, glow: 1.9, lamps: 1.5, wisp: 1.5, env: 0.15, bloom: 0.5 }),
    },
  },

  // ------------------------------------------------------------------ D
  D: {
    name: 'Storybook ink',
    tone: 'neutral',
    post: { kuwahara: false, paper: 0.9, grain: 0.03, ao: 0, hatch: 0.55 },
    wash: [[1.05, 1.02, 0.86], [0.94, 1.0, 1.0]],
    palette: {
      meadow: '#b5c96c', lawn: '#97bf58', path: '#eed9b2', pavers: '#f2dfbb', soil: '#93623e', sand: '#f2deb4',
      stone: '#dac9a8', trim: '#fff6e4', door: '#2f7090', metal: '#3a3442', tentTrim: '#f3c94a',
      wood: '#cd8c4e', woodDark: '#8c5532', trunk: '#8c5a3a',
      plaster: '#fcf0d6', roof: '#dc563a', tent: '#7c3f8c', cloth: '#3a2a4a',
      leaf: '#6cab50', leafDark: '#3f8c5a', leafWarm: '#cbb53c', leafAutumn: '#ea873a', hedge: '#5b9a4c', reed: '#9bb050', lily: '#70b450',
      water: '#6cbad2', window: '#ffe49c', lamp: '#fff2c4', crystal: '#d4c6ff', fruit: '#ffcf5a', cap: '#f4d6a0',
      flowers: ['#e94b3a', '#f7c53a', '#ffffff', '#9b5ad2', '#f27cb2', '#f28c2a'],
    },
    ramp: [0.5, 1.0],
    material(cat, color) {
      const ramp = this._ramp ??= rampTex(this.ramp, false);
      if (cat === 'glow') return { m: new THREE.MeshBasicMaterial({ color }), tile: 3 };
      return { m: new THREE.MeshToonMaterial({ color, gradientMap: ramp }), tile: 3 };
    },
    outline: { color: '#2b2233', width: 0.0019 }, // width grows with distance so lines stay the same on screen
    wobble: 0.09, // everything slightly hand-drawn
    wisp: { core: 'toon', halo: 'rings', haloSize: 2.4, haloOpacity: 0.75, tail: 0.0, sparks: 3, outline: true },
    times: {
      morning: T({ sun: { color: '#fff3dc', intensity: 2.3, azimuth: 1.0, elevation: 0.72 }, hemi: { sky: '#bcc4f0', ground: '#c8ad84', intensity: 1.35 }, sky: '#f5ead4', grade: { sat: 1.08, con: 1.02, warm: 0.01, vig: 0.2, lift: '#000000' }, glow: 0.3, lamps: 0, wisp: 0.3 }),
      dusk: T({ sun: { color: '#ff9c58', intensity: 1.8, azimuth: 5.7, elevation: 0.34 }, hemi: { sky: '#9080cc', ground: '#6c4a52', intensity: 1.15 }, sky: '#eaa98c', fog: [80, 230], grade: { sat: 1.1, con: 1.03, warm: 0.02, vig: 0.36, lift: '#1a0c28' }, glow: 1.2, lamps: 1.0, wisp: 1.0, bloom: 0.25 }),
      blue: T({ exposure: 1.05, sun: { color: '#a0b2ff', intensity: 0.7, azimuth: 0.5, elevation: 0.78 }, hemi: { sky: '#5664ac', ground: '#302840', intensity: 1.0 }, sky: '#3a467e', fog: [70, 210], grade: { sat: 1.1, con: 1.04, warm: 0.0, vig: 0.46, lift: '#0c1034' }, glow: 1.8, lamps: 1.5, wisp: 1.5, bloom: 0.45 }),
    },
  },
};

// The miniature blur at Block zoom: the game's setting (a little under "light"), same for all.
export const BLUR = 2;

export const VIEW = {
  fov: 30,
  close: 20,
  block: 108,
  blockTarget: [-10, 0, -12],
  house: [-34, 0, -35],
  plaza: [-6, 0, -4],
  blurFrom: 50,
  blurTo: 110,
};
