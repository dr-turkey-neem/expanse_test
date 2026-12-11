// Agent neighbors on the page: the block's server runs them (server/neighbors.js) and sends them like
// any other player, marked `neighbor: true`. Here they get a small "neighbor" badge on their name tag,
// so nobody's fooled, and a speech bubble for the short lines they say ({ t: 'say', id, text }).
import { sound } from '../audio/index.js';

const css = document.createElement('style');
css.textContent = `
.label.nb-tag{display:flex;align-items:center;gap:5px}
.label .nb-badge{font-size:9.5px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:#2f6a5c;background:#d7efe6;border-radius:7px;padding:1px 5px 0}
.label .nb-say{position:absolute;left:50%;bottom:calc(100% + 7px);transform:translateX(-50%) scale(.85);transform-origin:50% 100%;width:max-content;max-width:min(230px,60vw);white-space:normal;text-align:center;
  background:#fffef9f2;color:var(--ink,#2b2233);border-radius:12px;padding:6px 10px;font-size:12.5px;font-weight:600;line-height:1.3;box-shadow:0 2px 8px #0002;opacity:0;transition:opacity .25s,transform .25s cubic-bezier(.3,1.5,.5,1);pointer-events:none}
.label .nb-say::after{content:'';position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-top-color:#fffef9f2}
.label .nb-say.on{opacity:1;transform:translateX(-50%) scale(1)}
`;
document.head.append(css);

/** Gives a neighbor's name tag its badge. */
export function markNeighbor(a, p) {
  a.neighbor = true;
  a.label.classList.add('nb-tag');
  a.label.textContent = '';
  const name = document.createElement('span');
  name.textContent = p.name;
  const badge = document.createElement('span');
  badge.className = 'nb-badge';
  badge.textContent = 'neighbor';
  badge.title = 'Run by the block: a neighbor who keeps this plot warm until someone moves in';
  a.label.append(name, badge);
}

/** A neighbor's line, in a bubble over their name tag for a few seconds. True if the message was one. */
export function neighborSays(m, others) {
  if (m.t !== 'say') return false;
  const a = others.get(m.id);
  if (!a?.label) return true;
  let el = a.label.querySelector('.nb-say');
  if (!el) {
    el = document.createElement('div');
    el.className = 'nb-say';
    a.label.append(el);
  }
  el.textContent = String(m.text || '').slice(0, 140);
  sound.play('say', sound.near(a.root.position, 5, 16)); // a tiny "bip-bup", only when they're near you
  el.classList.remove('on');
  void el.offsetWidth; // restart the pop
  el.classList.add('on');
  clearTimeout(a.sayTimer);
  a.sayTimer = setTimeout(() => el.classList.remove('on'), 3600 + el.textContent.length * 70); // long enough to read
  return true;
}
