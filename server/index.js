// One block = one room (a Durable Object). Day 1: who is here and where they are.
// Positions are relayed, not stored; plots and pieces get saved from day 2.
import { Server, routePartykitRequest } from 'partyserver';

const KINDS = new Set(['grownup', 'toy', 'wisp']);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const EMOTES = new Set(['bounce', 'spin', 'wave', 'brighten']);
// a wisp's looks ({ glow, trail, eyes, hat }): short words, checked by shape only, so new options need no server change
const cleanLook = (l) => {
  const out = {};
  if (l && typeof l === 'object') for (const [k, v] of Object.entries(l).slice(0, 8)) if (/^[a-z]{1,12}$/.test(k) && /^[a-z0-9-]{1,16}$/.test(v)) out[k] = v;
  return out;
};

export class Block extends Server {
  static options = { hibernate: true };

  onConnect(conn) {
    const players = [];
    for (const c of this.getConnections()) if (c.id !== conn.id && c.state?.name) players.push({ id: c.id, ...c.state });
    conn.send(JSON.stringify({ t: 'welcome', you: conn.id, players }));
  }

  onMessage(conn, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') {
      const state = {
        name: clean(m.name, 24) || 'Someone',
        kind: KINDS.has(m.kind) ? m.kind : 'wisp',
        look: cleanLook(m.look),
        color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#2f7d6d',
        x: +m.x || 0, z: +m.z || 0, h: +m.h || 0,
      };
      conn.setState(state);
      this.broadcast(JSON.stringify({ t: 'join', p: { id: conn.id, ...state } }), [conn.id]);
    } else if (m.t === 'pose' && conn.state) {
      const p = { x: +m.x || 0, z: +m.z || 0, h: +m.h || 0, s: +m.s || 0 };
      conn.setState({ ...conn.state, ...p });
      this.broadcast(JSON.stringify({ t: 'pose', id: conn.id, ...p }), [conn.id]);
    } else if (m.t === 'emote' && conn.state && EMOTES.has(m.e)) {
      this.broadcast(JSON.stringify({ t: 'emote', id: conn.id, e: m.e }), [conn.id]);
    }
  }

  onClose(conn) {
    this.broadcast(JSON.stringify({ t: 'leave', id: conn.id }), [conn.id]);
  }
}

export default {
  async fetch(request, env) {
    return (await routePartykitRequest(request, env)) || new Response('Not found', { status: 404 });
  },
};
