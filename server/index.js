// One block = one room (a Durable Object). It relays who is here and where they are,
// and keeps the block itself: who owns which plot, every placed piece, the painted ground.
// Every change is checked against the same build rules the page uses (src/build/rules.js).
// It also keeps the coins: every player's balance and what they've bought, paid out for being
// social and spent on land and bodies (amounts and rates in src/config.js, COINS).
import { Server, routePartykitRequest, getServerByName } from 'partyserver';
import { emptyWorld, applyOp, cleanPiece, cleanCells, packWorld, seedPieces, ck } from '../src/build/model.js';
import { canEdit, canPlace, canPaint, zoneAt } from '../src/build/rules.js';
import { PIECES } from '../src/build/catalog.js';
import { BLOCK, BODIES, COINS } from '../src/config.js';
import { Fortune } from './fortune.js';
import { Play } from './play.js';
import { Neighbors } from './neighbors.js';
import { Cast } from './npcs.js';
import { layShowcase } from './showcase.js';
import { News } from './news.js';
import { Shops } from './shops.js';
import { Ball } from './ball.js';
import { Tag } from './tag.js';
import { Temple } from './temple.js';
import { CoinDrops } from './coin-drops.js';

const KINDS = new Set(['grownup', 'toy', 'wisp']);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const CHUNK = 16; // cells per side in one stored chunk

