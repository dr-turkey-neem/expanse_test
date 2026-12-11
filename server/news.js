// The newsstand in the plaza, on the server. Two sections:
//
// The Block Paper: a rolling log of what happened in this block (the last NEWS.keep items, saved),
// written as short headlines. Anything on the server can add one with `this.news?.(text, kind, key)`
// on the block (server/index.js): `kind` picks the felt icon on the paper (KINDS below), and `key`, if
// given, makes it news only once (a room, a neighbor's finished garden). Some headlines are worked out
// here from what the block already sees: arrivals, plots claimed, land opened, rooms closed in, tall
// towers, topped castle towers, shelves of picks.
//
// From beyond the block: real headlines from the free feeds in server/news-sources.js, fetched here
// (never by the page), kept for NEWS.outsideEvery, and only ever headline + source + time + link.
//
// Messages, all { t: 'news', … }:
//   in:  outside (send me the outside headlines) · read (I opened the paper)
//   out: log { items, readAt, now } (to one, on arrival) · item { item, now } (to all) · read { readAt } (to all)
//        · outside { items, at, now } (to one; items is [] when every feed failed)
// An item is { t, kind, text }. "Extra!" shows on the kiosk while the newest item is newer than readAt.

import { findRooms } from '../src/build/rooms.js';
import { PIECES } from '../src/build/catalog.js';
import { BY_ID } from '../src/places/experiences.js';
import { zoneAt } from '../src/build/rules.js';
import { SOURCES } from './news-sources.js';

export const NEWS = {
  keep: 30, // items in the block's paper
  once: 400, // "only once" keys remembered
  backAfter: 3 * 3600e3, // someone is "back" after this long away
  roomWait: 2500, // ms after the last wall before rooms are counted
  tallFrom: 4, // a storey this high (Floor 5) or higher is a tall tower
  calm: 3 * 60e3, // the same kind of build headline about one person at most this often
  outsideEvery: 20 * 60e3, // keep outside headlines this long
  retryEvery: 3 * 60e3, // after every feed failed, try again this soon
  timeout: 4000, // ms for one feed
  maxBytes: 400e3, // read at most this much of one feed
  title: 150, // longest headline, in characters
  burst: 8, per: 5000, // messages a connection may send in this many ms
};

