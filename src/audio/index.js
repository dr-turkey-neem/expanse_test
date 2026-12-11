// The block's sounds, all made in code with Web Audio (no sound files). See docs/decisions.md.
//
//   sound.play(name, ...args)   → a one-shot from sfx.js ('walk', 'land', 'flip', …)
//   sound.near(at)              → 0–1, how loud something at a world position is from you
//   sound.update(dt, time, me)  → once a frame from main.js: the ambience, and where you are
//
// Sound starts on the first tap (browser rules). The HUD's "Sound" chip turns it on and off, and the
// choice is kept in this browser (localStorage 'expanse.sound'). Nothing plays while the tab is hidden.
import { isOn, setOn, onToggle, setListener, level } from './core.js';
import { SFX } from './sfx.js';
import { updateAmbience } from './ambience.js';
import { wallet } from '../wallet.js';

export const sound = {
  play(name, ...args) {
    if (import.meta.env.DEV) (window.__sound ||= {}).log = [...(window.__sound.log || []).slice(-40), name];
    try { SFX[name]?.(...args); } catch {} // a sound must never break the game
  },
  near: (at, nearM, farM) => level(at, nearM, farM),
  update(dt, time, me) {
    setListener(me);
    updateAmbience(dt, time, me);
  },
};

// the "+2" coin moment
wallet.onEarn(() => sound.play('coin'));

// ---------- the Sound chip in the HUD's bottom bar, before Phone quality ----------
const css = document.createElement('style');
css.textContent = `#sound .off{display:none}#sound[aria-pressed=false] .on{display:none}#sound[aria-pressed=false] .off{display:inline}
#sound[aria-pressed=false]{opacity:.7}
@media (max-width:640px){#sound .w{display:none}}`;
document.head.append(css);
document.getElementById('sound')?.remove(); // a hot reload while developing makes it again
const chip = document.createElement('button');
chip.className = 'chip';
chip.id = 'sound';
chip.title = 'Sound on or off';
chip.innerHTML = '<span class="on">♪<span class="w"> Sound on</span></span><span class="off">♪̸<span class="w"> Sound off</span></span>';
const show = (on) => { chip.setAttribute('aria-pressed', on); chip.setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); };
show(isOn());
onToggle(show);
chip.onclick = () => {
  setOn(!isOn());
  if (isOn()) setTimeout(() => sound.play('pop'), 80); // a tiny pop says it's back (once the context has woken)
};
const phone = document.getElementById('phone');
phone?.parentNode.insertBefore(chip, phone);