async function publicId(key) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`expanse:${key}`));
  return [...new Uint8Array(d)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const chunkKey = (layer, ix, iz) => `c:${layer}:${Math.floor(ix / CHUNK)},${Math.floor(iz / CHUNK)}`;
const EMOTES = new Set(['bounce', 'spin', 'wave', 'brighten']);
// a wisp's looks ({ glow, trail, eyes, hat }): short words, checked by shape only, so new options need no server change
const cleanLook = (l) => {
  const out = {};
  if (l && typeof l === 'object') for (const [k, v] of Object.entries(l).slice(0, 8)) if (/^[a-z]{1,12}$/.test(k) && /^[a-z0-9-]{1,16}$/.test(v)) out[k] = v;
  return out;
};

export class Block extends Server {
  static options = { hibernate: true };

  async onStart() {
    const s = this.ctx.storage;
    this.world = emptyWorld();
    this.neighbors = new Neighbors(this); // agent neighbors in empty plots (server/neighbors.js)
    const plots = await s.get('plots');
    if (plots) Object.assign(this.world.plots, plots);
    for (const p of (await s.list({ prefix: 'pc:' })).values()) this.world.pieces.set(p.id, p);
    for (const [k, chunk] of await s.list({ prefix: 'c:' })) {
      const layer = k.split(':')[1];
      for (const [cell, code] of Object.entries(chunk)) this.world.cells[layer]?.set(cell, code);
    }
    this.wallets = new Map(); // pid → { coins, owned, hour, hang, visits }
    for (const [k, w] of await s.list({ prefix: 'w:' })) this.wallets.set(k.slice(2), w);
    this.acc = new Map(); // pid → seconds toward the next payout; kept in memory only (a restart loses a few seconds)
    if (!(await s.get('seeded'))) {
      const seeds = seedPieces();
      for (const p of seeds) this.world.pieces.set(p.id, p);
      await s.put(Object.fromEntries(seeds.map((p) => [`pc:${p.id}`, p])));
      await s.put('seeded', true);
    }
  }

  onConnect(conn) {
    const players = [];
    for (const c of this.getConnections()) if (c.id !== conn.id && c.state?.name) players.push({ id: c.id, ...c.state });
    players.push(...this.neighbors.list(), ...this.cast().list());
    conn.send(JSON.stringify({ t: 'welcome', you: conn.id, players }));
    this.neighbors.catchUp(conn);
    this.cast().catchUp(conn); // the shopkeeper, the cat, the musician, the mail carrier (server/npcs.js)
    this.shops().catchUp(conn); // the market hall's stalls (server/shops.js)
    this.games().ball.catchUp(conn); // the plaza's live games (server/ball.js, server/tag.js)
    this.games().tag.catchUp(conn);
    this.templeGrounds().catchUp(conn); // the temple up the path (server/temple.js)
    this.drops().catchUp(conn); // found coins lying about (server/coin-drops.js)
  }

  templeGrounds() { return (this.temple ??= new Temple(this)); }
  drops() { return (this.coinDrops ??= new CoinDrops(this)); }

  games() { return { ball: (this.ball ??= new Ball(this)), tag: (this.tag ??= new Tag(this)) }; }

  async onMessage(conn, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') return this.hello(conn, m);
    if (m.t === 'pose' && conn.state) {
      const p = { x: +m.x || 0, z: +m.z || 0, h: +m.h || 0, s: +m.s || 0 };
      const from = { x: conn.state.x || 0, z: conn.state.z || 0 };
      conn.setState({ ...conn.state, ...p });
      this.drops().wake();
      this.drops().pose(conn, from); // floated over a found coin?
      this.broadcast(JSON.stringify({ t: 'pose', id: conn.id, ...p }), [conn.id]);
      this.games().ball.wake(); // someone moving near the plaza wakes the ball
      return;
    }
    if (m.t === 'emote' && conn.state && EMOTES.has(m.e)) {
      this.broadcast(JSON.stringify({ t: 'emote', id: conn.id, e: m.e }), [conn.id]);
      return;
    }
    const pid = conn.state?.pid;
    if (!pid) return;
    if (m.t === 'claim') return this.claim(conn, pid, m.plot);
    if (m.t === 'tier') return this.openTier(conn, pid, m.plot, +m.n, m.req);
    if (m.t === 'buy') return this.buy(conn, pid, m.item, m.req);
    if (m.t === 'gift') return this.pay(pid, COINS.devGift, 'dev'); // the dev "+coins" button
    if (m.t === 'ops' && Array.isArray(m.ops)) return this.ops(conn, pid, m.ops.slice(0, 500));
    if (m.t === 'shop') return this.shops().message(conn, pid, m); // player shops at the market hall (server/shops.js)
    if (m.t === 'fortune') return (this.fortune ??= new Fortune(this)).message(conn, pid, m); // the fortune teller (server/fortune.js)
    if (m.t === 'ball') return this.games().ball.message(conn, m); // Felt ball (server/ball.js)
    if (m.t === 'tag') return this.games().tag.message(conn, m); // Wisp tag (server/tag.js)
    if (m.t === 'play') return (this.play ??= new Play(this)).message(conn, pid, m); // the catalog's small games (server/play.js)
    if (m.t === 'temple') return this.templeGrounds().message(conn, pid, m); // the temple up the path (server/temple.js)
    if (m.t === 'news') return this.newsDesk().message(conn, pid, m); // the newsstand (server/news.js)
  }

  async hello(conn, m) {
    const key = typeof m.key === 'string' && m.key.length >= 6 ? m.key.slice(0, 80) : `conn:${conn.id}`;
    const first = !conn.state?.pid;
    const pid = conn.state?.pid || (await publicId(key));
    const isNew = !this.wallets.has(pid); // never seen in this block: news for the paper
    const w = this.wallet(pid);
    const state = {
      name: clean(m.name, 24) || 'Someone',
      kind: KINDS.has(m.kind) && (m.kind === 'wisp' || w.owned.includes(`body:${m.kind}`)) ? m.kind : 'wisp', // a body is yours once bought
      look: cleanLook(m.look),
      color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#2f7d6d',
      x: +m.x || 0, z: +m.z || 0, h: +m.h || 0,
      pid,
    };
    conn.setState(state);
    if (first) {
      this.sendCoins(pid, {}, conn);
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + COINS.tick * 1000);
      this.neighbors.wake();
      this.cast().wake();
      this.drops().wake();
      await this.newsDesk().hello(conn, pid, state.name, isNew).catch(() => {}); // the paper never stops a hello
    }
    const via = first ? clean(m.via, 24) : ''; // whose invite link brought them: that player gets a "Ben is here!" note
    this.broadcast(JSON.stringify({ t: 'join', p: { id: conn.id, ...state }, ...(via && { via }) }), [conn.id]);
    if (first) conn.send(JSON.stringify({ t: 'world', you: state.pid, world: packWorld(this.world) }));
    // your plot's sign follows your name
    for (const [id, pl] of Object.entries(this.world.plots)) {
      if (pl.owner === state.pid && pl.name !== state.name) {
        pl.name = state.name;
        await this.savePlots();
        this.broadcast(JSON.stringify({ t: 'plot', id, plot: pl }));
      }
    }
  }

  async claim(conn, pid, id) {
    const pl = this.world.plots[id];
    if (!pl || pl.owner || Object.values(this.world.plots).some((p) => p.owner === pid)) return;
    pl.owner = pid;
    pl.name = conn.state.name;
    delete pl.showcase; // the showcase is theirs now, to change as they like
    await this.savePlots();
    this.broadcast(JSON.stringify({ t: 'plot', id, plot: pl }));
    await this.newsDesk().claimed(id, pl.name).catch(() => {});
    await this.neighbors.claimed(id, pid, pl.name); // a neighbor living there hands it over
  }

  /** Opens the next expansion tier of your plot, in order, if you can pay for it. */
  async openTier(conn, pid, id, n, req) {
    const reply = (r) => conn.send(JSON.stringify({ t: 'reply', req, ...r }));
    const pl = this.world.plots[id];
    if (!pl || pl.owner !== pid) return reply({ ok: false, msg: "That isn't your plot." });
    if (!(n >= 1 && n <= BLOCK.tierPrices.length)) return reply({ ok: false, msg: 'There is no such tier.' });
    if (pl.tiers[n - 1]) return reply({ ok: true });
    if (n > 1 && !pl.tiers[n - 2]) return reply({ ok: false, msg: `Open tier ${n - 1} first.` });
    const price = BLOCK.tierPrices[n - 1];
    const r = this.take(pid, price);
    if (!r.ok) return reply(r);
    pl.tiers[n - 1] = 1;
    await Promise.all([this.saveWallets([pid], { spent: price, why: `tier ${n}` }), this.savePlots()]);
    this.broadcast(JSON.stringify({ t: 'plot', id, plot: pl }));
    reply({ ok: true });
    await this.newsDesk().tier(conn.state.name, n).catch(() => {});
  }

  /** Adds a headline to the block's paper at the newsstand (server/news.js): `this.news?.('Ana scored a goal!', 'goal')`.
   *  Kinds pick the felt icon (KINDS there); a `key` makes it news only once. */
  news(text, kind = 'note', key = '') { return this.newsDesk().add(text, kind, key).catch(() => {}); }
  newsDesk() { return (this.paper ??= new News(this)); }
  cast() { return (this.castFolk ??= new Cast(this)); } // felt folk who aren't neighbors (server/npcs.js)
  shops() { return (this.shopHall ??= new Shops(this)); } // the market hall south of the block (server/shops.js)

  // ---------- coins ----------

  /** A player's ledger entry (made on first sight); the hourly caps start over each clock hour. */
  wallet(pid) {
    let w = this.wallets.get(pid);
    if (!w) this.wallets.set(pid, (w = { coins: COINS.start, owned: [], hour: 0, hang: 0, visits: {} }));
    const hour = Math.floor(Date.now() / 3600e3);
    if (w.hour !== hour) Object.assign(w, { hour, hang: 0, visits: {} });
    return w;
  }

  /** Takes coins if they're there, without saving: { ok: true } or { ok: false, need, msg }. */
  take(pid, amount) {
    const n = Math.max(0, Math.floor(+amount || 0));
    const w = this.wallet(pid);
    if (w.coins < n) return { ok: false, need: n - w.coins, msg: `You need ${n - w.coins} more coin${n - w.coins === 1 ? '' : 's'}.` };
    w.coins -= n;
    return { ok: true };
  }

  /** Gives a player coins, online or not, and tells them. Plaza places call `this.pay?.(pid, 3, 'reading')`. Returns the new balance. */
  async pay(pid, amount, why = '') {
    const n = Math.floor(+amount || 0);
    if (!pid || !(n > 0)) return pid ? this.wallet(pid).coins : 0;
    this.wallet(pid).coins += n;
    await this.saveWallets([pid], { got: n, why: String(why).slice(0, 24) });
    return this.wallets.get(pid).coins;
  }

  /** Spends a player's coins if they have enough: { ok: true, coins } or { ok: false, need, msg } (nothing taken). */
  async spend(pid, amount, why = '') {
    const r = this.take(pid, amount);
    if (!r.ok) return r;
    await this.saveWallets([pid], { spent: Math.floor(+amount || 0), why: String(why).slice(0, 24) });
    return { ok: true, coins: this.wallets.get(pid).coins };
  }

  /** Buys something you keep: today a body ('body:toy', 'body:grownup'). */
  async buy(conn, pid, item, req) {
    const reply = (r) => conn.send(JSON.stringify({ t: 'reply', req, ...r }));
    const kind = typeof item === 'string' && item.startsWith('body:') ? item.slice(5) : '';
    const piece = typeof item === 'string' && item.startsWith('market:') ? item.slice(7) : ''; // a Felt Market piece
    const price = Object.hasOwn(BODIES, kind) ? BODIES[kind] : Object.hasOwn(PIECES, piece) ? PIECES[piece].price : 0;
    if (!(price > 0)) return reply({ ok: false, msg: "That isn't for sale." });
    const w = this.wallet(pid);
    if (w.owned.includes(item)) return reply({ ok: true });
    const r = this.take(pid, price);
    if (!r.ok) return reply(r);
    w.owned.push(item);
    await this.saveWallets([pid], { spent: price, why: item });
    reply({ ok: true });
  }

  /** Stores these players' ledgers and tells each of their open tabs. `extra` rides along ({ got, why } plays the coin moment). */
  async saveWallets(pids, extra = {}) {
    for (const pid of pids) this.sendCoins(pid, typeof extra === 'function' ? extra(pid) : extra);
    await this.ctx.storage.put(Object.fromEntries(pids.map((pid) => [`w:${pid}`, this.wallets.get(pid)])));
  }

  sendCoins(pid, extra = {}, only) {
    const w = this.wallet(pid);
    const msg = JSON.stringify({ t: 'coins', coins: w.coins, owned: w.owned, ...extra });
    if (only) return only.send(msg);
    for (const c of this.getConnections()) if (c.state?.pid === pid) c.send(msg);
  }

  /** Every few seconds while anyone is here: pay for hanging out and for visitors. Stops when the block is empty. */
  async onAlarm() {
    const here = new Map(); // pid → where they are; two tabs of one player count once
    for (const c of this.getConnections()) if (c.state?.pid && !here.has(c.state.pid)) here.set(c.state.pid, c.state);
    if (!here.size) return;
    this.neighbors.wake();
    await this.shops().sweep(); // a market store whose rent ran out lets go of what was built in it
    this.cast().wake();
    await this.earn(here, COINS.tick);
    await this.ctx.storage.setAlarm(Date.now() + COINS.tick * 1000);
  }

  async earn(here, dt) {
    const { hangout: H, visit: V } = COINS;
    const got = new Map(); // pid → { n, why }
    const give = (pid, n, why) => {
      if (n <= 0) return;
      this.wallet(pid).coins += n;
      const g = got.get(pid) || { n: 0, why };
      g.n += n;
      got.set(pid, g);
    };
    const acc = (pid) => {
      let a = this.acc.get(pid);
      if (!a) this.acc.set(pid, (a = { hang: 0, visit: new Map() }));
      return a;
    };
    for (const [pid, p] of here) {
      // hanging out: near anyone else
      let near = false;
      for (const [q, o] of here) if (q !== pid && Math.hypot(o.x - p.x, o.z - p.z) <= H.near) { near = true; break; }
      if (near) {
        const a = acc(pid);
        a.hang += dt;
        if (a.hang >= H.every) {
          a.hang -= H.every;
          const w = this.wallet(pid);
          const n = Math.min(H.pay, H.perHour - w.hang);
          if (n > 0) { w.hang += n; give(pid, n, 'hangout'); }
        }
      }
      // visiting: standing on someone else's plot, or one of its open tiers, pays its owner
      const zn = zoneAt(p.x, p.z);
      const pl = zn && (zn.kind === 'plot' || zn.kind === 'tier') ? this.world.plots[zn.plot] : null;
      const owner = pl && (zn.kind === 'plot' || pl.tiers[zn.n - 1]) ? pl.owner : null;
      if (owner && owner !== pid) {
        const v = acc(owner).visit;
        const s = (v.get(pid) || 0) + dt;
        v.set(pid, s >= V.every ? s - V.every : s);
        if (s >= V.every) {
          const w = this.wallet(owner);
          const n = Math.min(V.pay, V.perVisitorPerHour - (w.visits[pid] || 0));
          if (n > 0) { w.visits[pid] = (w.visits[pid] || 0) + n; give(owner, n, 'visitor'); }
        }
      }
    }
    if (got.size) await this.saveWallets([...got.keys()], (pid) => ({ got: got.get(pid).n, why: got.get(pid).why }));
  }

  savePlots() { return this.ctx.storage.put('plots', this.world.plots); }

  /** Applies what it may, tells everyone else, and sends the sender the truth for anything refused. */
  async ops(conn, pid, ops) {
    await this.shops().sweep(); // the market hall's stores are land too, for their renters (world.stores)
    const w = this.world;
    const ok = [], fix = [];
    const puts = new Map(), dels = new Set(), chunks = new Set();
    for (const op of ops) {
      if (op?.o === 'put') {
        const p = cleanPiece(op.p);
        if (!p) continue;
        if (!this.shops().mayHang(pid, p, w.pieces.get(p.id))) { fix.push(w.pieces.get(p.id) ? { o: 'put', p: w.pieces.get(p.id) } : { o: 'del', id: p.id }); continue; } // a framed picture you bought
        const old = w.pieces.get(p.id);
        if (old && old.type !== p.type) { fix.push({ o: 'put', p: old }); continue; }
        p.owner = old?.owner || pid;
        const locked = !old && PIECES[p.type].price && !this.wallet(pid).owned.includes(`market:${p.type}`); // a Felt Market piece you haven't unlocked
        if (locked || (old && !canEdit(w, pid, old)) || !canPlace(w, pid, p)) {
          fix.push(old ? { o: 'put', p: old } : { o: 'del', id: p.id });
          continue;
        }
        applyOp(w, { o: 'put', p });
        ok.push({ o: 'put', p });
        puts.set(p.id, p);
        dels.delete(p.id);
      } else if (op?.o === 'del') {
        const old = w.pieces.get(op.id);
        if (!old) continue;
        if (!canEdit(w, pid, old)) { fix.push({ o: 'put', p: old }); continue; }
        const gone = [old.id];
        if (PIECES[old.type].kind === 'wall') for (const p of w.pieces.values()) if (p.wall === old.id) gone.push(p.id);
        applyOp(w, { o: 'del', id: old.id });
        ok.push({ o: 'del', id: old.id });
        for (const id of gone) { dels.add(id); puts.delete(id); }
      } else if (op?.o === 'cells') {
        const cells = cleanCells(op.layer, op.cells);
        if (!cells) continue;
        const m = w.cells[op.layer];
        const yes = [], no = [];
        for (const c of cells) (canPaint(w, pid, c[0], c[1]) ? yes : no).push(c);
        if (yes.length) {
          const o = { o: 'cells', layer: op.layer, cells: yes };
          applyOp(w, o);
          ok.push(o);
          for (const [ix, iz] of yes) chunks.add(chunkKey(op.layer, ix, iz));
        }
        if (no.length) fix.push({ o: 'cells', layer: op.layer, cells: no.map(([ix, iz]) => [ix, iz, m.get(ck(ix, iz)) || '']) });
      }
    }
    if (ok.length) this.broadcast(JSON.stringify({ t: 'ops', by: conn.id, ops: ok }), [conn.id]);
    if (fix.length) conn.send(JSON.stringify({ t: 'fix', ops: fix }));
    await this.save(puts, dels, chunks);
    if (ok.length) await this.newsDesk().built(pid, conn.state.name, ok).catch(() => {});
  }

  async save(puts, dels, chunks) {
    const s = this.ctx.storage;
    const entries = {};
    for (const p of puts.values()) entries[`pc:${p.id}`] = p;
    for (const key of chunks) {
      const [, layer, xy] = key.split(':');
      const [cx, cz] = xy.split(',').map(Number);
      const chunk = {};
      const m = this.world.cells[layer];
      for (let ix = cx * CHUNK; ix < (cx + 1) * CHUNK; ix++)
        for (let iz = cz * CHUNK; iz < (cz + 1) * CHUNK; iz++) {
          const v = m.get(ck(ix, iz));
          if (v) chunk[ck(ix, iz)] = v;
        }
      entries[key] = chunk;
    }
    const keys = Object.keys(entries);
    for (let i = 0; i < keys.length; i += 128) await s.put(Object.fromEntries(keys.slice(i, i + 128).map((k) => [k, entries[k]])));
    const gone = [...dels].map((id) => `pc:${id}`);
    for (let i = 0; i < gone.length; i += 128) await s.delete(gone.slice(i, i + 128));
  }

  // ---------- starting over (POST /admin/reset, below) ----------

  /**
   * Wipes this block: plots, pieces, painted ground, coins, scores, the fortune seat. Neighbors start fresh.
   * `showcase` lays out the example plot (server/showcase.js), owned by a neighbor. Open tabs get the new
   * world at once, as if they had just arrived.
   */
  async reset({ showcase = false } = {}) {
    // one reset per RESET_GAP seconds per block (kept in memory: the object outlives the wipe below)
    const wait = Math.ceil(((this.lastReset || 0) + RESET_GAP * 1000 - Date.now()) / 1000);
    if (wait > 0) return { ok: false, wait, msg: `This block was just reset. Try again in ${wait} s.` };
    this.lastReset = Date.now();
    const s = this.ctx.storage;
    this.neighbors.stop();
    this.castFolk?.stop();
    this.castFolk = null;
    await s.deleteAll();
    this.world = emptyWorld();
    this.wallets = new Map();
    this.acc = new Map();
    this.fortune = null;
    this.play = null;
    this.shopHall = null; // the market hall starts empty
    for (const g of [this.ball, this.tag]) clearTimeout(g?.timer); // the plaza games and the paper start fresh too
    clearTimeout(this.paper?.roomTimer);
    clearTimeout(this.temple?.timer);
    clearTimeout(this.coinDrops?.timer);
    this.ball = this.tag = this.paper = this.temple = this.coinDrops = null;
    this.neighbors = new Neighbors(this);
    let seeds = seedPieces(), sc = null;
    if (showcase) {
      sc = layShowcase(this.world);
      this.world.plots[sc.plot].showcase = true; // its neighbor doesn't build on it (server/neighbors.js)
      seeds = seeds.filter((p) => !p.id.startsWith(`seed-${sc.plot}-`)); // the showcase plants its own trees
    }
    for (const p of seeds) this.world.pieces.set(p.id, p);
    const chunks = new Set();
    for (const op of sc?.ops || []) if (op.o === 'cells') for (const [ix, iz] of op.cells) chunks.add(chunkKey(op.layer, ix, iz));
    await this.save(new Map([...this.world.pieces].filter(([, p]) => p)), new Set(), chunks);
    await s.put({ plots: this.world.plots, seeded: true });
    // everyone here gets the fresh block (the page rebuilds from a 'world' message) and their fresh coins
    const world = packWorld(this.world);
    for (const c of this.getConnections()) {
      const pid = c.state?.pid;
      if (!pid) continue;
      c.send(JSON.stringify({ t: 'world', you: pid, world }));
      this.sendCoins(pid, {}, c);
      this.shops().catchUp(c);
      this.games().ball.catchUp(c);
      this.games().tag.catchUp(c);
      this.templeGrounds().catchUp(c);
      this.drops().catchUp(c);
    }
    if (this.neighbors.people().size) {
      await s.setAlarm(Date.now() + COINS.tick * 1000);
      this.neighbors.wake();
      this.cast().wake();
    }
    return { ok: true, pieces: this.world.pieces.size, showcase: sc && { plot: sc.plot, owner: sc.owner, skipped: sc.skipped } };
  }

  async onClose(conn) {
    this.broadcast(JSON.stringify({ t: 'leave', id: conn.id }), [conn.id]);
    this.ball?.close(conn);
    this.temple?.close(conn);
    await (this.fortune ??= new Fortune(this)).close(conn);
    this.paper?.close(conn);
  }
}

