// Agent neighbors: wisps the block's server runs, who live in empty plots until real people arrive,
// so a fresh block isn't a ghost town. Who they are, what they build and what they say is plain data
// in server/neighbor-folk.js.
//
// To every page a neighbor is just another player (join, pose, emote, leave), with `neighbor: true`
// so its name tag wears a small "neighbor" badge, plus one new message: { t: 'say', id, text }.
// Everything runs here, so every tab sees the same neighbor in the same place doing the same thing.
//
//   How many   one or two, only while fewer than four people are here, and only on plots nobody owns.
//              A full block has none.
//   Their plot shows as free to claim (the plot's owner stays empty). When someone claims it, the
//              neighbor says goodbye and its pieces become theirs, a welcome gift; it moves to another
//              empty plot, or leaves.
//   Building   one piece at a time, slowly, through the same rules a player's edits go through
//              (src/build/rules.js), as if the plot were theirs. Piece ids say whose and where
//              (nb-fern-p2-3), so progress is just "which of my pieces exist": nothing else is stored.
//   Cheap      they only think while someone is here (a few times a second), and a move goes out once
//              per walk, not per step: each page walks the wisp there itself. When the block empties
//              they stop, and the room can sleep.
import { applyOp, axis, wallEnds, cellOf, ck } from '../src/build/model.js';
import { canPlace, canPaint, zoneAt } from '../src/build/rules.js';
import { PIECES, PAINTS } from '../src/build/catalog.js';
import { SPACES, center } from '../src/world/layout.js';
import { PLAZA } from '../src/world/plaza.js';
import { FOLK, ABOUT_YOUR_PLOT, MANNERS as M } from './neighbor-folk.js';
import { NEIGHBOR_MADE } from './news.js';

const PLAZA_THINGS = [ // the plaza's solid things (src/world/block.js colliders, src/world/plaza.js), with a little room to pass
  { x: 0, z: 0, r: 5.2 }, // the fountain
  ...PLAZA.islands.map((is) => ({ x: is.x, z: is.z, r: is.r + 0.8 })), // grass islands
  { x: PLAZA.shop.x, z: PLAZA.shop.z, r: 3.6 }, // The Catalog
  { x: PLAZA.tent.x, z: PLAZA.tent.z, r: 3.2 }, // the fortune teller's tent
  { x: PLAZA.kiosk.x, z: PLAZA.kiosk.z, r: 2.4 }, // the kiosk
];
const CHUNK = 16; // the server's stored paint chunks (server/index.js)
const GN = 112, G0 = -56; // the grid neighbors find their way on: 1 m squares over the block and a little beyond
const cell = (v) => Math.floor(v - G0);
const mid = (i) => G0 + i + 0.5;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const plotOf = (id) => SPACES.find((s) => s.id === id);

/** Weighted choice from { key: weight }. */
function choose(weights) {
  let sum = 0;
  for (const w of Object.values(weights)) sum += w;
  let r = Math.random() * sum;
  for (const [k, w] of Object.entries(weights)) if ((r -= w) <= 0) return k;
  return Object.keys(weights)[0];
}

export class Neighbors {
  constructor(block) {
    this.b = block;
    this.here = new Map(); // folk id → a neighbor in this block right now
    this.timer = null;
  }

  // ---------- what the room calls ----------

  /** Someone arrived, or the room woke: start thinking if there's anyone to think for. */
  wake() {
    if (this.timer) return;
    this.tick();
  }

