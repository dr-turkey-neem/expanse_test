// Player shops: the market hall south of the block (src/places/shops.js draws it). Stalls, shops and
// a big store (UNITS in pic-rules.js); a player rents one for the rest of their day and sells felt
// drawings they make on the drawing pad. A shop or big store's floor is also their land to build on
// (src/build/rules.js reads block.world.stores); when the rent runs out, what's built there is cleared.
//
//   stalls   [{ owner: pid | null, name, until (ms), items: [drawing id] }]   one per unit, stored as 'shop:units'
//   drawing  { id, by: pid, name (maker), title, px, price, sold?, buyer? }    stored as 'dr:<id>'
//
// A drawing is 32×32 letters (PIC.chars: '.' is bare felt, '0'–'b' the twelve felt colors), never an
// upload. Each drawing sells once: the buyer gets 'pic:<id>' in their owned list, which lets them
// place a "Framed picture" piece showing it on their own land (Block.ops asks mayHang).
// Only a stall's renter stocks, prices or takes down its items; every size is capped here.
import { PIC, SHOPS, KINDS, RANK, UNITS, OLD_STALLS, storeAt } from '../src/places/pic-rules.js';
import { PIECES } from '../src/build/catalog.js';
import { applyOp } from '../src/build/model.js';

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const PX = new RegExp(`^[${PIC.chars.replace('.', '\\.')}]{${PIC.size * PIC.size}}$`);

export class Shops {
  constructor(block) {
    this.block = block;
    this.loading = null;
  }

  load() {
    return (this.loading ??= (async () => {
      const s = this.block.ctx.storage;
      const empty = () => ({ owner: null, name: '', until: 0, items: [] });
      this.stalls = (await s.get('shop:units')) || UNITS.map(empty);
      const old = !(await s.get('shop:units')) && (await s.get('shop:stalls')); // the four stalls from before the hall had sizes
      if (old) old.forEach((st, i) => { if (OLD_STALLS[i] != null) this.stalls[OLD_STALLS[i]] = st; });
      while (this.stalls.length < UNITS.length) this.stalls.push(empty());
      this.pics = new Map();
      for (const d of (await s.list({ prefix: 'dr:' })).values()) this.pics.set(d.id, d);
      this.gone = [];
      this.cleared = [];
      this.block.world.stores = this.stalls;
      this.expire();
    })());
  }

  /** Frees units whose day is over: their unsold drawings go with them, and what was built in a store is cleared. */
  expire() {
    let any = false;
    for (const [i, st] of this.stalls.entries()) {
      if (!st.owner || st.until > Date.now()) continue;
      any = true;
      this.vacate(i);
    }
    return any;
  }
  /** Empties unit `i`: unsold drawings and built pieces are deleted (and saved, broadcast by tell()). */
  vacate(i, keepItems = false) {
    const st = this.stalls[i];
    if (!keepItems) for (const id of st.items) if (!this.pics.get(id)?.sold) { this.pics.delete(id); this.gone.push(`dr:${id}`); }
    if (KINDS[UNITS[i].kind].build) this.clearStore(i);
    Object.assign(st, { owner: null, name: '', until: 0, items: [] });
  }
  clearStore(i) {
    const w = this.block.world;
    for (const p of [...w.pieces.values()]) {
      if (!p || PIECES[p.type]?.kind === 'opening' || storeAt(p.x, p.z) !== i) continue;
      const ids = [p.id];
      if (PIECES[p.type]?.kind === 'wall') for (const q of w.pieces.values()) if (q.wall === p.id) ids.push(q.id);
      for (const id of ids) { applyOp(w, { o: 'del', id }); this.cleared.push(id); }
    }
  }

  /** What everyone sees: the stalls and the drawings in them. */
  view() {
    const pics = {};
    for (const st of this.stalls) for (const id of st.items) pics[id] = this.public(this.pics.get(id));
    return { t: 'shops', stalls: this.stalls.map(({ owner, name, until, items }) => ({ owner, name, until, items })), pics };
  }
  public(d) { return d && { id: d.id, by: d.by, name: d.name, title: d.title, px: d.px, price: d.price, sold: !!d.sold }; }

  async catchUp(conn) {
    await this.load();
    conn.send(JSON.stringify(this.view()));
  }

  async tell() {
    this.expire();
    this.block.world.stores = this.stalls; // the world may have been replaced (a block reset)
    const s = this.block.ctx.storage;
    const gone = [...this.gone.splice(0), ...this.cleared.map((id) => `pc:${id}`)];
    const cleared = this.cleared.splice(0);
    for (let k = 0; k < gone.length; k += 128) await s.delete(gone.slice(k, k + 128));
    await s.put('shop:units', this.stalls);
    if (cleared.length) this.block.broadcast(JSON.stringify({ t: 'ops', by: null, ops: cleared.map((id) => ({ o: 'del', id })) }));
    this.block.broadcast(JSON.stringify(this.view()));
  }

  /** Called now and then (and before building): lets go of units whose day is over. */
  async sweep() {
    await this.load();
    this.block.world.stores = this.stalls;
    if (this.expire()) await this.tell();
  }

  /** May `pid` put (or keep) this piece? A framed picture needs a drawing they bought. */
  mayHang(pid, p, old) {
    if (!p.pic) return true;
    if (old?.pic === p.pic && old.owner === pid) return true;
    return this.block.wallet(pid).owned.includes(`pic:${p.pic}`);
  }

