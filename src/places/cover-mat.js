// A catalog poster as a material, for the shop window and the shelves (one per experience, shared).
import * as THREE from 'three';
import { plain } from '../world/craft.js';
import { coverCanvas } from './covers.js';

const mats = new Map();
export function coverMaterial(x) {
  if (!mats.has(x.id)) {
    const t = new THREE.CanvasTexture(coverCanvas(x, () => (t.needsUpdate = true)));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    // a little light of its own, so a poster still reads at dusk
    mats.set(x.id, plain({ map: t, roughness: 0.9, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.14 }));
  }
  return mats.get(x.id);
}
