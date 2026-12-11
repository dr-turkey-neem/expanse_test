// Wisp tag: anyone at the tag bell by the fountain starts a round for everyone in the plaza (neighbors
// play too). One player is "it"; touching someone passes it on (no tag-backs for a moment). A round
// lasts two minutes; whoever was "it" the least time wins and gets 3 coins (at most once every few
// minutes). Leaving the plaza means you're out of the round. The server decides every tag from the
// poses it has, so it's the same for everyone.
//
// Messages, all { t: 'tag', a, … }:
//   in:  start
//   out: state { on, it, ids, out, left } (to one, on connect) · start { it, ids, left } · it { id, from }
//        · out { id } · end { id, name, secs, times } · need { have } (to one: not enough players)

import { inPlaza } from '../src/places/ball-rules.js';
import { plazaSdf } from '../src/world/plaza.js';

export const TAG = {
  round: 120e3, // ms
  reach: 1.5, // m between two wisps' middles counts as a touch (their glows overlap; a little slack for latency)
  noBack: 3000, // ms the one who just tagged you is safe from you
  need: 2,
  bell: [-3.4, 7.2], // where the bell stands (src/places/tag.js draws it)
  near: 6, // m from the bell to start a round (a little slack for latency)
  pay: 3,
  payEvery: 4 * 60e3,
  hz: 10,
  chase: 2.8, flee: 2.5, roam: 1.7, // m/s: neighbors play at a beatable pace (people walk 3.4, jog 7.5)
};
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const LINES = {
  it: ["I'm it! Here I come…", 'Oh no, me? Ready or not!', 'Tag! Wait, no, I am it.'],
  win: ['I won? I was barely it at all!', 'Hooray! Good game, everyone!'],
  cheer: ['Well played, {name}!', 'Good game! {name} wins!', '{name} was too quick for me.'],
};

export class Tag {
  constructor(block) {
    this.b = block;
    this.round = null;
    this.timer = null;
    this.paid = new Map(); // pid → when
    this.hits = new Map();
  }

  catchUp(conn) { conn.send(JSON.stringify({ t: 'tag', a: 'state', ...this.view() })); }

  view() {
    const r = this.round;
    if (!r) return { on: false };
    const ps = [...r.ps.values()];
    return { on: true, it: r.it, ids: ps.map((p) => p.id), out: ps.filter((p) => p.out).map((p) => p.id), left: Math.max(0, r.ends - Date.now()) };
  }

  message(conn, m) {
    if (m.a !== 'start' || !conn.state?.pid || this.round) return;
    const now = Date.now();
    if (now - (this.hits.get(conn.id) || 0) < 1500) return;
    this.hits.set(conn.id, now);
    const s = conn.state;
    if (Math.hypot((s.x || 0) - TAG.bell[0], (s.z || 0) - TAG.bell[1]) > TAG.near) return;
    const ps = new Map();
    for (const c of this.b.getConnections()) {
      const q = c.state;
      if (q?.pid && inPlaza(q.x || 0, q.z || 0)) ps.set(c.id, { id: c.id, pid: q.pid, name: q.name || 'Someone', t: 0, out: false });
    }
    for (const n of this.neighbors()) ps.set(n.id, { id: n.id, name: n.folk.name, nb: n, t: 0, out: false });
    if (ps.size < TAG.need) return conn.send(JSON.stringify({ t: 'tag', a: 'need', have: ps.size }));
    // a person is "it" first, so the round starts with someone chasing
    const people = [...ps.values()].filter((p) => !p.nb);
    const it = pick(people.length ? people : [...ps.values()]).id;
    this.round = { it, ps, ends: now + TAG.round, noBack: null, t: now, think: 0 };
    for (const p of ps.values()) if (p.nb) { const n = p.nb; n.game = 'tag'; n.ballPlan = null; n.pace = TAG.roam; n.path = []; n.leg = null; n.tagNext = 0; }
    this.b.broadcast(JSON.stringify({ t: 'tag', a: 'start', ...this.view() }));
    this.timer = setTimeout(() => this.tick(), 1000 / TAG.hz);
  }

  close() {} // a player who leaves is out at the next tick

  // ---------- the round ----------

  tick() {
    this.timer = null;
    const r = this.round;
    if (!r) return;
    const now = Date.now(), dt = now - r.t;
    r.t = now;
    const conns = new Map();
    for (const c of this.b.getConnections()) if (c.state?.pid) conns.set(c.id, c.state);
    // where everyone is; anyone who left the plaza (or the block) is out
    const at = new Map();
    for (const p of r.ps.values()) {
      if (p.out) continue;
      if (p.nb) {
        if (p.nb.leaving || !this.b.neighbors?.here.has(p.nb.folk.id)) { this.out(p); continue; }
        this.b.neighbors.where(p.nb, now);
        at.set(p.id, { x: p.nb.x, z: p.nb.z });
        continue;
      }
      const s = conns.get(p.id);
      if (!s || !inPlaza(s.x || 0, s.z || 0, 0.6)) { this.out(p); continue; }
      at.set(p.id, { x: s.x || 0, z: s.z || 0 });
    }
    const inn = [...r.ps.values()].filter((p) => !p.out);
    if (inn.length < TAG.need || now >= r.ends) return this.end();
    // "it" left: it passes to whoever is nearest to where they were
    if (!at.has(r.it)) {
      const last = r.lastAt || { x: 0, z: 0 };
      const next = inn.sort((a, b) => dist(at.get(a.id), last) - dist(at.get(b.id), last))[0];
      this.pass(next.id, null, now);
    }
    r.ps.get(r.it).t += dt;
    const me = at.get(r.it);
    r.lastAt = me;
    // a touch passes it on (not straight back to whoever just tagged you)
    let best = null, bd = TAG.reach;
    for (const p of inn) {
      if (p.id === r.it || (r.noBack && r.noBack.id === p.id && now < r.noBack.until)) continue;
      const d = dist(at.get(p.id), me);
      if (d <= bd) { bd = d; best = p; }
    }
    if (best) this.pass(best.id, r.it, now);
    this.neighborsPlay(r, at, now);
    this.timer = setTimeout(() => this.tick(), 1000 / TAG.hz);
  }

