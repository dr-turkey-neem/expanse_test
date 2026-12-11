// ─────────────────────────────────────────────────────────────────────────────
// Your coins. The block's server keeps the ledger (server/index.js); this is a thin client of it.
//
//   wallet.balance()               → number of coins (the server's last word)
//   wallet.owns(id)                → true if bought ('body:toy', 'body:grownup')
//   await wallet.buy(id)           → { ok: true } or { ok: false, need, msg }
//   await wallet.openTier(plot, n) → the same, for an expansion tier
//   wallet.earn()                  → the dev "+coins" button: asks the server for a gift
//   wallet.onChange(fn)            → fn() after any change; returns an unsubscribe
//   wallet.onEarn(fn)              → fn(amount, why) when coins come in: the little coin moment
//   wallet.ready                   → true once the server has told us
//
// What you owned last time is remembered in this browser, so a body you grew is there before the
// server answers; the server's word replaces it as soon as it arrives.
// ─────────────────────────────────────────────────────────────────────────────
const as = new URLSearchParams(location.search).get('as'); // ?as=name test players keep their own
const KEY = as ? `expanse.coins:as-${as.toLowerCase()}` : 'expanse.coins'; // not the old stand-in's 'expanse.wallet'
const listeners = new Set(), earners = new Set();
const pending = new Map();
let net = null, seq = 0;

let state = { coins: 0, owned: [] };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && Number.isFinite(s.coins) && Array.isArray(s.owned)) state = s;
} catch {}

const changed = () => { for (const f of listeners) f(); };

function ask(m) {
  if (!net) return Promise.resolve({ ok: false, msg: 'Not connected yet.' });
  const req = ++seq;
  return new Promise((resolve) => {
    pending.set(req, resolve);
    net.send({ ...m, req });
    setTimeout(() => { if (pending.delete(req)) resolve({ ok: false, msg: 'The block didn’t answer. Try again.' }); }, 8000);
  });
}

export const wallet = {
  standIn: false,
  ready: false,
  balance: () => state.coins,
  owns: (id) => state.owned.includes(id),
  owned: () => state.owned, // everything bought: bodies, pictures from the market hall ('pic:<id>', src/places/shops.js)
  buy: (id) => (state.owned.includes(id) ? Promise.resolve({ ok: true }) : ask({ t: 'buy', item: id })),
  openTier: (plot, n) => ask({ t: 'tier', plot, n }),
  earn() { net?.send({ t: 'gift' }); },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  onEarn(f) { earners.add(f); return () => earners.delete(f); },

  /** Hooks the wallet to the room (src/net.js). */
  connect(n) { net = n; },
  /** Takes the room's coin messages; returns true if it was one. */
  onMessage(m) {
    if (m.t === 'reply') {
      const f = pending.get(m.req);
      if (f) { pending.delete(m.req); f(m); }
      return true;
    }
    if (m.t !== 'coins') return false;
    state = { coins: m.coins, owned: m.owned || [] };
    wallet.ready = true;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    changed();
    if (m.got > 0) for (const f of earners) f(m.got, m.why);
    return true;
  },
};
