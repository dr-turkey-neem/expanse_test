// Player shops: the market hall south of the block (src/places/shops.js draws it). Four stalls;
// a player rents one for the rest of their day and sells felt drawings they make on the drawing pad.
//
//   stalls   [{ owner: pid | null, name, until (ms), items: [drawing id] }]   stored as 'shop:stalls'
//   drawing  { id, by: pid, name (maker), title, px, price, sold?, buyer? }    stored as 'dr:<id>'
//
// A drawing is 32×32 letters (PIC.chars: '.' is bare felt, '0'–'b' the twelve felt colors), never an
// upload. Each drawing sells once: the buyer gets 'pic:<id>' in their owned list, which lets them
// place a "Framed picture" piece showing it on their own land (Block.ops asks mayHang).
// Only a stall's renter stocks, prices or takes down its items; every size is capped here.
import { PIC, SHOPS } from '../src/places/pic-rules.js';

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
      this.stalls = (await s.get('shop:stalls')) || Array.from({ length: SHOPS.stalls }, () => ({ owner: null, name: '', until: 0, items: [] }));
      this.pics = new Map();
      for (const d of (await s.list({ prefix: 'dr:' })).values()) this.pics.set(d.id, d);
      this.expire();
    })());
  }

  /** Frees stalls whose day is over; their unsold drawings go with them. */
  expire() {
    const gone = [];
    for (const st of this.stalls) {
      if (!st.owner || st.until > Date.now()) continue;
      for (const id of st.items) if (!this.pics.get(id)?.sold) { this.pics.delete(id); gone.push(`dr:${id}`); }
      Object.assign(st, { owner: null, name: '', until: 0, items: [] });
    }
    return gone;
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
    const gone = this.expire();
    if (gone.length) await this.block.ctx.storage.delete(gone);
    await this.block.ctx.storage.put('shop:stalls', this.stalls);
    this.block.broadcast(JSON.stringify(this.view()));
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
    if (this.expire().length) await this.tell();
    const mine = this.stalls.findIndex((st) => st.owner === pid);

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
      if (mine >= 0) return reply({ ok: false, msg: 'You already have a stall today.' });
      if (st.owner) return reply({ ok: false, msg: `${st.name} has this stall today.` });
      const r = await this.block.spend(pid, SHOPS.rent, 'stall');
      if (!r.ok) return reply(r);
      // "the rest of the day": the page says when its midnight is; kept between one and 24 hours from now
      const now = Date.now();
      const until = Math.min(now + 24 * 3600e3, Math.max(now + 3600e3, Math.trunc(+m.until) || 0));
      Object.assign(st, { owner: pid, name, until, items: [] });
      await this.tell();
      reply({ ok: true });
      return this.block.news?.(`${name} opened a stall at the market hall`, 'note');
    }

    if (m.a === 'stock') {
      const st = this.stalls[mine];
      if (!st) return reply({ ok: false, msg: 'Rent a stall first.' });
      if (st.items.length >= SHOPS.perStall) return reply({ ok: false, msg: `A stall holds ${SHOPS.perStall} pictures. Take one down first.` });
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