  async message(conn, pid, m) {
    await this.load();
    const reply = (r) => conn.send(JSON.stringify({ t: 'shopReply', req: m.req, ...r }));
    const name = conn.state?.name || 'Someone';
    if (this.expire()) await this.tell();
    const mine = this.stalls.findIndex((st) => st.owner === pid);
    const cap = (i) => KINDS[UNITS[i].kind].pics;

    if (m.a === 'pics') { // drawings framed on someone's land, which this page hasn't seen yet
      const ids = Array.isArray(m.ids) ? m.ids.slice(0, 40) : [];
      const pics = {};
      for (const id of ids) if (this.pics.has(id)) pics[id] = this.public(this.pics.get(id));
      return conn.send(JSON.stringify({ t: 'shops', pics }));
    }

    if (m.a === 'rent') {
      const n = Math.trunc(+m.stall);
      const st = this.stalls[n];
      if (!st) return reply({ ok: false, msg: 'There is no such stall.' });
      const k = KINDS[UNITS[n].kind];
      if (st.owner) return reply({ ok: false, msg: `${st.name} has this ${k.label.toLowerCase()} today.` });
      // one each: you may move up to a bigger size (one tap, no refund), never sideways or down
      if (mine >= 0 && RANK[UNITS[mine].kind] >= RANK[UNITS[n].kind]) return reply({ ok: false, msg: `You already have a ${KINDS[UNITS[mine].kind].label.toLowerCase()} today.` });
      const r = await this.block.spend(pid, k.rent, UNITS[n].kind === 'stall' ? 'stall' : 'store');
      if (!r.ok) return reply(r);
      // "the rest of the day": the page says when its midnight is; kept between one and 24 hours from now
      const now = Date.now();
      const until = Math.min(now + 24 * 3600e3, Math.max(now + 3600e3, Math.trunc(+m.until) || 0));
      const items = mine >= 0 ? this.stalls[mine].items.slice(0, k.pics) : []; // your pictures come with you
      if (mine >= 0) {
        for (const id of this.stalls[mine].items.slice(k.pics)) { this.pics.delete(id); this.gone.push(`dr:${id}`); }
        this.vacate(mine, true);
      }
      Object.assign(st, { owner: pid, name, until, items });
      await this.tell();
      reply({ ok: true });
      return this.block.news?.(`${name} opened a ${k.label.toLowerCase()} at the market hall`, 'note');
    }

    if (m.a === 'stock') {
      const st = this.stalls[mine];
      if (!st) return reply({ ok: false, msg: 'Rent a stall first.' });
      if (st.items.length >= cap(mine)) return reply({ ok: false, msg: `Yours holds ${cap(mine)} pictures. Take one down first.` });
      const title = clean(m.title, PIC.title);
      const price = Math.trunc(+m.price);
      if (!title) return reply({ ok: false, msg: 'Give it a title.' });
      if (typeof m.px !== 'string' || !PX.test(m.px)) return reply({ ok: false, msg: 'That drawing didn’t come through. Try again.' });
      if (/^\.+$/.test(m.px)) return reply({ ok: false, msg: 'Draw something first.' });
      if (!(price >= SHOPS.min && price <= SHOPS.max)) return reply({ ok: false, msg: `Prices go from ${SHOPS.min} to ${SHOPS.max} coins.` });
      if (this.pics.size >= SHOPS.maxDrawings) return reply({ ok: false, msg: 'The hall has no room for more pictures today.' });
      const id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const d = { id, by: pid, name, title, px: m.px, price };
      this.pics.set(id, d);
      st.items.push(id);
      await this.block.ctx.storage.put(`dr:${id}`, d);
      await this.tell();
      return reply({ ok: true, id });
    }

    if (m.a === 'unstock') {
      const st = this.stalls[mine];
      const i = st ? st.items.indexOf(m.id) : -1;
      if (i < 0) return reply({ ok: false, msg: 'That isn’t in your stall.' });
      st.items.splice(i, 1);
      this.pics.delete(m.id);
      await this.block.ctx.storage.delete(`dr:${m.id}`);
      await this.tell();
      return reply({ ok: true });
    }

    if (m.a === 'buy') {
      const st = this.stalls.find((s) => s.owner && s.items.includes(m.id));
      const d = st && this.pics.get(m.id);
      if (!d || d.sold) return reply({ ok: false, msg: 'That one has gone.' });
      if (d.by === pid) return reply({ ok: false, msg: 'That’s yours already.' });
      const r = this.block.take(pid, d.price);
      if (!r.ok) return reply(r);
      // all of it to the maker, no fee; the buyer keeps the picture to frame
      this.block.wallet(d.by).coins += d.price;
      this.block.wallet(pid).owned.push(`pic:${d.id}`);
      Object.assign(d, { sold: true, buyer: pid });
      st.items.splice(st.items.indexOf(d.id), 1);
      await this.block.ctx.storage.put(`dr:${d.id}`, d);
      await this.block.saveWallets([pid], { spent: d.price, why: 'picture' });
      await this.block.saveWallets([d.by], { got: d.price, why: 'sale' });
      const sold = JSON.stringify({ t: 'shopSold', text: `+${d.price} · ${name} bought your ‘${d.title}’` });
      for (const c of this.block.getConnections()) if (c.state?.pid === d.by) c.send(sold);
      conn.send(JSON.stringify({ t: 'shops', pics: { [d.id]: this.public(d) } })); // the buyer keeps the pixels to frame it
      await this.tell();
      reply({ ok: true });
      return this.block.news?.(`${name} bought ${d.name}’s ‘${d.title}’ for ${d.price} coins`, 'note');
    }
  }
}
