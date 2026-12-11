// The temple up the path north of the block (src/world/temple-plan.js says where everything is). The server
// keeps what everyone shares: who rang the great bell lately (two or more people within 3 s make a chord),
// the paper lanterns in the sky (5 coins each, at most 10 at once, four minutes each), and who sits on which
// cushion: 6 round the courtyard's bowl, 4 inside the hall. Sitting pays "calm": 1 coin every 30 s alone, 2 with
// someone else sitting, up to 20 an hour. After 60 s in one go the hall's spirit will speak with you
// (server/spirit.js) for the rest of that visit.
//
// Messages, all { t: 'temple', a, … }:
//   in:  ring · lantern (req) · sit { i } · stand · spirit { q, … } (server/spirit.js)
//   out: state { lanterns, seats } (to one, on connect) · ring { id, name, n, chord } · lantern { l } · seats { seats }
//        · calm { s, every, capped } (to a sitter, every few seconds: how far to the next coin) · spirit-ok (to one: it will speak)
//        · reply { req, ok, msg, need } (to one: how a lantern went)

import { TEMPLE, cushionAt } from '../src/world/temple-plan.js';
import { Spirit } from './spirit.js';

const CALM = { every: 30, alone: 1, together: 2, perHour: 20, tick: 5 }; // seconds, coins

export class Temple {
  constructor(block) {
    this.b = block;
    this.rings = []; // { pid, at }
    this.lanterns = []; // { id, name, color, seed, at }
    this.seats = new Array(TEMPLE.seats).fill(null); // conn id or null
    this.calm = new Map(); // pid → { s: seconds toward the next payout, hour, got }
    this.hits = new Map(); // conn id → last ring (ms)
    this.timer = null;
    this.seq = 0;
    this.since = new Map(); // conn id → when it sat down (ms), for the spirit
    this.spirit = new Spirit(block);
  }

  view() {
    const now = Date.now();
    this.lanterns = this.lanterns.filter((l) => now - l.at < TEMPLE.lanternLife);
    return { lanterns: this.lanterns.map((l) => ({ ...l, age: now - l.at })), seats: this.seats };
  }

  catchUp(conn) { conn.send(JSON.stringify({ t: 'temple', a: 'state', ...this.view() })); }

  near(conn, at) {
    const s = conn.state;
    return s && Math.hypot((s.x || 0) - at.x, (s.z || 0) - at.z) <= TEMPLE.serverNear;
  }

  async message(conn, pid, m) {
    if (m.a === 'ring') return this.ring(conn, pid);
    if (m.a === 'lantern') return this.lantern(conn, pid, m.req);
    if (m.a === 'sit') return this.sit(conn, +m.i);
    if (m.a === 'stand') return this.stand(conn);
    if (m.a === 'spirit' && conn.state?.spiritOk) return this.spirit.message(conn, pid, m);
  }

  ring(conn, pid) {
    const now = Date.now();
    if (now - (this.hits.get(conn.id) || 0) < 1800 || !this.near(conn, TEMPLE.bell)) return;
    this.hits.set(conn.id, now);
    this.rings = this.rings.filter((r) => now - r.at < TEMPLE.chordWindow && r.pid !== pid);
    this.rings.push({ pid, at: now });
    const n = this.rings.length; // different people in the last 3 s, this one included
    this.b.broadcast(JSON.stringify({ t: 'temple', a: 'ring', id: conn.id, name: conn.state.name, n, chord: n >= 2 }));
  }

  async lantern(conn, pid, req) {
    const reply = (r) => conn.send(JSON.stringify({ t: 'temple', a: 'reply', req, ...r }));
    if (!this.near(conn, TEMPLE.stand)) return reply({ ok: false, msg: 'Walk up to the lantern stand first.' });
    const live = this.view().lanterns.length;
    if (live >= TEMPLE.lanternsMax) return reply({ ok: false, msg: 'The sky is full of lanterns. Wait a moment for one to fade.' });
    const r = await this.b.spend(pid, TEMPLE.lanternPrice, 'lantern');
    if (!r.ok) return reply(r);
    const l = { id: `${Date.now().toString(36)}-${++this.seq}`, name: conn.state.name, color: conn.state.color, seed: Math.random() * 1000, at: Date.now() };
    this.lanterns.push(l);
    this.b.broadcast(JSON.stringify({ t: 'temple', a: 'lantern', l: { ...l, age: 0 } }));
    reply({ ok: true });
    this.b.news?.(`${conn.state.name} released a lantern at the temple`, 'note');
  }