  pass(id, from, now) {
    const r = this.round;
    r.it = id;
    r.noBack = from ? { id: from, until: now + TAG.noBack } : null;
    this.b.broadcast(JSON.stringify({ t: 'tag', a: 'it', id, from: from || '' }));
    const p = r.ps.get(id);
    if (p?.nb && Math.random() < 0.6) this.b.neighbors.say(p.nb, pick(LINES.it));
  }

  out(p) {
    p.out = true;
    this.b.broadcast(JSON.stringify({ t: 'tag', a: 'out', id: p.id }));
  }

  async end() {
    const r = this.round;
    this.round = null;
    clearTimeout(this.timer);
    this.timer = null;
    const inn = [...r.ps.values()].filter((p) => !p.out).sort((a, b) => a.t - b.t);
    const win = inn[0];
    const times = [...r.ps.values()].sort((a, b) => a.t - b.t).map((p) => ({ name: p.name, secs: Math.round(p.t / 1000), out: p.out }));
    if (win) this.b.news?.(`${win.name} won a round of Wisp tag`, 'tag');
    this.b.broadcast(JSON.stringify({ t: 'tag', a: 'end', id: win?.id || '', name: win?.name || '', secs: win ? Math.round(win.t / 1000) : 0, times }));
    const now = Date.now();
    for (const p of r.ps.values()) {
      if (!p.nb) continue;
      const n = p.nb;
      if (n.game === 'tag') { n.game = null; n.pace = 0; n.goal = null; n.until = now + 3000; }
      if (!n.leaving && this.b.neighbors) {
        if (p === win) this.b.neighbors.say(n, pick(LINES.win), true);
        else if (win) this.b.neighbors.say(n, pick(LINES.cheer).replace('{name}', win.name), true);
        this.b.neighbors.emote(n, p === win ? 'spin' : 'bounce');
      }
    }
    if (win?.pid && now - (this.paid.get(win.pid) || 0) >= TAG.payEvery) {
      this.paid.set(win.pid, now);
      await this.b.pay?.(win.pid, TAG.pay, 'tag');
    }
  }

  // ---------- neighbors play along ----------

  neighbors() { return this.b.neighbors ? [...this.b.neighbors.here.values()].filter((n) => !n.leaving) : []; }

  neighborsPlay(r, at, now) {
    const N = this.b.neighbors;
    if (!N) return;
    for (const p of r.ps.values()) {
      if (!p.nb || p.out || now < p.nb.tagNext) continue;
      const n = p.nb, me = at.get(p.id);
      n.tagNext = now + 450 + Math.random() * 200;
      let dest = null;
      if (!inPlaza(me.x, me.z, -1.5)) { n.pace = 3.2; dest = [me.x * 0.5, me.z * 0.5]; } // coming in from their plot
      else if (r.it === p.id) {
        // chase whoever is nearest (not the one who just tagged them)
        let tgt = null, td = Infinity;
        for (const [id, q] of at) {
          if (id === p.id || (r.noBack && r.noBack.id === id && now < r.noBack.until)) continue;
          const d = dist(q, me);
          if (d < td) { td = d; tgt = q; }
        }
        if (tgt) { n.pace = td < 3 ? TAG.chase * 1.3 : TAG.chase; dest = [tgt.x, tgt.z]; }
      } else {
        const it = at.get(r.it), d = it ? dist(it, me) : Infinity;
        if (d < 6.5) {
          // run away from "it", along the way that stays in the plaza
          n.pace = r.noBack?.id === p.id ? TAG.flee * 1.4 : TAG.flee; // just tagged someone: off and away
          const ux = (me.x - it.x) / (d || 1), uz = (me.z - it.z) / (d || 1);
          for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
            const c = Math.cos(turn), s = Math.sin(turn);
            const x = me.x + (ux * c - uz * s) * 4, z = me.z + (ux * s + uz * c) * 4;
            if (plazaSdf(x, z) < -2 && Math.hypot(x, z) > 6.8) { dest = [x, z]; break; }
          }
        } else if (!n.leg && !n.path.length && Math.random() < 0.25) {
          n.pace = TAG.roam;
          const a = Math.random() * Math.PI * 2;
          let rr = 7 + Math.random() * 9;
          while (rr > 7 && plazaSdf(Math.cos(a) * rr, Math.sin(a) * rr) > -2) rr -= 0.5; // stay on the paving
          dest = [Math.cos(a) * rr, Math.sin(a) * rr];
        }
      }
      if (dest && !N.walkTo(n, dest[0], dest[1], now, { kind: 'game' }, true)) { n.path = [dest]; n.leg = null; N.stepWalk(n, now); }
    }
  }
}

const dist = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity);
