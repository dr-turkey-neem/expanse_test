// ─────────────────────────────────────────────────────────────────────────────
// STAND-IN WALLET. Coins and purchases live in this browser only (localStorage),
// and the dev "+coins" button hands them out. When the block's server keeps a real
// ledger, replace this file with one that talks to it, keeping the same interface:
//
//   wallet.balance()          → number of coins
//   wallet.owns(id)           → true if bought ('body:toy', later 'land:tier1', …)
//   await wallet.buy(id, price) → { ok: true } or { ok: false, need: coinsShort }
//   await wallet.earn(amount, why) → new balance (only the dev button, for now)
//   wallet.onChange(fn)       → calls fn() after any change; returns an unsubscribe
//   wallet.standIn            → true here; false in the real one
// ─────────────────────────────────────────────────────────────────────────────
import { WALLET } from './config.js';

const KEY = 'expanse.wallet';
const listeners = new Set();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Number.isFinite(s.coins) && Array.isArray(s.owned)) return s;
  } catch {}
  return { coins: WALLET.start, owned: [] };
}
let state = load();

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  for (const f of listeners) f();
}

// another tab of the same browser spent or earned: stay in step
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); for (const f of listeners) f(); } });

export const wallet = {
  standIn: true,
  balance: () => state.coins,
  owns: (id) => state.owned.includes(id),
  async buy(id, price) {
    if (state.owned.includes(id)) return { ok: true };
    if (state.coins < price) return { ok: false, need: price - state.coins };
    state = { coins: state.coins - price, owned: [...state.owned, id] };
    save();
    return { ok: true };
  },
  async earn(amount, why = 'dev') {
    state = { ...state, coins: state.coins + Math.max(0, Math.round(amount)) };
    save();
    return state.coins;
  },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
};
