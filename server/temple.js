// The temple up the path north of the block (src/world/temple-plan.js says where everything is). The server
// keeps what everyone shares: who rang the great bell lately (two or more people within 3 s make a chord),
// the paper lanterns in the sky (5 coins each, at most 10 at once, four minutes each), and who sits on which
// cushion (sitting with someone else for 30 s pays 2 "calm" coins, up to 10 an hour).
//
// Messages, all { t: 'temple', a, … }:
//   in:  ring · lantern (req) · sit { i } · stand
//   out: state { lanterns, seats } (to one, on connect) · ring { id, name, n, chord } · lantern { l } · seats { seats }
//        · reply { req, ok, msg, need } (to one: how a lantern went)

import { TEMPLE, cushionAt } from '../src/world/temple-plan.js';

const CALM = { every: 30, pay: 2, perHour: 10, tick: 5 }; // seconds, coins

export class Temple {
  constructor(block) {
    this.b = block;
    this.rings = []; // { pid, at }
    this.lanterns = []; // { id, name, color, seed, at }
    this.seats = new Array(TEMPLE.cushions).fill(null); // conn id or null
    this.calm = new Map(); // pid → { s: seconds toward the next payout, hour, got }
    this.hits = new Map(); // conn id → last ring (ms)
    this.timer = null;
    this.seq = 0;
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
    if (!(i >= 0 && i < TEMPLE.cushions) || !conn.state?.pid) return;
    if (this.seats[i] && this.seats[i] !== conn.id) return this.sendSeats(conn);
    if (!this.near(conn, cushionAt(i))) return;
    for (let k = 0; k < this.seats.length; k++) if (this.seats[k] === conn.id) this.seats[k] = null;
    this.seats[i] = conn.id;
    this.sendSeats();
    this.timer ??= setTimeout(() => this.tick(), CALM.tick * 1000);
  }

  stand(conn) {
    let changed = false;
    for (let k = 0; k < this.seats.length; k++) if (this.seats[k] === conn.id) { this.seats[k] = null; changed = true; }
    if (changed) this.sendSeats();
  }

  close(conn) { this.stand(conn); this.hits.delete(conn.id); }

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
    const sitting = [...new Set(this.seats.filter(Boolean).map((id) => conns.get(id)?.state?.pid).filter(Boolean))];
    if (sitting.length >= 2) {
      const hour = Math.floor(Date.now() / 3600e3);
      for (const pid of sitting) {
        let a = this.calm.get(pid);
        if (!a || a.hour !== hour) this.calm.set(pid, (a = { s: a?.s || 0, hour, got: 0 }));
        a.s += CALM.tick;
        if (a.s >= CALM.every) {
          a.s -= CALM.every;
          if (a.got + CALM.pay <= CALM.perHour) { a.got += CALM.pay; await this.b.pay(pid, CALM.pay, 'calm'); }
        }
      }
    }
    if (this.seats.some(Boolean)) this.timer = setTimeout(() => this.tick(), CALM.tick * 1000);
  }
}