/** Which felt icon each kind of headline gets on the paper (src/places/news.js draws them). */
export const KINDS = ['arrive', 'home', 'land', 'room', 'tower', 'castle', 'shelf', 'neighbor', 'fortune', 'best', 'goal', 'tag', 'note'];

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const NEIGHBOR_MADE = { fern: 'garden', pip: 'shed', wren: 'reading corner', moss: 'pottery', vega: 'observatory' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class News {
  constructor(block) {
    this.b = block;
    this.items = null; // loaded on first use
    this.hits = new Map();
    this.calmUntil = new Map(); // `${pid}:${kind}` → time
    this.roomTimer = null;
  }

  async load() {
    if (this.items) return;
    const s = this.b.ctx.storage;
    const got = await s.get(['news:log', 'news:read', 'news:once', 'news:seen', 'news:rooms']);
    this.items ??= got.get('news:log') || [];
    this.readAt ??= got.get('news:read') || 0;
    this.once ??= got.get('news:once') || [];
    this.seen ??= got.get('news:seen') || {};
    this.rooms ??= got.get('news:rooms') || null;
  }

  // ---------- the block's paper ----------

  /** Adds a headline, saves it and tells everyone. With `key`, a headline that was news once never is again. */
  async add(text, kind = 'note', key = '') {
    await this.load();
    text = clean(text, NEWS.title);
    if (!text) return;
    if (key) {
      key = String(key).slice(0, 80);
      if (this.once.includes(key)) return;
      this.once.push(key);
      if (this.once.length > NEWS.once) this.once.splice(0, this.once.length - NEWS.once);
    }
    const item = { t: Date.now(), kind: KINDS.includes(kind) ? kind : 'note', text };
    this.items.unshift(item);
    this.items.length = Math.min(this.items.length, NEWS.keep);
    this.b.broadcast(JSON.stringify({ t: 'news', a: 'item', item, now: Date.now() }));
    await this.b.ctx.storage.put({ 'news:log': this.items, ...(key && { 'news:once': this.once }) });
  }

  /** At most one headline of this kind about this person every NEWS.calm. */
  calm(pid, kind) {
    const k = `${pid}:${kind}`, now = Date.now();
    if ((this.calmUntil.get(k) || 0) > now) return false;
    this.calmUntil.set(k, now + NEWS.calm);
    return true;
  }

  /** A player's first hello in this room: the paper for their page, and maybe a headline about them. */
  async hello(conn, pid, name, isNew) {
    await this.load();
    conn.send(JSON.stringify({ t: 'news', a: 'log', items: this.items, readAt: this.readAt, now: Date.now() }));
    const last = this.seen[pid] || 0;
    const now = Date.now();
    this.seen[pid] = now;
    const ids = Object.keys(this.seen);
    if (ids.length > 300) for (const id of ids.sort((a, b) => this.seen[a] - this.seen[b]).slice(0, ids.length - 300)) delete this.seen[id];
    await this.b.ctx.storage.put('news:seen', this.seen);
    if (!this.rooms) await this.learnRooms().catch(() => {});
    if (name === 'Someone') return; // no name yet: nothing to write about
    if (isNew && !last) return this.add(pick([`${name} arrived in the block for the first time. Say hi!`, `New face in the plaza: welcome, ${name}!`, `${name} found the block. Hello, ${name}!`]), 'arrive');
    if (last && now - last > NEWS.backAfter) return this.add(pick([`${name} is back on the block`, `Look who's back: ${name}`]), 'arrive');
  }

  /** Before a neighbor hands the plot over (server/neighbors.js claimed), so we can still see whose things were there. */
  async claimed(plotId, name) {
    const n = plotId.replace(/^p/, '');
    const had = new Set();
    for (const p of this.b.world.pieces.values()) if (String(p.owner).startsWith('nb-') && zoneAt(p.x, p.z)?.plot === plotId) had.add(p.owner.slice(3));
    await this.add(pick([`${name} moved into plot ${n}`, `${name} has a new home: plot ${n}`, `Plot ${n} is taken! ${name} moved in`]), 'home');
    for (const f of had) {
      const who = f[0].toUpperCase() + f.slice(1);
      await this.add(`${who} handed the ${NEIGHBOR_MADE[f] || 'plot'} over to ${name}`, 'neighbor');
    }
  }

  tier(name, n) {
    return this.add(pick([`${name} opened new land (ring ${n})`, `More room for ${name}: ring ${n} of land unrolled`, `${name}'s plot grew: ring ${n} is open`]), 'land');
  }

  /** After a player's edits were applied: tall towers, topped castle towers, shelves of picks; rooms a moment later. */
  async built(pid, name, ops) {
    await this.load();
    let walls = false, top = 0;
    for (const op of ops) {
      if (op.o === 'cells' && op.layer === 'f') walls = true; // a floor laid in closed walls makes a room
      if (op.o !== 'put') continue;
      const p = op.p, def = PIECES[p.type];
      if (!def) continue;
      if (def.kind === 'wall') walls = true;
      if ((p.lv || 0) >= NEWS.tallFrom) top = Math.max(top, p.lv);
      if (['towerTop', 'turret', 'flag'].includes(p.type) && !this.once.includes(`top:${p.id}`) && this.calm(pid, 'castle'))
        await this.add(pick([`${name} topped a castle tower`, `A tower in ${name}'s castle got its top`, `Look up! ${name} finished a castle tower`]), 'castle', `top:${p.id}`);
      if (def.picks && p.picks?.length && this.calm(pid, 'shelf')) {
        const titles = p.picks.map((id) => BY_ID[id]?.title).filter(Boolean);
        const list = titles.length > 2 ? `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}` : titles.join(' and ');
        await this.add(`${name} put up a shelf of picks: ${list}`, 'shelf', `shelf:${p.id}:${p.picks.join(',')}`);
      }
    }
    if (top) await this.add(pick([`${name}'s place reaches ${top + 1} storeys`, `${top + 1} storeys and counting at ${name}'s`]), 'tower', `tower:${pid}:${top}`);
    if (walls) {
      clearTimeout(this.roomTimer);
      this.roomTimer = setTimeout(() => this.countRooms().catch(() => {}), NEWS.roomWait);
    }
  }

  /** Closed rooms the block didn't have before: one headline per new room, about whoever built its walls. */
  async countRooms() {
    await this.load();
    const rooms = findRooms(this.b.world).filter((r) => !r.open);
    const keyOf = (r) => `room:${r.lv}:${[...r.cells].sort()[0]}:${r.cells.size}`;
    const now = rooms.map(keyOf);
    const before = this.rooms ? new Set(this.rooms) : null;
    this.rooms = now;
    await this.b.ctx.storage.put('news:rooms', now);
    if (!before) return; // the first count only learns what's already there
    const names = new Map();
    for (const c of this.b.getConnections()) if (c.state?.pid) names.set(c.state.pid, c.state.name);
    for (const [i, r] of rooms.entries()) {
      if (before.has(now[i])) continue;
      const owner = r.walls.find((w) => names.has(w.owner))?.owner;
      if (!owner || !this.calm(owner, 'room')) continue;
      const name = names.get(owner);
      const up = r.lv ? ` on floor ${r.lv + 1}` : '';
      await this.add(pick([`${name} closed in a new room${up}`, `Four walls and a roof: ${name} built a room${up}`, `${name}'s place has a new room${up}`]), 'room', now[i]);
    }
  }

  /** Learns the rooms already standing, so the first wall someone puts up later isn't measured against nothing. */
  async learnRooms() {
    await this.load();
    if (!this.rooms) await this.countRooms();
  }

  // ---------- messages from the page ----------

  limited(conn) {
    const now = Date.now();
    const h = (this.hits.get(conn.id) || []).filter((t) => now - t < NEWS.per);
    h.push(now);
    this.hits.set(conn.id, h);
    return h.length > NEWS.burst;
  }

  async message(conn, pid, m) {
    if (this.limited(conn)) return;
    await this.load();
    if (m.a === 'read') {
      this.readAt = Date.now();
      await this.b.ctx.storage.put('news:read', this.readAt);
      return this.b.broadcast(JSON.stringify({ t: 'news', a: 'read', readAt: this.readAt }));
    }
    if (m.a === 'log') return conn.send(JSON.stringify({ t: 'news', a: 'log', items: this.items, readAt: this.readAt, now: Date.now() }));
    if (m.a === 'outside') {
      const o = await this.outside();
      return conn.send(JSON.stringify({ t: 'news', a: 'outside', items: o.items, at: o.at, now: Date.now() }));
    }
  }

  close(conn) { this.hits.delete(conn.id); }

  // ---------- from beyond the block ----------

  /** The outside headlines: from memory or storage while fresh, else fetched once (callers share the fetch). */
  async outside() {
    const s = this.b.ctx.storage;
    this.out ??= (await s.get('news:outside')) || null;
    const o = this.out;
    if (o && Date.now() - o.at < (o.items.length ? NEWS.outsideEvery : NEWS.retryEvery)) return o;
    this.fetching ??= fetchOutside()
      .then(async (items) => {
        // nothing came back: keep yesterday's paper if there is one, and try again soon
        this.out = items.length || !o ? { at: Date.now(), items } : { at: Date.now() - NEWS.outsideEvery + NEWS.retryEvery, items: o.items };
        await s.put('news:outside', this.out);
        return this.out;
      })
      .finally(() => (this.fetching = null));
    return this.fetching;
  }
}

// ---------- reading feeds safely: headlines and links only ----------

async function fetchOutside() {
  const lists = await Promise.all(SOURCES.filter((src) => src.on !== false).map((src) => fetchSource(src).catch(() => [])));
  // one from each source in turn, so the page reads like a mix, newest first within a source
  const out = [];
  for (let i = 0; lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out.slice(0, 16);
}

async function fetchSource(src) {
  const res = await fetch(src.url, {
    signal: AbortSignal.timeout(NEWS.timeout),
    headers: { 'user-agent': 'expanse-newsstand/0.1 (a small hobby prototype)', accept: src.kind === 'rss' ? 'application/rss+xml, application/atom+xml, text/xml' : 'application/json' },
    cf: { cacheTtl: 600 },
  });
  if (!res.ok) return [];
  const text = (await res.text()).slice(0, NEWS.maxBytes);
  const take = src.take || 3;
  let items = [];
  if (src.kind === 'rss') items = parseFeed(text);
  else if (src.kind === 'hn') items = (JSON.parse(text).hits || []).map((h) => ({ title: h.title, link: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, t: (h.created_at_i || 0) * 1000 }));
  else if (src.kind === 'bsky') items = (JSON.parse(text).feed || []).map(({ post }) => ({
    title: String(post?.record?.text || '').split('\n')[0],
    link: `https://bsky.app/profile/${post?.author?.handle}/post/${String(post?.uri).split('/').pop()}`,
    t: Date.parse(post?.record?.createdAt) || 0,
  }));
  const out = [];
  for (const it of items) {
    const title = clean(decode(stripTags(decode(it.title || ''))), NEWS.title);
    const link = safeLink(it.link);
    if (title && link && !out.some((o) => o.title === title)) out.push({ title, link, source: src.name, t: Number.isFinite(it.t) && it.t > 0 ? it.t : 0 });
    if (out.length >= take) break;
  }
  return out;
}

/** RSS <item> or Atom <entry>: title, link and date, by pattern (there's no XML parser in a Worker). */
function parseFeed(xml) {
  const out = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  for (const b of blocks.slice(0, 30)) {
    const tag = (name) => {
      const m = b.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
      return m ? m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim() : '';
    };
    let link = tag('link');
    if (!link) {
      const alt = b.match(/<link\b[^>]*rel=["']alternate["'][^>]*>/i) || b.match(/<link\b[^>]*>/i);
      link = alt?.[0].match(/href=["']([^"']+)["']/i)?.[1] || '';
    }
    if (!link) link = tag('guid');
    const date = tag('pubDate') || tag('published') || tag('updated') || tag('dc:date');
    out.push({ title: tag('title'), link: decode(link), t: Date.parse(date) || 0 });
  }
  return out;
}

const stripTags = (s) => String(s).replace(/<[^>]*>/g, ' ');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
function safeLink(s) {
  try {
    const u = new URL(String(s || '').trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.href.length <= 500 ? u.href : '';
  } catch { return ''; }
}