  /** The block is starting over (Block.reset): everyone waves off at once, and the thinking stops. */
  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    for (const n of [...this.here.values()]) this.remove(n);
  }

  /** Neighbors as players, for a page that just connected. */
  list() {
    const now = Date.now();
    return [...this.here.values()].map((n) => this.asPlayer(n, now));
  }

  /** After the welcome: where each neighbor is walking to, so a late page walks them too. */
  catchUp(conn) {
    for (const n of this.here.values()) if (n.leg) conn.send(JSON.stringify(this.poseMsg(n, n.leg.x1, n.leg.z1)));
  }

  /** A player claimed a plot. If a neighbor lived there, it hands it over: its pieces become the new owner's. */
  async claimed(plotId, pid, name) {
    const w = this.b.world;
    const gift = [];
    for (const p of w.pieces.values()) {
      if (!String(p.owner).startsWith('nb-')) continue;
      if (zoneAt(p.x, p.z)?.plot !== plotId && !(PIECES[p.type]?.kind === 'opening' && zoneAt(...this.openingAt(p))?.plot === plotId)) continue;
      gift.push({ ...p, owner: pid });
    }
    if (gift.length) {
      for (const p of gift) w.pieces.set(p.id, p);
      this.b.broadcast(JSON.stringify({ t: 'ops', by: 'neighbors', ops: gift.map((p) => ({ o: 'put', p })) }));
      await this.b.save(new Map(gift.map((p) => [p.id, p])), new Set(), new Set());
    }
    const n = [...this.here.values()].find((x) => x.plot === plotId);
    if (!n) return;
    this.say(n, n.folk.lines.bye.replace('{name}', name), true);
    this.emote(n, n.folk.wave);
    n.plot = null;
    n.busyUntil = Date.now() + 3500; // a moment to say goodbye before moving on
    n.leg = null;
    n.goal = null;
  }

  // ---------- the loop ----------

  tick() {
    clearTimeout(this.timer);
    this.timer = null;
    const people = this.people();
    if (!people.size) {
      // nobody here: neighbors go quiet and the room can sleep. They come back when someone does.
      for (const n of [...this.here.values()]) this.remove(n);
      return;
    }
    if (!this.swept) {
      // a fresh start (a restart or a deploy): pages that stayed connected may still show neighbors who aren't here now
      this.swept = true;
      for (const f of FOLK) if (!this.here.has(f.id)) this.b.broadcast(JSON.stringify({ t: 'leave', id: `nb-${f.id}` }));
    }
    const now = Date.now();
    this.obs = null; // what's in the way, looked at once per tick
    this.balance(people, now);
    for (const n of this.here.values()) this.think(n, people, now);
    this.timer = setTimeout(() => this.tick(), M.think);
  }

  /** Real players here now: pid → { name, x, z } (two tabs of one player count once). */
  people() {
    const out = new Map();
    for (const c of this.b.getConnections()) {
      const s = c.state;
      if (s?.pid && !out.has(s.pid)) out.set(s.pid, { name: s.name, x: s.x || 0, z: s.z || 0 });
    }
    return out;
  }

  freePlots() {
    return Object.entries(this.b.world.plots).filter(([, pl]) => !pl.owner).map(([id]) => id);
  }

  /** How many neighbors there should be, and who: a neighbor whose pieces are on a free plot comes back to it. */
  balance(people, now) {
    const free = this.freePlots();
    const want = Math.max(0, Math.min(M.max, 4 - people.size, free.length));
    for (const n of [...this.here.values()]) if (n.leaving && now >= n.leaving) this.remove(n);
    const staying = [...this.here.values()].filter((n) => !n.leaving);
    // too many: one waves goodbye (one without a plot first)
    if (staying.length > want) {
      const n = staying.find((x) => !x.plot) || staying[staying.length - 1];
      this.leave(n, now);
      staying.splice(staying.indexOf(n), 1);
    }
    // a neighbor without a plot finds another, or leaves
    for (const n of staying) {
      if (n.plot || now < n.busyUntil) continue;
      const spot = this.choosePlot(n.folk, free);
      if (spot) this.settle(n, spot, now);
      else this.leave(n, now);
    }
    // too few: someone moves in
    if (staying.length < want) {
      const taken = new Set([...this.here.values()].map((n) => n.plot));
      const open = free.filter((id) => !taken.has(id));
      const folk = this.nextFolk(open);
      const spot = folk && this.choosePlot(folk, open);
      if (spot) this.arrive(folk, spot, now);
    }
  }

  /** The next neighbor to move in: one whose pieces already stand on an open plot first, else any of the others. */
  nextFolk(open) {
    const away = FOLK.filter((f) => !this.here.has(f.id));
    return away.find((f) => open.some((id) => this.hasPieces(f, id))) || pick(away);
  }

  hasPieces(folk, plotId) {
    for (const p of this.b.world.pieces.values()) if (p.owner === `nb-${folk.id}` && zoneAt(p.x, p.z)?.plot === plotId) return true;
    return false;
  }

  /** A free plot for this neighbor: its own old one, else one no other neighbor has built on. */
  choosePlot(folk, open) {
    const taken = new Set([...this.here.values()].map((n) => n.plot));
    const ok = open.filter((id) => !taken.has(id));
    const others = (id) => [...this.b.world.pieces.values()].some((p) => String(p.owner).startsWith('nb-') && p.owner !== `nb-${folk.id}` && zoneAt(p.x, p.z)?.plot === id);
    return ok.find((id) => this.hasPieces(folk, id)) || ok.find((id) => !others(id)) || ok[0] || null;
  }

  arrive(folk, plotId, now) {
    const pl = plotOf(plotId);
    const [cx, cz] = center(pl);
    const [x, z] = this.local(pl, rnd(2, 4), rnd(11, 14)); // where they appear: their plot, near the plaza
    const n = {
      folk, id: `nb-${folk.id}`, pid: `nb-${folk.id}`, plot: plotId,
      x: Number.isFinite(x) ? x : cx, z: Number.isFinite(z) ? z : cz, h: 0,
      leg: null, path: [], goal: null, until: now + M.firstBuild * 1000, busyUntil: 0,
      nextBuild: now + M.firstBuild * 1000, nextIdle: now + rnd(...M.idleEvery) * 1000, lastSaid: 0, // arrive, look around, then the first piece
      greeted: new Map(), about: new Map(), skip: new Set(), leaving: 0, stuck: 0,
    };
    this.here.set(folk.id, n);
    this.b.broadcast(JSON.stringify({ t: 'join', p: this.asPlayer(n, now) }));
    this.emote(n, 'brighten');
  }

  /** Moves a neighbor who lost their plot to a new one: they walk over and carry on building there. */
  settle(n, plotId, now) {
    n.plot = plotId;
    n.skip.clear();
    n.nextBuild = now + M.firstBuild * 1000 * 2;
    const pl = plotOf(plotId);
    for (let k = 0; k < 6; k++) {
      const [x, z] = this.local(pl, rnd(2, 12), rnd(2, 12));
      if (this.walkTo(n, x, z, now, { kind: 'wander' })) return;
    }
  }

  leave(n, now) {
    n.leaving = now + 3500;
    n.game = null; // done playing
    n.pace = 0;
    this.say(n, n.folk.lines.leaving, true);
    this.emote(n, n.folk.wave);
    n.leg = null;
    n.path = [];
  }

  remove(n) {
    this.here.delete(n.folk.id);
    this.b.broadcast(JSON.stringify({ t: 'leave', id: n.id }));
  }

  // ---------- one neighbor's mind ----------

  think(n, people, now) {
    this.where(n, now);
    if (n.game) { if (!n.leaving) this.stepWalk(n, now); return; } // playing in the plaza (server/ball.js, server/tag.js): the game steers
    if (n.leaving || now < n.busyUntil) return;
    const walking = this.stepWalk(n, now);

    // manners first: someone close gets a wave and a hello (not mid-build)
    if (n.goal?.kind !== 'build') {
      for (const [pid, p] of people) {
        if (Math.hypot(p.x - n.x, p.z - n.z) > M.near) continue;
        if (now - (n.greeted.get(pid) || -1e12) < M.again * 1000) continue;
        n.greeted.set(pid, now);
        this.face(n, p.x, p.z, now);
        this.emote(n, n.folk.wave);
        this.say(n, pick(n.folk.lines.hello).replace('{name}', p.name), true);
        n.busyUntil = now + 2600;
        n.until = now + 2600;
        return;
      }
    }
    if (!n.plot) return;

    // passing someone's plot: say something nice about it
    const zn = zoneAt(n.x, n.z);
    const pl = zn?.kind === 'plot' ? this.b.world.plots[zn.plot] : null;
    if (pl?.owner && people.has(pl.owner) && now - (n.about.get(pl.owner) || -1e12) > M.aboutEvery * 1000) {
      if (this.say(n, pick(ABOUT_YOUR_PLOT[this.plotKind(zn.plot, pl.owner)]).replace('{name}', people.get(pl.owner).name))) n.about.set(pl.owner, now);
    }

    // now and then, a line to whoever can hear
    if (now >= n.nextIdle) {
      n.nextIdle = now + rnd(...M.idleEvery) * 1000;
      const anyone = [...people.values()].some((p) => Math.hypot(p.x - n.x, p.z - n.z) < M.hear);
      if (anyone && !walking) this.say(n, pick(n.folk.lines.idle));
    }

    if (walking || now < n.until) return;

    // arrived somewhere
    if (n.goal?.kind === 'build') {
      this.build(n, n.goal.step, now);
      n.goal = null;
      n.until = now + rnd(2500, 4500);
      return;
    }
    n.goal = null;

    // what next: build if it's time, else wander
    const step = now >= n.nextBuild ? this.nextStep(n) : -1;
    if (step >= 0) {
      if (this.approach(n, step, now)) return;
      n.skip.add(step); // can't get there: skip it this time
      return;
    }
    if (step === -1 && now >= n.nextBuild) n.nextBuild = now + 60e3; // nothing left to build: look again later
    this.wander(n, people, now);
  }

  wander(n, people, now) {
    const pl = plotOf(n.plot);
    const where = choose(n.folk.likes);
    let dest = null;
    if (where === 'home') dest = this.local(pl, rnd(-2, 13), rnd(-2, 13));
    else if (where === 'sit') {
      const spot = this.sitSpot(n);
      if (spot && this.walkTo(n, spot[0], spot[1], now, { kind: 'wander', stay: rnd(8000, 16000) }, true)) return; // a good long read
      dest = this.local(pl, rnd(3, 13), rnd(3, 13));
    }
    else if (where === 'fountain') { const a = rnd(0, Math.PI * 2); dest = [Math.cos(a) * rnd(7, 8.2), Math.sin(a) * rnd(7, 8.2)]; }
    else if (where === 'fortune') { const a = (Math.PI * 3) / 4 + rnd(-0.6, 0.6); dest = [PLAZA.tent.x + Math.cos(a) * 5.6, PLAZA.tent.z + Math.sin(a) * 5.6]; } // in front of the tent, on the fountain side, watching
    else if (where === 'edge') {
      const edges = SPACES.filter((s) => s.kind === 'edge' && s.plots.includes(pl.n));
      const e = pick(edges);
      const [cx, cz] = center(e);
      dest = [cx + rnd(-6, 6), cz + rnd(-6, 6)];
    } else if (where === 'visit') {
      const theirs = Object.entries(this.b.world.plots).filter(([, p]) => p.owner && people.has(p.owner));
      if (theirs.length) dest = this.local(plotOf(pick(theirs)[0]), rnd(-5, 5), rnd(9, 13)); // their plot's plaza side: close enough to admire
    }
    if (!dest || !this.walkTo(n, dest[0], dest[1], now, { kind: 'wander' })) n.until = now + rnd(1500, 3000);
  }

  /** Where a neighbor's mind says they are, from the walk they're on. */
  where(n, now) {
    const l = n.leg;
    if (!l) return;
    const k = l.dur > 0 ? Math.min(1, (now - l.t0) / l.dur) : 1;
    n.x = l.x0 + (l.x1 - l.x0) * k;
    n.z = l.z0 + (l.z1 - l.z0) * k;
  }

  /** Walks on: starts the next stretch a moment before this one ends, so the page never stops in between. Returns true while walking. */
  stepWalk(n, now) {
    if (n.leg && now < n.leg.t0 + n.leg.dur - 300) return true;
    if (n.leg) { n.x = n.leg.x1; n.z = n.leg.z1; n.leg = null; }
    const next = n.path.shift();
    if (!next) {
      if (n.wasWalking) { n.wasWalking = false; n.until = Math.max(n.until, now + (n.goal?.stay || rnd(2000, 6000))); }
      return false;
    }
    const d = Math.hypot(next[0] - n.x, next[1] - n.z);
    n.leg = { x0: n.x, z0: n.z, x1: next[0], z1: next[1], t0: now, dur: (d / (n.pace || M.walk)) * 1000 + (n.pace ? 60 : 250) };
    n.wasWalking = true;
    n.h = Math.atan2(next[0] - n.x, next[1] - n.z);
    this.b.broadcast(JSON.stringify(this.poseMsg(n, next[0], next[1])));
    return true;
  }

  walkTo(n, x, z, now, goal, loose = false) {
    if ((!loose && !this.clear(x, z, 0.6)) || this.inside(x, z)) return false;
    let path = this.route(n.x, n.z, x, z);
    if (!path && ++n.stuck >= 8) path = [[x, z]]; // boxed in somehow: a wisp can float over, just this once
    if (!path) return false;
    n.stuck = 0;
    n.path = path;
    n.leg = null;
    n.goal = goal;
    this.stepWalk(n, now);
    return true;
  }

  /** Turns to look at someone: a tiny step toward them (pages turn a wisp the way it moves). */
  face(n, x, z, now) {
    const d = Math.hypot(x - n.x, z - n.z) || 1;
    const tx = n.x + ((x - n.x) / d) * 0.3, tz = n.z + ((z - n.z) / d) * 0.3;
    n.path = [];
    n.leg = { x0: n.x, z0: n.z, x1: tx, z1: tz, t0: now, dur: 400 };
    n.h = Math.atan2(x - n.x, z - n.z);
    this.b.broadcast(JSON.stringify(this.poseMsg(n, tx, tz, 0.8)));
  }

  // ---------- building ----------

  /** The first plan step not yet built here (and not skipped), or -1. */
  nextStep(n) {
    if (this.b.world.plots[n.plot]?.showcase) return -1; // the showcase plot (server/showcase.js) is finished as it is
    const plan = n.folk.plan;
    for (let i = 0; i < plan.length; i++) {
      if (n.skip.has(i)) continue;
      if (!this.built(n, i)) return i;
    }
    return -1;
  }

  pieceId(n, i) { return `${n.id}-${n.plot}-${i}`; }

  built(n, i) {
    const s = n.folk.plan[i];
    if (s.paint) {
      const ops = this.paintOp(n, s);
      const m = this.b.world.cells[ops.layer];
      return ops.cells.every(([ix, iz]) => m.get(ck(ix, iz)) === s.paint);
    }
    return this.b.world.pieces.has(this.pieceId(n, i));
  }

  /** Plot-local meters (a across, b toward the plaza's row) to the world. */
  local(pl, a, b) {
    const [cx, cz] = center(pl);
    return [cx - pl.gx * a, cz - pl.gz * b];
  }

  /** Turns: 'plaza' faces the block's middle row, 'home' faces away. */
  turn(pl, r) {
    if (r === 'plaza') return pl.gz < 0 ? 0 : Math.PI;
    if (r === 'home') return pl.gz < 0 ? Math.PI : 0;
    if (r === 'path') return (pl.gx * Math.PI) / 2;
    return r || 0;
  }

  /** The piece (or paint) a plan step makes on this neighbor's plot. */
  stepOp(n, i) {
    const s = n.folk.plan[i];
    const pl = plotOf(n.plot);
    if (s.paint) return this.paintOp(n, s);
    const id = this.pieceId(n, i);
    if (s.wall) {
      const [x0, z0] = this.local(pl, s.wall[0], s.wall[1]);
      const [x1, z1] = this.local(pl, s.wall[2], s.wall[3]);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const r = Math.abs(z1 - z0) < 1e-6 ? (x1 > x0 ? 0 : Math.PI) : z1 < z0 ? Math.PI / 2 : -Math.PI / 2; // axis(r) = [cos r, -sin r]
      return { o: 'put', p: { id, type: 'wall', owner: n.pid, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r, len, mat: s.mat || 'plaster', color: undefined } };
    }
    const def = PIECES[s.type];
    if (def.kind === 'opening') {
      const wi = n.folk.plan.findIndex((w) => w.key === s.on);
      return { o: 'put', p: { id, type: s.type, owner: n.pid, x: 0, z: 0, r: 0, wall: this.pieceId(n, wi), t: s.t || 0, color: def.color } };
    }
    const [x, z] = this.local(pl, s.a, s.b);
    const p = { id, type: s.type, owner: n.pid, x, z, r: this.turn(pl, s.r), color: s.color || def.color };
    if (s.s) p.s = s.s;
    if (s.picks) p.picks = [...s.picks];
    return { o: 'put', p };
  }

  paintOp(n, s) {
    const pl = plotOf(n.plot);
    const [x0, z0] = this.local(pl, s.a[0], s.b[0]);
    const [x1, z1] = this.local(pl, s.a[1], s.b[1]);
    const cells = [];
    for (let ix = cellOf(Math.min(x0, x1) + 0.01); ix <= cellOf(Math.max(x0, x1) - 0.01); ix++)
      for (let iz = cellOf(Math.min(z0, z1) + 0.01); iz <= cellOf(Math.max(z0, z1) - 0.01); iz++) cells.push([ix, iz, s.paint]);
    return { o: 'cells', layer: s.layer || PAINTS[s.paint].layer, cells };
  }

  /** Walks to a spot beside what step i makes (the side facing them first). False if there's no way there. */
  approach(n, i, now) {
    const s = n.folk.plan[i];
    const pl = plotOf(n.plot);
    let x, z, r;
    if (s.paint) { [x, z] = this.local(pl, (s.a[0] + s.a[1]) / 2, (s.b[0] + s.b[1]) / 2); r = Math.min(4, Math.max(s.a[1] - s.a[0], s.b[1] - s.b[0]) / 2 + 1.8); } // beside the patch (outside a room)
    else if (s.wall || s.on) {
      // walls and their doors are built from outside, so nobody walls themselves in
      const w = s.wall ? s : n.folk.plan.find((q) => q.key === s.on);
      const walls = n.folk.plan.filter((q) => q.wall);
      const ca = walls.reduce((t, q) => t + q.wall[0] + q.wall[2], 0) / (walls.length * 2), cb = walls.reduce((t, q) => t + q.wall[1] + q.wall[3], 0) / (walls.length * 2);
      const ma = (w.wall[0] + w.wall[2]) / 2, mb = (w.wall[1] + w.wall[3]) / 2;
      let na = -(w.wall[3] - w.wall[1]), nb = w.wall[2] - w.wall[0];
      const nl = Math.hypot(na, nb) || 1;
      na /= nl; nb /= nl;
      if ((ma - ca) * na + (mb - cb) * nb < 0) { na = -na; nb = -nb; }
      const ta = nb, tb = -na; // along the wall
      for (const off of [0, 0.9, -0.9]) {
        const [sx, sz] = this.local(pl, ma + na * 1.5 + ta * off, mb + nb * 1.5 + tb * off);
        if (this.walkTo(n, sx, sz, now, { kind: 'build', step: i, stay: 1200 })) return true;
      }
      return false;
    } else {
      [x, z] = this.local(pl, s.a, s.b);
      r = (Math.max(...PIECES[s.type].size) * (s.s || 1)) / 2 + 1;
    }
    const toward = Math.atan2(n.z - z, n.x - x);
    for (let k = 0; k < 8; k++) {
      const a = toward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
      if (this.walkTo(n, x + Math.cos(a) * r, z + Math.sin(a) * r, now, { kind: 'build', step: i, stay: 1200 })) return true;
    }
    return false;
  }

  /** In front of their shelf, as if reading. */
  sitSpot(n) {
    const i = n.folk.plan.findIndex((s) => s.type === 'shelf');
    let x, z, f;
    if (i >= 0 && this.built(n, i)) {
      const s = n.folk.plan[i];
      const pl = plotOf(n.plot);
      f = this.turn(pl, s.r); // its front: local +z turned by r
      [x, z] = this.local(pl, s.a, s.b);
    } else {
      // any shelf of theirs on this plot (the showcase's)
      const sh = [...this.b.world.pieces.values()].find((p) => p.type === 'shelf' && p.owner === n.pid && zoneAt(p.x, p.z)?.plot === n.plot);
      if (!sh) return null;
      [x, z, f] = [sh.x, sh.z, sh.r];
    }
    return [x + Math.sin(f) * 1.3 + rnd(-0.3, 0.3), z + Math.cos(f) * 1.3 + rnd(-0.3, 0.3)];
  }

  /** Puts one piece down, checked by the same rules as a player's edit, as if this plot were the neighbor's. */
  build(n, i) {
    const op = this.stepOp(n, i);
    const w = this.b.world;
    const as = { ...w, plots: { ...w.plots, [n.plot]: { ...w.plots[n.plot], owner: n.pid } } };
    if (op.o === 'put') {
      if (op.p.color === undefined) delete op.p.color;
      if (!canPlace(as, n.pid, op.p) || this.crowded(op.p)) { n.skip.add(i); return; }
      applyOp(w, op);
      this.obs = null;
      this.b.broadcast(JSON.stringify({ t: 'ops', by: n.id, ops: [op] }));
      this.b.save(new Map([[op.p.id, op.p]]), new Set(), new Set());
    } else {
      op.cells = op.cells.filter(([ix, iz]) => canPaint(as, n.pid, ix, iz));
      if (!op.cells.length) { n.skip.add(i); return; }
      applyOp(w, op);
      this.b.broadcast(JSON.stringify({ t: 'ops', by: n.id, ops: [op] }));
      const chunks = new Set(op.cells.map(([ix, iz]) => `c:${op.layer}:${Math.floor(ix / CHUNK)},${Math.floor(iz / CHUNK)}`));
      this.b.save(new Map(), new Set(), chunks);
    }
    this.emote(n, 'brighten');
    if (Math.random() < 0.45) this.say(n, pick(n.folk.lines.build));
    if (n.folk.plan.every((_, j) => this.built(n, j))) this.b.news?.(`${n.folk.name} finished the ${NEIGHBOR_MADE[n.folk.id] || 'plot'} on plot ${n.plot.replace(/^p/, '')}`, 'neighbor', `done:${n.id}:${n.plot}`); // the newsstand (server/news.js)
    n.nextBuild = Date.now() + rnd(...M.buildEvery) * 1000;
  }

  /** Something else already stands here (a player's piece, a plot's first trees): don't build on top of it. */
  crowded(p) {
    const def = PIECES[p.type];
    if (def.kind === 'opening' || def.kind === 'wall') return false;
    const r = (Math.max(...def.size) * (p.s || 1)) / 2;
    for (const q of this.b.world.pieces.values()) {
      if (q.id === p.id || q.owner === p.owner || PIECES[q.type]?.kind === 'opening') continue;
      if (PIECES[q.type]?.kind === 'wall') continue;
      const qr = (Math.max(...PIECES[q.type].size) * (q.s || 1)) / 2;
      if (Math.hypot(q.x - p.x, q.z - p.z) < r + qr - 0.2) return true;
    }
    return false;
  }

  openingAt(o) {
    const w = this.b.world.pieces.get(o.wall);
    if (!w) return [o.x, o.z];
    const [dx, dz] = axis(w.r);
    return [w.x + dx * o.t, w.z + dz * o.t];
  }

  /** What this player has built most of, for a kind word as a neighbor passes. */
  plotKind(plotId, pid) {
    const count = { tower: 0, castle: 0, house: 0, garden: 0, home: 0, catalog: 0 };
    for (const p of this.b.world.pieces.values()) {
      if (p.owner !== pid || zoneAt(p.x, p.z)?.plot !== plotId) continue;
      const d = PIECES[p.type];
      if (!d) continue;
      if (['tower', 'towerTop', 'turret'].includes(p.type) || (p.lv || 0) >= 2) count.tower += 3;
      else if (d.kit === 'castle' || p.mat === 'castle' || p.mat === 'battlement') count.castle += 1;
      else if (d.kind === 'wall' || d.kind === 'opening') count.house += 1;
      else if (d.tab === 'nature') count.garden += 1;
      else if (d.tab === 'furnish') count.home += 1;
      else if (d.picks) count.catalog += 2;
    }
    const [best, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return n > 0 ? best : 'empty';
  }

  // ---------- finding a way: straight lines around the fountain, the plaza's shops and what's built ----------

  /** Things in the way: circles (plaza things, built objects) and wall lines. */
  obstacles() {
    if (this.obs) return this.obs;
    const circles = [...PLAZA_THINGS], walls = [];
    for (const p of this.b.world.pieces.values()) {
      const d = PIECES[p.type];
      if (!d || (p.lv || 0) > 0 || d.kind === 'opening') continue;
      if (d.kind === 'wall') { walls.push(wallEnds(p)); continue; }
      if (d.height < 0.1) continue; // rugs: walk right over them
      circles.push({ x: p.x, z: p.z, r: (Math.max(...d.size) * (p.s || 1)) / 2 + 0.5 });
    }
    return (this.obs = { circles, walls });
  }

  clear(x, z, pad = 0) {
    const { circles, walls } = this.obstacles();
    if (circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + pad)) return false;
    return !walls.some((s) => segDist(x, z, s) < 0.6 + pad);
  }

  /** Inside a closed room (walls all around): a neighbor won't aim for it. */
  inside(x, z) {
    const { walls } = this.obstacles();
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => walls.some((s) => crosses(x, z, x + dx * 12, z + dz * 12, s)));
  }

  /** Which 1 m squares of the block are in the way (made once per tick, and again after a piece goes down). */
  grid() {
    if (this.obs?.grid) return this.obs.grid;
    const { circles, walls } = this.obstacles();
    const g = new Uint8Array(GN * GN);
    const mark = (x0, z0, x1, z1, hit) => {
      for (let i = Math.max(0, cell(x0)); i <= Math.min(GN - 1, cell(x1)); i++)
        for (let j = Math.max(0, cell(z0)); j <= Math.min(GN - 1, cell(z1)); j++) if (hit(mid(i), mid(j))) g[i * GN + j] = 1;
    };
    for (const c of circles) mark(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, (x, z) => Math.hypot(x - c.x, z - c.z) < c.r);
    for (const w of walls) mark(Math.min(w[0], w[2]) - 1, Math.min(w[1], w[3]) - 1, Math.max(w[0], w[2]) + 1, Math.max(w[1], w[3]) + 1, (x, z) => segDist(x, z, w) < 0.85);
    // a door (an opening down to the floor) is a way through its wall
    for (const p of this.b.world.pieces.values()) {
      const d = PIECES[p.type];
      if (d?.kind !== 'opening' || d.hole[0] > 0) continue;
      const wl = this.b.world.pieces.get(p.wall);
      if (!wl || (wl.lv || 0) > 0) continue;
      const [ux, uz] = axis(wl.r), half = d.size[0] / 2 + 0.3;
      const cx = wl.x + ux * p.t, cz = wl.z + uz * p.t;
      const door = [cx - ux * half, cz - uz * half, cx + ux * half, cz + uz * half];
      for (let i = cell(cx - 2); i <= cell(cx + 2); i++) for (let j = cell(cz - 2); j <= cell(cz + 2); j++) {
        if (i < 0 || j < 0 || i >= GN || j >= GN) continue;
        if (segDist(mid(i), mid(j), door) < 0.9 && Math.abs((mid(i) - cx) * ux + (mid(j) - cz) * uz) < half) g[i * GN + j] = 0;
      }
    }
    return (this.obs.grid = g);
  }

  /** A path as a few points, around what's in the way (A* on the 1 m grid, then pulled straight), or null if there's no way. */
  route(x0, z0, x1, z1) {
    const g = this.grid();
    const free = (i, j) => i >= 0 && j >= 0 && i < GN && j < GN && !g[i * GN + j];
    // start and end may be right beside something (a shelf you read at): use the nearest open square
    const near = (x, z) => {
      const i = cell(x), j = cell(z);
      if (free(i, j)) return [i, j];
      for (let r = 1; r <= 2; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) if (free(i + di, j + dj)) return [i + di, j + dj];
      return null;
    };
    const a = near(x0, z0), b = near(x1, z1);
    if (!a || !b) return null;
    const key = (i, j) => i * GN + j, goal = key(b[0], b[1]);
    const gs = new Map([[key(a[0], a[1]), 0]]), from = new Map(), open = [[0, a[0], a[1]]], done = new Set();
    const h = (i, j) => { const dx = Math.abs(i - b[0]), dz = Math.abs(j - b[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    let found = false;
    while (open.length && done.size < 6000) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, i, j] = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      const k0 = key(i, j);
      if (done.has(k0)) continue;
      done.add(k0);
      if (k0 === goal) { found = true; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if ((!di && !dj) || !free(i + di, j + dj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue; // no cutting corners
        const k1 = key(i + di, j + dj), gv = gs.get(k0) + (di && dj ? 1.414 : 1);
        if (gv < (gs.get(k1) ?? Infinity)) { gs.set(k1, gv); from.set(k1, k0); open.push([gv + h(i + di, j + dj), i + di, j + dj]); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = goal; k !== undefined; k = from.get(k)) cells.push([mid(Math.floor(k / GN)), mid(k % GN)]);
    cells.reverse();
    cells[cells.length - 1] = [x1, z1];
    // pull it straight: from each point, jump to the farthest one in plain sight
    const sees = (p, q) => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / 0.25);
      for (let s = 1; s < n; s++) {
        const x = p[0] + ((q[0] - p[0]) * s) / n, z = p[1] + ((q[1] - p[1]) * s) / n;
        if (Math.hypot(x - x1, z - z1) < 1 || Math.hypot(x - x0, z - z0) < 1) continue; // the ends may be close to things
        if (!free(cell(x), cell(z))) return false;
      }
      return true;
    };
    const out = [];
    let at = [x0, z0], k = 0;
    while (k < cells.length - 1) {
      let far = cells.length - 1;
      while (far > k + 1 && !sees(at, cells[far])) far--;
      out.push(cells[far]);
      at = cells[far];
      k = far;
    }
    if (!out.length) out.push([x1, z1]);
    return out;
  }

  // ---------- talking to pages ----------

  asPlayer(n, now) {
    this.where(n, now);
    return { id: n.id, name: n.folk.name, kind: 'wisp', look: n.folk.look, color: n.folk.color, x: +n.x.toFixed(2), z: +n.z.toFixed(2), h: +n.h.toFixed(2), neighbor: true };
  }

  poseMsg(n, x, z, s = n.pace || M.walk) {
    return { t: 'pose', id: n.id, x: +x.toFixed(2), z: +z.toFixed(2), h: +n.h.toFixed(2), s, neighbor: true };
  }

  emote(n, e) { this.b.broadcast(JSON.stringify({ t: 'emote', id: n.id, e })); }

  /** Says a line, unless this neighbor spoke very recently (`must` says it anyway). */
  say(n, text, must = false) {
    const now = Date.now();
    if (!must && now - n.lastSaid < M.talkEvery * 1000) return false;
    n.lastSaid = now;
    this.b.broadcast(JSON.stringify({ t: 'say', id: n.id, text }));
    return true;
  }
}

// ---------- a little geometry ----------

function lineHit(x0, z0, x1, z1, [ax, az, bx, bz]) {
  const rx = x1 - x0, rz = z1 - z0, sx = bx - ax, sz = bz - az;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((ax - x0) * sz - (az - z0) * sx) / den, u = ((ax - x0) * rz - (az - z0) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

const crosses = (x0, z0, x1, z1, s) => lineHit(x0, z0, x1, z1, s) !== null;

function segDist(x, z, [ax, az, bx, bz]) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}
