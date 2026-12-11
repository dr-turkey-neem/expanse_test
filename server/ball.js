// Felt ball: one big felt ball in the plaza that everyone in the block plays with at once. The server owns
// it: it rolls it (src/places/ball-rules.js) about 20 times a second while anyone is near the plaza, and
// sleeps otherwise. Neighbors walking by push it; a player's bump comes from their own page, which runs
// the same physics a step ahead and tells the server what it saw (checked against where the server last
// saw them, so you can only bump a ball you're near). Through a hoop: a goal for whoever touched it last,
// a point on the board (per player, for this session: it clears when the block empties) and 2 coins,
// now and then.
//
// Messages, all { t: 'ball', a, … }:
//   in:  kick { n, x, z, vx, vz } (your page bumped it: where it was and how it's rolling now) · ping { n }
//   out: s { x, z, vx, vz, by?, n? } (where it is; `by`/`n` answer a kick) · goal { side, id, name, top }
//        · drop { x, z } (a fresh ball falls in) · pong { n } (to one)

import { BALL, rollBall, pushBall, inPlaza, through } from '../src/places/ball-rules.js';

const PAY = { n: 2, every: 30e3, perHour: 20 }; // a goal pays 2, at most once every 30 s and 20 coins an hour per player
const TOP = 4;
const CHEER = {
  them: ['Goal! Lovely, {name}!', 'Right through the hoop, {name}!', 'What a shot, {name}!', 'Did everyone see that? {name}!', 'Felt-ball champion: {name}!', 'Ooh, {name}! Again!'],
  me: ['Ha! Did you see that?', 'Oh! I did not expect that to go in.', 'A lucky bounce, I promise.', 'Still got it!'],
  nudge: ['Here, catch!', 'Your ball, I think!', 'Coming your way!', 'Pass!', 'One for you!'],
};
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const r2 = (v) => Math.round(v * 100) / 100;

export class Ball {
  constructor(block) {
    this.b = block;
    this.ball = { x: BALL.drop[0], z: BALL.drop[1], vx: 0, vz: 0 };
    this.scores = new Map(); // pid (or a neighbor's id) → { name, n }
    this.last = null; // who touched it last: { id, pid, name, nb }
    this.held = 0; // after a goal: when the fresh ball drops
    this.timer = null;
    this.t = 0;
    this.moving = false;
    this.hits = new Map(); // conn id → recent kick times
    this.paid = new Map(); // pid → { at, hour, n }
    this.nbNext = Date.now() + 12e3; // when a neighbor may come and nudge the ball
  }

  // ---------- what the room calls ----------

  /** Someone moved, said hello or bumped the ball: run, if anyone is near the plaza. */
  wake() {
    if (this.timer) return;
    this.t = Date.now();
    this.timer = setTimeout(() => this.tick(), 1000 / BALL.hz);
  }

  /** A page that just connected: where the ball is and the board. */
  catchUp(conn) {
    conn.send(JSON.stringify({ t: 'ball', a: 's', ...this.state(), held: !!this.held, top: this.top() }));
  }

  /** Someone left: when the block is empty, the board clears and the ball goes back. */
  close(conn) {
    for (const c of this.b.getConnections()) if (c.id !== conn.id && c.state?.pid) return;
    this.scores.clear();
    this.last = null;
    Object.assign(this.ball, { x: BALL.drop[0], z: BALL.drop[1], vx: 0, vz: 0 });
    this.held = 0;
  }

  async message(conn, m) {
    if (m.a === 'ping') return conn.send(JSON.stringify({ t: 'ball', a: 'pong', n: m.n | 0 }));
    if (m.a !== 'kick' || !conn.state?.pid || this.limited(conn)) return;
    const s = conn.state, b = this.ball, n = m.n | 0;
    const ok = !this.held && Math.hypot((s.x || 0) - b.x, (s.z || 0) - b.z) < BALL.r + BALL.pusher + BALL.reach;
    if (ok) {
      const x = +m.x, z = +m.z, vx = +m.vx, vz = +m.vz;
      if ([x, z, vx, vz].every(Number.isFinite)) {
        const pz = b.z;
        if (Math.hypot(x - b.x, z - b.z) < 2.5) { b.x = x; b.z = z; } // their page's ball, a moment ahead of ours
        const v = Math.hypot(vx, vz), k = v > BALL.maxV ? BALL.maxV / v : 1;
        b.vx = vx * k;
        b.vz = vz * k;
        this.last = { id: conn.id, pid: s.pid, name: s.name || 'Someone' };
        const g = through(pz, b.z, b.x);
        if (g) return this.goal(g);
        rollBall(b, 0); // out of anything it was pushed into
      }
    }
    this.moving = true;
    this.b.broadcast(JSON.stringify({ t: 'ball', a: 's', ...this.state(), by: conn.id, n }));
    this.wake();
  }

