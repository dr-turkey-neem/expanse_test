// Hosting: starting a block over from a browser. The reset key (the Worker's RESET_KEY secret) is pasted once
// on /host and kept in this browser only (localStorage 'expanse.hostKey'); pages show its last four characters
// at most. With a key here, the game's "You" panel shows a Host section (src/panel.js). The server checks
// the key on every reset (POST /admin/reset, server/index.js); holding one here unlocks nothing by itself.
import { BLOCK } from './config.js';

const KEY = 'expanse.hostKey';
const BLOCKS = 'expanse.blocks'; // blocks this browser has been in or reset, newest first (quick picks on /host)

const get = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };

export const hostKey = () => get(KEY);
export const setHostKey = (k) => { try { localStorage.setItem(KEY, k.trim()); } catch {} };
export const forgetHostKey = () => { try { localStorage.removeItem(KEY); } catch {} };
/** "••••3f9a": enough to tell which key it is, never the key. */
export const keyHint = (k = hostKey()) => (k ? `••••${k.slice(-4)}` : '');

export const cleanBlock = (s) => String(s || '').trim();
export const okBlock = (s) => /^[A-Za-z0-9_-]{1,64}$/.test(s);

export function recentBlocks() {
  let list = [];
  try { list = JSON.parse(get(BLOCKS) || '[]'); } catch {}
  return [BLOCK.room, ...list.filter((b) => okBlock(b) && b !== BLOCK.room)].slice(0, 7);
}
export function rememberBlock(b) {
  if (!okBlock(b) || b === BLOCK.room) return; // the default block is always a pick
  const list = [b, ...recentBlocks().filter((x) => x !== b && x !== BLOCK.room)].slice(0, 6);
  try { localStorage.setItem(BLOCKS, JSON.stringify(list)); } catch {}
}

/** Resets `block` on this page's own server. Resolves to { ok, msg } in plain words for the page to show. */
export async function resetBlock(block, { showcase = false } = {}) {
  const key = hostKey();
  if (!key) return { ok: false, msg: 'No host key in this browser. Paste it on /host first.' };
  if (!okBlock(block)) return { ok: false, msg: 'A block name is letters, numbers, - and _ only.' };
  let res, body = {};
  try {
    res = await fetch(`/admin/reset?block=${encodeURIComponent(block)}${showcase ? '&showcase' : ''}`, {
      method: 'POST',
      headers: { 'x-reset-key': key },
      cache: 'no-store',
    });
    body = await res.json().catch(() => ({}));
  } catch {
    return { ok: false, msg: "Couldn't reach the server. Check the connection and try again." };
  }
  if (!res.ok || !body.ok) {
    const why = body.msg || `The server said no (${res.status}).`;
    return { ok: false, wrongKey: res.status === 403 && why === 'Wrong key.', msg: why === 'Wrong key.' ? 'Wrong key. Paste it again from .env.local.' : why };
  }
  rememberBlock(block);
  return { ok: true, msg: `Done: ${block} is fresh${showcase ? ', with the showcase' : ', empty'}.` };
}
