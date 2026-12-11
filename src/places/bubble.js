// Little speech bubbles over anyone (you included) for the plaza's games: "Ana scores!", "You're it!".
// They follow the person on screen and fade on their own.
import * as THREE from 'three';

const css = document.createElement('style');
css.textContent = `
.gbub{position:absolute;left:0;top:0;pointer-events:none;z-index:3;width:max-content;max-width:min(240px,62vw);text-align:center;
  background:#fffaf0;color:#2b2233;border-radius:14px;padding:6px 12px 5px;font:700 14px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;
  box-shadow:0 2px 0 #0000000f,0 3px 10px #0003;outline:2px dashed #e7d3b4;outline-offset:-5px;transition:opacity .3s}
.gbub::after{content:'';position:absolute;left:50%;top:100%;margin-left:-7px;border:7px solid transparent;border-top-color:#fffaf0}
.gbub.cheer{background:#ffe08a;font-size:16px;outline-color:#d9a43c}
.gbub.cheer::after{border-top-color:#ffe08a}
.gbub.hot{background:#ff6f8e;color:#fff;outline-color:#ffc2cf}
.gbub.hot::after{border-top-color:#ff6f8e}
`;
document.head.append(css);

export function createBubbles({ labels, camera, viewport }) {
  const list = [];
  const v = new THREE.Vector3();
  return {
    /** A bubble over person `a` (or a fixed point { x, y, z }) for `ms`; `cls`: '', 'cheer' or 'hot'. */
    say(a, text, { ms = 2600, cls = '' } = {}) {
      if (!a) return;
      for (const b of list) if (b.a === a) b.end = 0; // one at a time over each person
      const el = document.createElement('div');
      el.className = `gbub ${cls}`;
      el.textContent = text;
      labels.append(el);
      list.push({ a, el, t: performance.now(), end: performance.now() + ms });
    },
    update() {
      const now = performance.now(), w = viewport.clientWidth, h = viewport.clientHeight;
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        if (now > b.end + 300 || (b.a.root && !b.a.root.parent)) { b.el.remove(); list.splice(i, 1); continue; }
        if (b.a.root) v.copy(b.a.root.position).setY((b.a.height || 1.6) + 1.15);
        else v.set(b.a.x, b.a.y, b.a.z);
        v.project(camera);
        const age = (now - b.t) / 1000, pop = age < 0.25 ? 0.7 + 0.3 * Math.sin((age / 0.25) * Math.PI * 0.5) * 1.1 : 1;
        b.el.style.opacity = now > b.end || v.z > 1 ? 0 : 1;
        b.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h - age * 6}px) translate(-50%, -100%) scale(${pop})`;
      }
    },
  };
}