  sit(conn, i) {
    if (!(i >= 0 && i < TEMPLE.seats) || !conn.state?.pid) return;
    if (this.seats[i] && this.seats[i] !== conn.id) return this.sendSeats(conn);
    if (!this.near(conn, cushionAt(i))) return;
    for (let k = 0; k < this.seats.length; k++) if (this.seats[k] === conn.id) this.seats[k] = null;
    this.seats[i] = conn.id;
    if (!this.since.has(conn.id)) this.since.set(conn.id, Date.now());
    this.sendSeats();
    this.timer ??= setTimeout(() => this.tick(), CALM.tick * 1000);
  }

  stand(conn) {
    let changed = false;
    for (let k = 0; k < this.seats.length; k++) if (this.seats[k] === conn.id) { this.seats[k] = null; changed = true; }
    this.since.delete(conn.id);
    if (changed) this.sendSeats();
  }

  close(conn) { this.stand(conn); this.hits.delete(conn.id); this.spirit.close(conn); }

  sendSeats(only) {
    const msg = JSON.stringify({ t: 'temple', a: 'seats', seats: this.seats });
    if (only) only.send(msg);
    else this.b.broadcast(msg);
  }

  /** Every few seconds while anyone sits: people who wandered off stand up; sitting with someone else pays a little. */
  async tick() {
    this.timer = null;
    const conns = new Map();
    for (const c of this.b.getConnections()) conns.set(c.id, c);
    let changed = false;
    for (let k = 0; k < this.seats.length; k++) {
      const c = this.seats[k] && conns.get(this.seats[k]);
      if (this.seats[k] && (!c || !this.near(c, cushionAt(k)) || Math.hypot(c.state.x - cushionAt(k).x, c.state.z - cushionAt(k).z) > 2.5)) { this.seats[k] = null; changed = true; }
    }
    if (changed) this.sendSeats();
    for (const id of this.since.keys()) if (!this.seats.includes(id)) this.since.delete(id);
    const now = Date.now();
    for (const id of new Set(this.seats.filter(Boolean))) { // sat a minute in one go: the spirit will speak (for this visit)
      const c = conns.get(id);
      if (c && !c.state?.spiritOk && now - (this.since.get(id) || now) >= TEMPLE.spiritAfter * 1000) {
        c.setState({ ...c.state, spiritOk: true }); // kept on the connection (it outlives hibernation), so for this visit
        c.send(JSON.stringify({ t: 'temple', a: 'spirit-ok' }));
      }
    }
    const sitters = new Map(); // pid → its connections sitting
    for (const id of this.seats) {
      const c = id && conns.get(id), pid = c?.state?.pid;
      if (pid) sitters.set(pid, [...(sitters.get(pid) || []), c]);
    }
    const together = sitters.size >= 2, pay = together ? CALM.together : CALM.alone;
    const hour = Math.floor(now / 3600e3);
    for (const [pid, cs] of sitters) {
      let a = this.calm.get(pid);
      if (!a || a.hour !== hour) this.calm.set(pid, (a = { s: a?.s || 0, hour, got: 0 }));
      const capped = a.got >= CALM.perHour;
      if (!capped) a.s += CALM.tick;
      if (a.s >= CALM.every) {
        a.s -= CALM.every;
        const n = Math.min(pay, CALM.perHour - a.got);
        a.got += n;
        await this.b.pay(pid, n, 'calm');
      }
      const msg = JSON.stringify({ t: 'temple', a: 'calm', s: a.s, every: CALM.every, capped: a.got >= CALM.perHour, together });
      for (const c of cs) c.send(msg);
    }
    if (this.seats.some(Boolean)) this.timer = setTimeout(() => this.tick(), CALM.tick * 1000);
  }
}
