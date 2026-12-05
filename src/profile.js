// You: your name, color, the form you're in and your wisp's looks. Kept in this browser.
import { KINDS, COLORS } from './people/kinds.js';
import { cleanLook } from './people/wisp.js';
import { wallet } from './wallet.js';

const KEY = 'expanse.me';

/** A wisp is everyone's; a body is yours once bought. */
export const ownsForm = (kind) => kind === 'wisp' || wallet.owns(`body:${kind}`);

/** Fills gaps and drops what isn't allowed: an unknown color, a body you don't own (day 1 let anyone pick one). */
export function cleanProfile(p = {}) {
  return {
    name: String(p.name || '').trim().slice(0, 24) || 'Someone',
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : COLORS[0],
    kind: KINDS[p.kind] && ownsForm(p.kind) ? p.kind : 'wisp',
    look: cleanLook(p.look),
  };
}

export function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    return p?.name ? cleanProfile(p) : null;
  } catch { return null; }
}

export function saveProfile(p) {
  localStorage.setItem(KEY, JSON.stringify(cleanProfile(p)));
}
