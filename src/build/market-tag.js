// Walking past someone's Felt Market piece, a tiny felt tag hangs over it: "From the Felt Market",
// so others know where to get one. Only for other people's pieces, and not while you build.
// Also keeps the wisp statue's default color in step with your own glow (its heart is your color).
import * as THREE from 'three';
import { PIECES } from './catalog.js';

const CSS = `
.mk-tag{position:fixed;left:0;top:0;z-index:4;pointer-events:none;transform:translate(-50%,-100%) rotate(-3deg);opacity:0;transition:opacity .25s;
  background:#f7d9e2;color:#6b2a40;border-radius:9px;padding:3px 9px 4px;text-align:center;font:700 11px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap;
  box-shadow:0 2px 8px #0003,inset 0 0 0 2px #f7d9e2,inset 0 0 0 3px #b8577a88;outline:1.5px dashed #b8577a66;outline-offset:-5px}
.mk-tag b{display:block;font-size:12.5px;color:#4a1d2c}
.mk-tag::before{content:"";position:absolute;left:50%;top:-7px;width:1.5px;height:8px;background:#8a6446}
.mk-tag.in{opacity:1}
`;

/** `me()` is your profile; call update(dt) once a frame. */
export function createMarketTag({ camera, viewport, you, builder, me }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement('div');
  el.className = 'mk-tag';
  document.body.append(el);
  const v = new THREE.Vector3();
  let near = null, wait = 0, shownId = null;

  return {
    update(dt) {
      const c = me()?.color;
      if (c) PIECES.wispStatue.color = c;
      wait -= dt;
      if (wait <= 0) {
        wait = 0.2;
        near = null;
        if (!builder.active) {
          const at = you.root.position;
          let best = Infinity;
          for (const p of builder.world.pieces.values()) {
            const def = PIECES[p.type];
            if (!def?.price || !p.owner || p.owner === builder.pid) continue;
            const d = Math.hypot(p.x - at.x, p.z - at.z) - Math.max(...def.size) / 2;
            if (d < 3.5 && d < best) { best = d; near = p; }
          }
        }
      }
      el.classList.toggle('in', !!near);
      if (!near) return;
      const def = PIECES[near.type];
      if (shownId !== near.id) { shownId = near.id; el.innerHTML = `<b>${def.label}</b>From the Felt Market`; }
      v.set(near.x, (near.y || 0) + Math.min(def.height, 2.3) + 0.5, near.z).project(camera);
      if (v.z > 1) return el.classList.remove('in');
      el.style.left = `${((v.x + 1) / 2) * viewport.clientWidth}px`;
      el.style.top = `${((1 - v.y) / 2) * viewport.clientHeight}px`;
    },
  };
}
