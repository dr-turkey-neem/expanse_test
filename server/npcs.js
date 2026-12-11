// The block's cast: a few felt folk who aren't neighbors. They don't claim plots or build; each has one
// job, and the block's server runs them so every tab sees the same thing (like server/neighbors.js).
//
//   Mabel   the market hall's shopkeeper: tidies the stalls, greets you by name, says which stalls are
//           free and what's for sale ("Ana's 'Sunset' is lovely, 30 coins"), and cheers every sale.
//           She stands where the hall is (HALL in src/places/pic-rules.js), so she follows it if it moves.
//   Biscuit a felt cat: naps in sunny spots round the plaza, and follows you for a bit if you stand still
//           near her. Pages purr when you're close (src/people/npcs.js).
//   Odo     a street musician by the fountain: pages near him hear his tune; he bows to whoever stays to listen.
//   Posy    the mail carrier: walks to the plot of someone who's here and drops a letter with a line
//           from the Block Paper (server/news.js). Only that player's page opens it.
//
// To a page each is a player with `npc: '<role>'` and `neighbor: true` (so it strolls at the pace it's
// sent and isn't counted as a person here), a felt body by its `kind` (src/people/npcs.js), plus
// { t: 'say', id, text } bubbles and { t: 'npc', id, do: 'bow' | 'letter', ... }.
// Cheap: they think twice a second, only while someone is here, and a move goes out once per stretch.
import { PLAZA } from '../src/world/plaza.js';
import { SPACES } from '../src/world/layout.js';
import { HALL, KINDS, UNITS } from '../src/places/pic-rules.js';

const THINK = 500; // ms
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

const MUSIC = { a: (3 * Math.PI) / 8, r: 7.6 }; // Odo's spot on the terrace's outer edge, between a bench and the bay
export const MUSICIAN_AT = { x: Math.cos(MUSIC.a) * MUSIC.r, z: Math.sin(MUSIC.a) * MUSIC.r };

const CAST = [
  { id: 'npc-mabel', role: 'keeper', name: 'Mabel', kind: 'npcKeeper', color: '#c9824f', pace: 1.1 },
  { id: 'npc-biscuit', role: 'cat', name: 'Biscuit', kind: 'npcCat', color: '#e0a43c', pace: 1.2 },
  { id: 'npc-odo', role: 'musician', name: 'Odo', kind: 'npcMusician', color: '#3b5b92', pace: 1 },
  { id: 'npc-posy', role: 'mail', name: 'Posy', kind: 'npcMail', color: '#d2493f', pace: 1.6 },
];

const LINES = {
  keeper: {
    free: ['Hello {name}! The {unit} is free: {rent} coins for the rest of your day.', 'Welcome, {name}! A {unit} is waiting for someone. {rent} coins and it is yours today.'],
    pic: ["Hello {name}! {maker}'s '{title}' is lovely, {price} coins.", "{name}, have you seen {maker}'s '{title}'? Only {price} coins.", "Welcome {name}! '{title}' by {maker} just went up. {price} coins."],
    hello: ['Hello {name}! Welcome to the market.', 'Hi {name}! Every stall is taken today. Have a look round.', '{name}! Come in, come in.'],
    idle: ['A little dust here, a little dust there.', 'Straightening the signs. Again.', 'Lovely things today.', 'Who will draw something for the stalls next?'],
    sold: ["Sold! '{title}' has found a home.", "Wonderful! {maker}'s '{title}' is sold.", "Hooray, '{title}' is going home with someone!"],
    rented: ['Welcome to stall {n}, {name}! Good luck.', 'Stall {n} is open for business: hello, {name}!'],
  },
  cat: {
    nap: ['Mrrp.', '...zzz', 'Prrrt.'],
    follow: ['Mew?', 'Mrrow!', 'Prrp!'],
  },
  musician: {
    hello: ['Hello {name}. Something gentle?', 'Evening, {name}. This one is new.', 'Ah, a listener! Hi {name}.'],
    bow: ['Thank you for listening, {name}.', 'Thank you, {name}. That one was for you.', 'You are kind to stay, {name}.'],
    idle: ['La la... hmm, from the top.', 'The fountain keeps the beat.', 'Every block needs a song.'],
  },
  mail: {
    drop: ['Post for {name}!', 'A letter for {name}!', 'Mail, {name}! Hot off the paper.'],
    idle: ['Lovely day for a walk.', 'Letters, letters, letters.', 'Mind the post!'],
  },
};
const EXTRA_NEWS = ['The fountain is running clear today.', 'Someone left a ball by the hoops.', 'The fortune teller has a new deck.', 'The market hall has stalls to rent.', 'There is a temple up the path to the north.'];