  // ---------- the loop ----------

  tick() {
    this.timer = null;
    const now = Date.now(), dt = Math.min(0.1, (now - this.t) / 1000);
    this.t = now;
    const near = this.people().filter((p) => inPlaza(p.x, p.z, 10));
    if (!near.length) { this.release(now); return; } // nobody near the plaza: the ball sleeps where it is
    const b = this.ball;
    if (this.held) {
      if (now >= this.held) this.drop();
    } else {
      let pushed = false;
      for (const n of this.neighbors()) {
        const p = this.nbAt(n, now);
        if (pushBall(b, p.x, p.z, p.vx, p.vz) > 0.05) { pushed = true; this.last = { id: n.id, name: n.folk.name, nb: true }; }
      }
      const was = this.moving;
      this.moving = pushed || Math.hypot(b.vx, b.vz) > 0;
      if (this.moving) {
        const r = rollBall(b, dt);
        if (r.goal) this.goal(r.goal);
        else this.b.broadcast(JSON.stringify({ t: 'ball', a: 's', ...this.state() }));
      } else if (was) this.b.broadcast(JSON.stringify({ t: 'ball', a: 's', ...this.state() })); // it came to rest: say so once
    }
    this.neighborsPlay(now, near);
    this.timer = setTimeout(() => this.tick(), 1000 / BALL.hz);
  }

  state() {
    const b = this.ball;
    return { x: r2(b.x), z: r2(b.z), vx: r2(b.vx), vz: r2(b.vz) };
  }

  top() {
    return [...this.scores.values()].sort((a, b) => b.n - a.n).slice(0, TOP).map(({ name, n }) => ({ name, n }));
  }

  goal(side) {
    const b = this.ball, who = this.last;
    b.vx = b.vz = 0;
    this.held = Date.now() + 1700;
    this.moving = false;
    if (who) {
      const key = who.pid || who.id;
      const e = this.scores.get(key) || { name: who.name, n: 0 };
      e.name = who.name;
      e.n++;
      this.scores.set(key, e);
    }
    this.b.broadcast(JSON.stringify({ t: 'ball', a: 'goal', side, id: who?.id || '', name: who?.name || '', top: this.top() }));
    if (who?.pid) this.payGoal(who.pid);
    // the paper: a first goal, then every fifth, so a busy match doesn't flood it (server/news.js)
    const goals = who && this.scores.get(who.pid || who.id)?.n;
    if (goals === 1) this.b.news?.(`${who.name} scored a goal in Felt ball`, 'goal');
    else if (goals && goals % 5 === 0) this.b.news?.(`${who.name} has scored ${goals} goals in Felt ball`, 'goal');
    // a neighbor cheers (or brags)
    const nbs = this.neighbors().filter((n) => !n.leaving);
    const n = nbs.find((x) => x.id === who?.id) || pick(nbs);
    if (n && this.b.neighbors) {
      this.b.neighbors.say(n, who?.id === n.id ? pick(CHEER.me) : pick(CHEER.them).replace('{name}', who?.name || 'someone'), true);
      this.b.neighbors.emote(n, 'bounce');
    }
  }

  drop() {
    this.held = 0;
    Object.assign(this.ball, { x: BALL.drop[0], z: BALL.drop[1], vx: 0, vz: 0 });
    this.last = null;
    this.b.broadcast(JSON.stringify({ t: 'ball', a: 'drop', ...this.state() }));
  }

