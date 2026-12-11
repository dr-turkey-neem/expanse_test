// The small games from the catalog that play right here (src/places/play/), on the server: it keeps
// each game's best five for this block and tells everyone when someone sets a new best. Finishing a
// game pays a little, at most once per player every ten minutes, like a fortune reading.
// Scores come from the page, so they're only as honest as the players; they're clamped and the
// coins don't depend on them, so there's nothing to gain by faking one.
//
// Messages, all { t: 'play', game, … }:
//   in:  board (what's the best?) · score { n }
//   out: board { top } (to one) · best { top, name, n } (to all, when the top five change) · paid { n } (to one)

import { BY_ID } from '../src/places/experiences.js';

export const PLAY = {
  games: { stack: { max: 400, pays: 5 }, pond: { max: 200, pays: 1 } }, // pays: the score a game must reach to pay
  top: 5,
  pay: 2, // coins for a finished game
  payEvery: 10 * 60 * 1000,
  burst: 6, // messages a connection may send…
  per: 5000, // …in this many ms
};

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) || 'Someone';

export class Play {
  constructor(block) {
    this.b = block;
    this.hits = new Map();
    this.boards = new Map();
  }

  limited(conn) {
    const now = Date.now();
    const h = (this.hits.get(conn.id) || []).filter((t) => now - t < PLAY.per);
    h.push(now);
    this.hits.set(conn.id, h);
    return h.length > PLAY.burst;
  }

  async board(game) {
    if (!this.boards.has(game)) this.boards.set(game, (await this.b.ctx.storage.get(`play:best:${game}`)) || []);
    return this.boards.get(game);
  }

  /** The top five as the page sees them: names and scores, no player ids. */
  view(top) { return top.map(({ name, n }) => ({ name, n })); }

  async message(conn, pid, m) {
    const game = typeof m.game === 'string' && Object.hasOwn(PLAY.games, m.game) && BY_ID[m.game]?.opens?.play === m.game ? m.game : null;
    if (!game || this.limited(conn)) return;
    const send = (x) => conn.send(JSON.stringify({ t: 'play', game, ...x }));
    const top = await this.board(game);
    if (m.a === 'board') return send({ a: 'board', top: this.view(top) });
    if (m.a !== 'score') return;
    const n = Math.floor(+m.n);
    if (!(n >= 1 && n <= PLAY.games[game].max)) return send({ a: 'board', top: this.view(top) }); // nothing to put on the board
    const name = clean(conn.state?.name);
    // your best stays on the board once; a better score replaces it
    const mine = top.find((e) => e.pid === pid);
    let changed = false;
    if (!mine || n > mine.n) {
      const next = top.filter((e) => e.pid !== pid);
      next.push({ pid, name, n });
      next.sort((a, b) => b.n - a.n);
      const cut = next.slice(0, PLAY.top);
      changed = cut.some((e) => e.pid === pid);
      if (changed) {
        this.boards.set(game, cut);
        await this.b.ctx.storage.put(`play:best:${game}`, cut);
      }
    } else if (mine.name !== name) mine.name = name;
    const now = this.boards.get(game);
    if (changed) this.b.broadcast(JSON.stringify({ t: 'play', game, a: 'best', top: this.view(now), name, n, first: now[0].pid === pid && n === now[0].n }));
    if (changed && now[0].pid === pid && n === now[0].n) await this.b.news?.(`New block best in ${BY_ID[game].title}: ${name}, with ${n}`, 'best'); // the newsstand (server/news.js)
    else send({ a: 'board', top: this.view(now) });
    // a finished game pays a little, once per player every ten minutes
    if (n >= PLAY.games[game].pays && this.b.pay) {
      const key = `play:paid:${pid}`;
      const last = (await this.b.ctx.storage.get(key)) || 0;
      if (Date.now() - last >= PLAY.payEvery) {
        await this.b.ctx.storage.put(key, Date.now());
        await this.b.pay(pid, PLAY.pay, 'play');
        send({ a: 'paid', n: PLAY.pay });
      }
    }
  }
}
