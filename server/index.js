// One block = one room (a Durable Object). It relays who is here and where they are,
// and keeps the block itself: who owns which plot, every placed piece, the painted ground.
// Every change is checked against the same build rules the page uses (src/build/rules.js).
import { Server, routePartykitRequest } from 'partyserver';
import { emptyWorld, applyOp, cleanPiece, cleanCells, packWorld, seedPieces, ck } from '../src/build/model.js';
import { canEdit, canPlace, canPaint } from '../src/build/rules.js';
import { PIECES } from '../src/build/catalog.js';
import { Fortune } from './fortune.js';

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
    const plots = await s.get('plots');
    if (plots) Object.assign(this.world.plots, plots);
    for (const p of (await s.list({ prefix: 'pc:' })).values()) this.world.pieces.set(p.id, p);
    for (const [k, chunk] of await s.list({ prefix: 'c:' })) {
      const layer = k.split(':')[1];
      for (const [cell, code] of Object.entries(chunk)) this.world.cells[layer]?.set(cell, code);
    }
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
    conn.send(JSON.stringify({ t: 'welcome', you: conn.id, players }));
  }

  async onMessage(conn, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') return this.hello(conn, m);
    if (m.t === 'pose' && conn.state) {
      const p = { x: +m.x || 0, z: +m.z || 0, h: +m.h || 0, s: +m.s || 0 };
      conn.setState({ ...conn.state, ...p });
      this.broadcast(JSON.stringify({ t: 'pose', id: conn.id, ...p }), [conn.id]);
      return;
    }
    if (m.t === 'emote' && conn.state && EMOTES.has(m.e)) {
      this.broadcast(JSON.stringify({ t: 'emote', id: conn.id, e: m.e }), [conn.id]);
      return;
    }
    const pid = conn.state?.pid;
    if (!pid) return;
    if (m.t === 'claim') return this.claim(conn, pid, m.plot);
    if (m.t === 'tier') return this.openTier(pid, m.plot, +m.n);
    if (m.t === 'ops' && Array.isArray(m.ops)) return this.ops(conn, pid, m.ops.slice(0, 500));
    if (m.t === 'fortune') return (this.fortune ??= new Fortune(this)).message(conn, pid, m); // the fortune teller (server/fortune.js)
  }

  async hello(conn, m) {
    const key = typeof m.key === 'string' && m.key.length >= 6 ? m.key.slice(0, 80) : `conn:${conn.id}`;
    const first = !conn.state?.pid;
    const state = {
      name: clean(m.name, 24) || 'Someone',
      kind: KINDS.has(m.kind) ? m.kind : 'wisp',
      look: cleanLook(m.look),
      color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#2f7d6d',
      x: +m.x || 0, z: +m.z || 0, h: +m.h || 0,
      pid: conn.state?.pid || (await publicId(key)),
    };
    conn.setState(state);
    this.broadcast(JSON.stringify({ t: 'join', p: { id: conn.id, ...state } }), [conn.id]);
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
    await this.savePlots();
    this.broadcast(JSON.stringify({ t: 'plot', id, plot: pl }));
  }

  /** Opens an expansion tier. Coins come later (day 5): check and spend them here. */
  async openTier(pid, id, n) {
    const pl = this.world.plots[id];
    if (!pl || pl.owner !== pid || !(n >= 1 && n <= 3) || (n > 1 && !pl.tiers[n - 2])) return;
    pl.tiers[n - 1] = 1;
    await this.savePlots();
    this.broadcast(JSON.stringify({ t: 'plot', id, plot: pl }));
  }

  savePlots() { return this.ctx.storage.put('plots', this.world.plots); }

  /** Applies what it may, tells everyone else, and sends the sender the truth for anything refused. */
  async ops(conn, pid, ops) {
    const w = this.world;
    const ok = [], fix = [];
    const puts = new Map(), dels = new Set(), chunks = new Set();
    for (const op of ops) {
      if (op?.o === 'put') {
        const p = cleanPiece(op.p);
        if (!p) continue;
        const old = w.pieces.get(p.id);
        if (old && old.type !== p.type) { fix.push({ o: 'put', p: old }); continue; }
        p.owner = old?.owner || pid;
        if ((old && !canEdit(w, pid, old)) || !canPlace(w, pid, p)) {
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

  async onClose(conn) {
    this.broadcast(JSON.stringify({ t: 'leave', id: conn.id }), [conn.id]);
    await (this.fortune ??= new Fortune(this)).close(conn);
  }
}

export default {
  async fetch(request, env) {
    return (await routePartykitRequest(request, env)) || new Response('Not found', { status: 404 });
  },
};