export class Cast {
  constructor(block) {
    this.b = block;
    this.timer = null;
    this.here = new Map();
    this.seen = null; // what the market looked like last time: sold drawings and stall renters
  }

  wake() {
    if (this.timer) return;
    this.tick();
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    for (const c of [...this.here.values()]) this.remove(c);
  }

  list() {
    const now = Date.now();
    return [...this.here.values()].map((c) => this.asPlayer(c, now));
  }

  catchUp(conn) {
    for (const c of this.here.values()) if (c.leg) conn.send(JSON.stringify(this.poseMsg(c, c.leg.x1, c.leg.z1)));
  }

  // ---------- the loop ----------

  tick() {
    clearTimeout(this.timer);
    this.timer = null;
    const people = this.b.neighbors.people();
    if (!people.size) { for (const c of [...this.here.values()]) this.remove(c); return; }
    const now = Date.now();
    this.track(people, now);
    for (const who of CAST) if (!this.here.has(who.id)) this.arrive(who, now);
    for (const c of this.here.values()) {
      this.where(c, now);
      try { this[c.who.role](c, people, now); } catch (e) { console.error('cast', c.who.id, e); }
    }
    this.timer = setTimeout(() => this.tick(), THINK);
  }

  /** How long each person has stood still (for the cat and the musician). */
  track(people, now) {
    this.still ??= new Map();
    for (const [pid, p] of people) {
      const s = this.still.get(pid);
      if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 0.4) this.still.set(pid, { x: p.x, z: p.z, since: now });
    }
    for (const pid of this.still.keys()) if (!people.has(pid)) this.still.delete(pid);
  }
  stillFor(pid, now) { const s = this.still.get(pid); return s ? now - s.since : 0; }

  arrive(who, now) {
    const [x, z] = this.home(who);
    const c = { who, id: who.id, x, z, h: 0, leg: null, path: [], until: now + rnd(1000, 4000), lastSaid: 0, greeted: new Map(), nextIdle: now + rnd(20e3, 40e3) };
    if (who.role === 'musician') c.h = Math.atan2(x, z); // faces out, toward the people
    this.here.set(who.id, c);
    this.b.broadcast(JSON.stringify({ t: 'join', p: this.asPlayer(c, now) }));
  }

  remove(c) {
    this.here.delete(c.id);
    this.b.broadcast(JSON.stringify({ t: 'leave', id: c.id }));
  }

  home(who) {
    if (who.role === 'keeper') return [HALL.x, HALL.front - 2.2]; // on the forecourt, in front of the hall's middle (its fronts face north, toward the plaza)
    if (who.role === 'musician') return [MUSICIAN_AT.x, MUSICIAN_AT.z];
    if (who.role === 'cat') return this.napSpots()[0];
    return [0, 9.5];
  }

  // ---------- Mabel, the shopkeeper ----------

  keeper(c, people, now) {
    const shop = this.b.shops();
    if (!shop.stalls) { shop.load().catch(() => {}); return; }
    this.market(c, shop, people);
    if (this.walking(c, now)) return;
    const L = LINES.keeper;
    for (const [pid, p] of people) {
      if (Math.hypot(p.x - c.x, p.z - c.z) > 7 || now - (c.greeted.get(pid) || -1e12) < 120e3) continue;
      c.greeted.set(pid, now);
      this.face(c, p.x, p.z, now);
      this.emote(c, 'wave');
      const free = shop.stalls.findIndex((s) => !s.owner);
      const pics = shop.stalls.flatMap((s) => s.items).map((id) => shop.pics.get(id)).filter((d) => d && !d.sold && d.by !== pid);
      if (pics.length && (free < 0 || Math.random() < 0.6)) {
        const d = pick(pics);
        this.say(c, fill(pick(L.pic), { name: p.name, maker: d.name, title: d.title, price: d.price }), true);
      } else if (free >= 0) {
        const k = KINDS[UNITS[free]?.kind] || KINDS.stall; // each size has its own rent
        this.say(c, fill(pick(L.free), { name: p.name, unit: k.label.toLowerCase(), rent: k.rent }), true);
      }
      else this.say(c, fill(pick(L.hello), { name: p.name }), true);
      c.until = now + 3000;
      return;
    }
    if (now < c.until) return;
    // tidy: walk to a stall's front, give it a dust (a little bounce), now and then say so
    const [hx, hz] = this.home(c.who);
    const spots = [[hx, hz], [hx - 1.3, hz + 0.4], [hx + 1.3, hz + 0.4], [hx, hz + 1]];
    const [x, z] = pick(spots);
    this.walkLine(c, x, z, now);
    c.until = now + rnd(7000, 13000);
    setTimeout(() => this.here.get(c.id) === c && this.emote(c, 'bounce'), 2500);
    if (now >= c.nextIdle && this.near(people, c, 18)) { c.nextIdle = now + rnd(30e3, 60e3); this.say(c, pick(L.idle)); }
  }

  /** Cheers what changed at the market since last look: a sale, a new renter. */
  market(c, shop, people) {
    const sold = new Set([...shop.pics.values()].filter((d) => d.sold).map((d) => d.id));
    const renters = shop.stalls.map((s) => s.owner);
    const was = this.seen;
    this.seen = { sold, renters };
    if (!was) return;
    for (const id of sold) {
      if (was.sold.has(id)) continue;
      const d = shop.pics.get(id);
      this.emote(c, 'spin');
      return void this.say(c, fill(pick(LINES.keeper.sold), { title: d.title, maker: d.name }), true);
    }
    renters.forEach((pid, i) => {
      if (!pid || was.renters[i] === pid) return;
      this.emote(c, 'bounce');
      this.say(c, fill(pick(LINES.keeper.rented), { n: i + 1, name: shop.stalls[i].name || people.get(pid)?.name || 'friend' }), true);
    });
  }

  // ---------- Biscuit, the cat ----------

  napSpots() {
    const out = [];
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2 + 0.3; out.push([Math.cos(a) * 9.7, Math.sin(a) * 9.7]); } // beside the benches
    for (const is of PLAZA.islands) { const d = Math.hypot(is.x, is.z); out.push([is.x - (is.x / d) * (is.r + 1.3), is.z - (is.z / d) * (is.r + 1.3)]); } // the fountain side of each island
    return out;
  }

  cat(c, people, now) {
    if (this.walking(c, now)) return;
    // someone standing still close by: tag along for a bit
    if (!c.follow && now > (c.followAgain || 0)) {
      for (const [pid, p] of people) {
        if (Math.hypot(p.x - c.x, p.z - c.z) < 4 && this.stillFor(pid, now) > 2500) {
          c.follow = { pid, until: now + 25e3 };
          this.emote(c, 'bounce');
          this.say(c, pick(LINES.cat.follow), true);
          break;
        }
      }
    }
    if (c.follow) {
      const p = people.get(c.follow.pid);
      if (!p || now > c.follow.until) { c.follow = null; c.followAgain = now + 40e3; c.until = 0; }
      else {
        const d = Math.hypot(p.x - c.x, p.z - c.z);
        if (d > 2) {
          const k = (d - 1.2) / d;
          this.walkTo(c, c.x + (p.x - c.x) * k, c.z + (p.z - c.z) * k, now, 2.4);
        }
        return;
      }
    }
    if (now < c.until) return;
    // off to another sunny spot for a nap
    const spots = this.napSpots().filter(([x, z]) => Math.hypot(x - c.x, z - c.z) > 3);
    const [x, z] = pick(spots);
    if (this.walkTo(c, x, z, now)) {
      c.until = now + rnd(25e3, 45e3);
      c.napLine = true;
    } else c.until = now + 3000;
  }

  // ---------- Odo, the musician ----------

  musician(c, people, now) {
    for (const [pid, p] of people) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d > 6) continue;
      const stay = this.stillFor(pid, now);
      if (stay > 9000 && now - (c.greeted.get(pid) || -1e12) > 90e3) {
        c.greeted.set(pid, now);
        this.b.broadcast(JSON.stringify({ t: 'npc', id: c.id, do: 'bow' }));
        this.say(c, fill(pick(LINES.musician.bow), { name: p.name }), true);
        return;
      }
    }
    if (now >= c.nextIdle && this.near(people, c, 16)) { c.nextIdle = now + rnd(40e3, 80e3); this.say(c, pick(LINES.musician.idle)); }
  }

  // ---------- Posy, the mail carrier ----------

  mail(c, people, now) {
    if (this.walking(c, now)) return;
    if (c.delivery) {
      const { pid } = c.delivery;
      c.delivery = null;
      const p = people.get(pid);
      if (p) {
        this.emote(c, 'bounce');
        this.say(c, fill(pick(LINES.mail.drop), { name: p.name }), true);
        const news = (this.b.paper?.items || []).map((i) => i.text).filter(Boolean);
        const text = pick(news.length ? news.slice(0, 8) : EXTRA_NEWS);
        const msg = JSON.stringify({ t: 'npc', id: c.id, do: 'letter', to: pid, from: c.who.name, x: +c.x.toFixed(2), z: +c.z.toFixed(2), text });
        for (const conn of this.b.getConnections()) if (conn.state?.pid === pid) conn.send(msg);
      }
      c.until = now + rnd(5000, 9000);
      return;
    }
    if (now < c.until) return;
    // whose plot is owned by someone here, and not visited lately
    c.visited ??= new Map();
    const homes = Object.entries(this.b.world.plots).filter(([, pl]) => pl.owner && people.has(pl.owner) && now - (c.visited.get(pl.owner) || -1e12) > 150e3);
    if (homes.length) {
      const [plotId, pl] = pick(homes);
      const sp = SPACES.find((s) => s.id === plotId);
      const [x, z] = this.b.neighbors.local(sp, 1.2, 12.5); // on the path by the plot's plaza corner
      if (this.walkTo(c, x, z, now)) { c.delivery = { pid: pl.owner }; c.visited.set(pl.owner, now); return; }
    }
    // nobody to deliver to: a stroll round the plaza
    const a = rnd(0, Math.PI * 2);
    if (!this.walkTo(c, Math.cos(a) * 10.4, Math.sin(a) * 10.4, now)) c.until = now + 3000;
    else c.until = now + rnd(6000, 12000);
    if (now >= c.nextIdle && this.near(people, c, 14)) { c.nextIdle = now + rnd(40e3, 80e3); this.say(c, pick(LINES.mail.idle)); }
  }

  // ---------- walking (like server/neighbors.js: one pose per stretch, each page walks it) ----------

  where(c, now) {
    const l = c.leg;
    if (!l) return;
    const k = l.dur > 0 ? Math.min(1, (now - l.t0) / l.dur) : 1;
    c.x = l.x0 + (l.x1 - l.x0) * k;
    c.z = l.z0 + (l.z1 - l.z0) * k;
  }

  walking(c, now) {
    if (c.leg && now < c.leg.t0 + c.leg.dur - 250) return true;
    if (c.leg) { c.x = c.leg.x1; c.z = c.leg.z1; c.leg = null; }
    const next = c.path.shift();
    if (!next) return false;
    const d = Math.hypot(next[0] - c.x, next[1] - c.z);
    c.leg = { x0: c.x, z0: c.z, x1: next[0], z1: next[1], t0: now, dur: (d / c.pace) * 1000 + 200 };
    c.h = Math.atan2(next[0] - c.x, next[1] - c.z);
    this.b.broadcast(JSON.stringify(this.poseMsg(c, next[0], next[1])));
    return true;
  }

  /** Walks round what's in the way, on the neighbors' grid (server/neighbors.js route). */
  walkTo(c, x, z, now, pace = c.who.pace) {
    const path = this.b.neighbors.route(c.x, c.z, x, z);
    if (!path) return false;
    c.pace = pace;
    c.path = path;
    c.leg = null;
    this.walking(c, now);
    return true;
  }

  /** A short straight walk (inside the market hall, off the neighbors' grid). */
  walkLine(c, x, z, now) {
    c.pace = c.who.pace;
    c.path = [[x, z]];
    c.leg = null;
    this.walking(c, now);
  }

  face(c, x, z, now) {
    const d = Math.hypot(x - c.x, z - c.z) || 1;
    const tx = c.x + ((x - c.x) / d) * 0.25, tz = c.z + ((z - c.z) / d) * 0.25;
    c.path = [];
    c.leg = { x0: c.x, z0: c.z, x1: tx, z1: tz, t0: now, dur: 400 };
    c.h = Math.atan2(x - c.x, z - c.z);
    c.pace = 0.8;
    this.b.broadcast(JSON.stringify(this.poseMsg(c, tx, tz)));
  }

  near(people, c, r) { return [...people.values()].some((p) => Math.hypot(p.x - c.x, p.z - c.z) < r); }

  // ---------- talking to pages ----------

  asPlayer(c, now) {
    this.where(c, now);
    return { id: c.id, name: c.who.name, kind: c.who.kind, color: c.who.color, x: +c.x.toFixed(2), z: +c.z.toFixed(2), h: +c.h.toFixed(2), neighbor: true, npc: c.who.role };
  }

  poseMsg(c, x, z) {
    return { t: 'pose', id: c.id, x: +x.toFixed(2), z: +z.toFixed(2), h: +c.h.toFixed(2), s: c.pace || c.who.pace, neighbor: true };
  }

  emote(c, e) { this.b.broadcast(JSON.stringify({ t: 'emote', id: c.id, e })); }

  say(c, text, must = false) {
    const now = Date.now();
    if (!must && now - c.lastSaid < 12e3) return false;
    c.lastSaid = now;
    this.b.broadcast(JSON.stringify({ t: 'say', id: c.id, text }));
    return true;
  }
}