/**
 * POST /admin/reset?block=name[&showcase]: wipes a block (Block.reset). Only with the header
 * `x-reset-key` matching the Worker's RESET_KEY secret; with no secret set, it refuses everything.
 * Called by the host page (/host, src/host.js) and scripts/reset.mjs (`npm run reset -- <block>`).
 *
 * Rate limits: one reset per block every RESET_GAP s (in the Block, so it holds across Workers), and after
 * a wrong key the same address waits RESET_GAP s before any try (per Worker instance: a speed bump only;
 * the key itself is the lock). A wrong key always gets the same answer, checked before anything else
 * about the request, so it says nothing about blocks, cooldowns or how close the key was.
 */
const RESET_GAP = 10; // seconds
const wrongTries = new Map(); // address → when it may try again (ms)

async function adminReset(request, env) {
  const no = (status, msg, extra) => Response.json({ ok: false, msg, ...extra }, { status, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return no(405, 'POST only.');
  const key = typeof env.RESET_KEY === 'string' ? env.RESET_KEY : '';
  if (key.length < 16) return no(403, 'Reset is off: the RESET_KEY secret is not set (or shorter than 16 characters).');
  const now = Date.now();
  const who = request.headers.get('cf-connecting-ip') || 'local';
  const until = wrongTries.get(who) || 0;
  if (until > now) {
    const wait = Math.ceil((until - now) / 1000);
    return no(429, `Too many tries. Wait ${wait} s.`, { wait });
  }
  if (!(await sameSecret(request.headers.get('x-reset-key') || '', key))) {
    if (wrongTries.size > 500) for (const [k, t] of wrongTries) if (t <= now) wrongTries.delete(k);
    wrongTries.set(who, now + RESET_GAP * 1000);
    return no(403, 'Wrong key.');
  }
  const url = new URL(request.url);
  const room = url.searchParams.get('block') || BLOCK.room;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(room)) return no(400, 'That block name has odd characters.');
  const stub = await getServerByName(env.Block, room);
  const r = await stub.reset({ showcase: url.searchParams.has('showcase') });
  return Response.json({ block: room, ...r }, { status: r.ok ? 200 : 429, headers: { 'cache-control': 'no-store' } });
}

/** Compares two secrets without giving away how much of one matched (both hashed to the same length first). */
async function sameSecret(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(x, y) : x.every((v, i) => v === y[i]);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/admin/reset') return adminReset(request, env);
    return (await routePartykitRequest(request, env)) || new Response('Not found', { status: 404 });
  },
};