  async payGoal(pid) {
    const now = Date.now(), hour = Math.floor(now / 3600e3);
    const p = this.paid.get(pid) || { at: 0, hour, n: 0 };
    if (p.hour !== hour) Object.assign(p, { hour, n: 0 });
    if (now - p.at < PAY.every || p.n + PAY.n > PAY.perHour) return;
    p.at = now;
    p.n += PAY.n;
    this.paid.set(pid, p);
    await this.b.pay?.(pid, PAY.n, 'goal');
  }

  limited(conn) {
    const now = Date.now();
    const h = (this.hits.get(conn.id) || []).filter((t) => now - t < 1000);
    h.push(now);
    this.hits.set(conn.id, h);
    return h.length > 25;
  }

  people() {
    const out = [];
    for (const c of this.b.getConnections()) if (c.state?.pid) out.push({ id: c.id, name: c.state.name, x: c.state.x || 0, z: c.state.z || 0 });
    return out;
  }

  // ---------- neighbors ----------

  neighbors() { return this.b.neighbors ? [...this.b.neighbors.here.values()] : []; }

  /** Where a neighbor is and how fast they're going, from the walk they're on. */
  nbAt(n, now) {
    this.b.neighbors.where(n, now);
    const l = n.leg;
    const going = l && now < l.t0 + l.dur;
    return { x: n.x, z: n.z, vx: going ? ((l.x1 - l.x0) / l.dur) * 1000 : 0, vz: going ? ((l.z1 - l.z0) / l.dur) * 1000 : 0 };
  }

  /** Now and then a neighbor who isn't busy comes over and nudges a lonely ball back toward people. */
  neighborsPlay(now, near) {
    const N = this.b.neighbors;
    if (!N) return;
    const b = this.ball;
    for (const n of this.neighbors()) {
      if (n.game !== 'ball') continue;
      const plan = n.ballPlan;
      const idle = !n.leg && !n.path.length;
      if (n.leaving || now > plan.until) { this.free(n, now); continue; }
      if (!idle) continue;
      if (plan.stage === 'approach') {
        // behind the ball, facing whoever is nearest: walk through it
        const p = this.nearest(near);
        if (!p) { this.free(n, now); continue; }
        const d = Math.hypot(p.x - b.x, p.z - b.z) || 1, ux = (p.x - b.x) / d, uz = (p.z - b.z) / d;
        plan.stage = 'push';
        n.pace = 2.3;
        n.path = [[b.x + ux * 2.4, b.z + uz * 2.4]];
        n.leg = null;
        N.stepWalk(n, now);
        N.say(n, pick(CHEER.nudge));
      } else { this.free(n, now); }
    }
    if (now < this.nbNext || this.held || this.moving) return;
    this.nbNext = now + 8e3 + Math.random() * 10e3;
    if (this.neighbors().some((n) => n.game)) return;
    // only a ball nobody is near, with someone in the plaza to send it to
    const p = this.nearest(near);
    if (!p || near.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 6) || !inPlaza(p.x, p.z)) return;
    const free = this.neighbors().filter((n) => !n.leaving && !n.game && n.goal?.kind !== 'build' && now >= n.busyUntil && Math.hypot(n.x - b.x, n.z - b.z) < 34);
    const n = free.sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
    if (!n) return;
    const d = Math.hypot(p.x - b.x, p.z - b.z) || 1, ux = (p.x - b.x) / d, uz = (p.z - b.z) / d;
    const ax = b.x - ux * 1.9, az = b.z - uz * 1.9;
    if (Math.abs(ax) > 14.5 || Math.abs(az) > 14.5) return; // no room behind it
    n.game = 'ball';
    n.ballPlan = { stage: 'approach', until: now + 25e3 };
    n.pace = 2.6;
    if (!N.walkTo(n, ax, az, now, { kind: 'game' }, true)) this.free(n, now);
  }

  nearest(near) {
    const b = this.ball;
    let best = null, bd = Infinity;
    for (const p of near) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  free(n, now) {
    if (n.game !== 'ball') return;
    n.game = null;
    n.pace = 0;
    n.ballPlan = null;
    n.goal = null;
    n.until = now + 2500;
  }

  release(now) { for (const n of this.neighbors()) this.free(n, now); }
}
