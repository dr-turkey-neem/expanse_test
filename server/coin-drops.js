// Found coins: every 45–90 s while anyone is in the block, a felt coin drops somewhere public (the shared
// edges, the paths between them and the plaza, the plaza's openings; never in a plot or on a built piece).
// The server decides who reached it first, from the poses it is sent, so it's fair for everyone: the first
// wisp within reach gets 1–3 coins (1 in 10 is a golden coin worth 10, and makes the paper). At most three
// are out at once; one nobody finds fades after a few minutes. Neighbors stroll past them too, and once a
// coin has waited a while, one may pick it up (slowly enough that people usually win).
//
// Messages, all { t: 'coin', a, … } (server → pages only; the pages just send their poses as usual):
//   all { coins: [c] } (to a page that just connected) · drop { c } · take { id, by, name, n, gold } · gone { id }
//   where c = { id, x, z, gold, left } (left: ms until it fades)
import { CELL } from '../src/world/layout.js';

export const DROPS = {
  every: [45e3, 90e3], // ms between drops while someone is here
  max: 3, // coins out at once
  life: 3 * 60e3, // a coin nobody finds fades after this
  reach: 1.4, // m from a wisp's middle to the coin's
  pay: [1, 3], // a plain coin
  gold: { chance: 0.1, pay: 10 },
  neighborAfter: 50e3, // a coin must have waited this long before a neighbor may take it…
  neighborChance: 0.35, // …and then, each second one is in reach, this likely
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const r2 = (v) => Math.round(v * 100) / 100;

/** Somewhere public: on a shared edge (by its path, or in its grass) or on a path in to the plaza. */
function spot() {
  const e = pick([[0, -1], [1, 0], [0, 1], [-1, 0]]); // which shared edge
  const cx = e[0] * CELL, cz = e[1] * CELL;
  const alongX = e[0] === 0; // the edge's long path runs along x (edges north and south of the plaza)
  const toward = -(alongX ? Math.sign(cz) : Math.sign(cx)); // from the edge's middle toward the plaza
  const roll = Math.random();
  let a, b; // a: along the long path; b: across it, toward the plaza when positive
  if (roll < 0.45) { a = rand(-13, 13); b = rand(-1.4, 1.4); } // on the edge's path
  else if (roll < 0.75) { a = rand(-1.2, 1.2); b = rand(3, 13); } // on the path in to the plaza
  else { a = pick([-1, 1]) * rand(2, 7); b = pick([-1, 1]) * rand(3, 6.5); } // in the edge's grass, short of its trees
  return alongX ? { x: cx + a, z: cz + toward * b } : { x: cx + toward * b, z: cz + a };
}

export class CoinDrops {
  constructor(block) {
    this.b = block;
    this.coins = new Map(); // id → { id, x, z, gold, at, until }
    this.seq = 0;
    this.next = Date.now() + rand(12e3, 20e3); // the first one comes soon after someone arrives
    this.timer = null;
  }

  /** Someone said hello or moved: keep the clock running while anyone is here. */
  wake() {
    if (!this.timer) this.timer = setTimeout(() => this.tick(), 1000);
  }

  catchUp(conn) {
    const now = Date.now();
    conn.send(JSON.stringify({ t: 'coin', a: 'all', coins: [...this.coins.values()].map((c) => this.out(c, now)) }));
  }

  out(c, now) { return { id: c.id, x: c.x, z: c.z, gold: c.gold, left: Math.max(0, c.until - now) }; }

  /** A player's pose came in (they moved from `from` to where they are): did they reach a coin? */
  pose(conn, from) {
    const s = conn.state;
    if (!s?.pid || !this.coins.size) return;
    for (const c of this.coins.values()) if (near(c, from, s)) return this.take(c, { id: conn.id, pid: s.pid, name: s.name });
  }

  async take(c, who) {
    if (!this.coins.delete(c.id)) return; // someone else got there first
    const n = c.gold ? DROPS.gold.pay : Math.round(rand(DROPS.pay[0] - 0.49, DROPS.pay[1] + 0.49));
    this.b.broadcast(JSON.stringify({ t: 'coin', a: 'take', id: c.id, by: who.id, name: who.name || 'Someone', n, gold: c.gold }));
    if (who.pid) await this.b.pay(who.pid, n, c.gold ? 'golden' : 'found');
    if (c.gold) this.b.news?.(`${who.name || 'Someone'} found a golden coin!`, 'note');
  }

  tick() {
    this.timer = null;
    const now = Date.now();
    let anyone = false;
    for (const c of this.b.getConnections()) if (c.state?.pid) { anyone = true; break; }
    if (!anyone) { this.next = now + rand(12e3, 20e3); return; } // nobody here: sleep; coins already out wait (they fade on their clock)
    for (const c of [...this.coins.values()]) {
      if (now >= c.until) { this.coins.delete(c.id); this.b.broadcast(JSON.stringify({ t: 'coin', a: 'gone', id: c.id })); }
    }
    if (now >= this.next) {
      this.next = now + rand(...DROPS.every);
      if (this.coins.size < DROPS.max) this.drop(now);
    }
    this.neighborsLook(now);
    this.timer = setTimeout(() => this.tick(), 1000);
  }

  drop(now) {
    let p = null;
    for (let i = 0; i < 12 && !p; i++) {
      const q = spot();
      if (this.clear(q)) p = q;
    }
    if (!p) return;
    const c = { id: `k${++this.seq}`, x: r2(p.x), z: r2(p.z), gold: Math.random() < DROPS.gold.chance, at: now, until: now + DROPS.life };
    this.coins.set(c.id, c);
    this.b.broadcast(JSON.stringify({ t: 'coin', a: 'drop', c: this.out(c, now) }));
  }

  /** Not on a built piece (edges can be built on by their two plots), and not on another coin. */
  clear(q) {
    for (const p of this.b.world.pieces.values()) if (Math.hypot(p.x - q.x, p.z - q.z) < 2.2) return false;
    for (const c of this.coins.values()) if (Math.hypot(c.x - q.x, c.z - q.z) < 4) return false;
    return true;
  }

  /** Neighbors pass by on their own walks; a coin that has waited a while may go to one of them. */
  neighborsLook(now) {
    const N = this.b.neighbors;
    if (!N?.here?.size) return;
    for (const c of this.coins.values()) {
      if (now - c.at < DROPS.neighborAfter) continue;
      for (const n of N.here.values()) {
        N.where(n, now);
        if (Math.hypot(n.x - c.x, n.z - c.z) < DROPS.reach + 0.4 && Math.random() < DROPS.neighborChance) return this.take(c, { id: n.id, name: n.folk?.name });
      }
    }
  }
}

/** Did the segment from `a` to `b` (one pose to the next) pass within reach of the coin? */
function near(c, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
  if (L > 64) return Math.hypot(b.x - c.x, b.z - c.z) < DROPS.reach; // a jump (arriving, a teleport): only where they are now
  const k = L > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L)) : 0;
  return Math.hypot(a.x + dx * k - c.x, a.z + dz * k - c.z) < DROPS.reach;
}
