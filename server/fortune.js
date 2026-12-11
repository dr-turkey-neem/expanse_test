// The fortune teller's table, on the server. One seat: whoever sits draws three cards, turns them,
// and everyone in the block sees it happen. The server only deals, relays and rate-limits; it keeps
// the seat (so a sleeping room wakes up knowing it) but no readings. A finished reading pays a little,
// at most once per player every ten minutes.
//
// Messages, all { t: 'fortune', a, … }:
//   in:  look · sit · flip { n } · leave
//   out: state { seat } (to one) · sit { seat } · flip { id, n } · done { id, paid } · leave { id } · busy { name } (to one)

import { DECK } from '../src/places/cards.js';

export const FORTUNE = {
  cards: 22,
  reversed: 0.35, // chance a card comes out upside down
  pay: 3, // coins for a finished reading
  payEvery: 10 * 60 * 1000, // one paid reading per player per ten minutes
  idle: 3 * 60 * 1000, // a seat left untouched this long is free again
  burst: 8, // messages a connection may send…
  per: 4000, // …in this many ms
};

const SEAT = 'fortune:seat';

export class Fortune {
  constructor(block) {
    this.b = block;
    this.seat = undefined; // undefined: not loaded yet; null: free
    this.hits = new Map();
  }

  async load() {
    if (this.seat === undefined) this.seat = (await this.b.ctx.storage.get(SEAT)) || null;
    return this.seat;
  }

  save() { return this.seat ? this.b.ctx.storage.put(SEAT, this.seat) : this.b.ctx.storage.delete(SEAT); }

  send(conn, m) { conn.send(JSON.stringify({ t: 'fortune', ...m })); }
  tell(m, without) { this.b.broadcast(JSON.stringify({ t: 'fortune', ...m }), without); }

  /** Too many messages from one connection? */
  limited(conn) {
    const now = Date.now();
    const h = (this.hits.get(conn.id) || []).filter((t) => now - t < FORTUNE.per);
    h.push(now);
    this.hits.set(conn.id, h);
    return h.length > FORTUNE.burst;
  }

  /** The seat as everyone sees it. */
  view(s) { return s && { id: s.id, name: s.name, cards: s.cards, flipped: s.flipped, done: s.done }; }

  /** Is the person in the seat still here and still reading? */
  taken(s) { return s && this.b.getConnection(s.id) && Date.now() - s.t < FORTUNE.idle; }

  async message(conn, pid, m) {
    if (m.a !== 'leave' && this.limited(conn)) return; // getting up is never refused
    const s = await this.load();
    if (m.a === 'look') return this.send(conn, { a: 'state', seat: this.taken(s) ? this.view(s) : null });

    if (m.a === 'sit') {
      if (s && s.id !== conn.id && this.taken(s)) return this.send(conn, { a: 'busy', name: s.name });
      if (s && s.id !== conn.id) this.tell({ a: 'leave', id: s.id }); // a stale seat: clear it for everyone
      this.seat = { id: conn.id, pid, name: conn.state?.name || 'Someone', cards: draw(), flipped: [0, 0, 0], done: false, t: Date.now(), at: Date.now() };
      await this.save();
      return this.tell({ a: 'sit', seat: this.view(this.seat) });
    }

    if (!s || s.id !== conn.id) return;
    if (m.a === 'flip') {
      const n = m.n | 0;
      if (n < 0 || n > 2 || s.flipped[n]) return;
      s.flipped[n] = 1;
      s.t = Date.now();
      this.tell({ a: 'flip', id: conn.id, n }, [conn.id]); // the reader already turned it
      if (s.flipped.every(Boolean) && !s.done) {
        s.done = true;
        const paid = await this.payFor(pid);
        this.tell({ a: 'done', id: conn.id, paid });
        const [i, rev] = s.cards[0];
        await this.b.news?.(`${s.name} drew ${DECK[i].name}${rev ? ', upside down' : ''} at the fortune teller's`, 'fortune'); // the newsstand (server/news.js)
      }
      return this.save();
    }
    if (m.a === 'leave') return this.free(s);
  }

  /** Pays for a finished reading if the coins ledger is there and this player hasn't been paid lately. */
  async payFor(pid) {
    if (!this.b.pay) return 0;
    const key = `fortune:paid:${pid}`;
    const last = (await this.b.ctx.storage.get(key)) || 0;
    if (Date.now() - last < FORTUNE.payEvery) return 0;
    await this.b.ctx.storage.put(key, Date.now());
    await this.b.pay(pid, FORTUNE.pay, 'reading');
    return FORTUNE.pay;
  }

  async free(s) {
    this.seat = null;
    await this.save();
    this.tell({ a: 'leave', id: s.id });
  }

  async close(conn) {
    this.hits.delete(conn.id);
    const s = await this.load();
    if (s?.id === conn.id) await this.free(s);
  }
}

/** Three different cards, some upside down: [[index, reversed], …]. */
function draw() {
  const pool = [...Array(FORTUNE.cards).keys()];
  const out = [];
  for (let k = 0; k < 3; k++) {
    const j = Math.floor(rand() * pool.length);
    out.push([pool.splice(j, 1)[0], rand() < FORTUNE.reversed ? 1 : 0]);
  }
  return out;
}
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
