// The connection to this block's room. Day 1: who is here and where they are.
import PartySocket from 'partysocket';
import { BLOCK, NET } from './config.js';

function tabId() {
  // one id per browser tab, kept across reloads, so two tabs are two people
  let id = sessionStorage.getItem('expanse.tab');
  if (!id) {
    id = crypto.randomUUID().slice(0, 12);
    sessionStorage.setItem('expanse.tab', id);
  }
  return id;
}

export function connect(me, handlers) {
  const room = new URLSearchParams(location.search).get('block') || BLOCK.room;
  const socket = new PartySocket({ host: location.host, party: 'block', room, id: tabId() });
  let last = { x: NaN, z: NaN, h: NaN }, lastSent = 0;

  const hello = () => socket.send(JSON.stringify({ t: 'hello', name: me.name, kind: me.kind, color: me.color, x: me.pos().x, z: me.pos().z, h: me.heading() }));
  socket.addEventListener('open', () => { hello(); handlers.status?.('online'); });
  socket.addEventListener('close', () => handlers.status?.('reconnecting'));
  socket.addEventListener('message', (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'welcome') handlers.welcome?.(m);
    else if (m.t === 'join') handlers.join?.(m.p);
    else if (m.t === 'leave') handlers.leave?.(m.id);
    else if (m.t === 'pose') handlers.pose?.(m);
  });

  return {
    room,
    id: socket.id,
    /** Sends where you are, at most NET.sendHz times a second, and only when it changed. */
    tick(now, speed) {
      if (socket.readyState !== 1 || now - lastSent < 1000 / NET.sendHz) return;
      const p = me.pos(), h = me.heading();
      if (Math.abs(p.x - last.x) < 0.02 && Math.abs(p.z - last.z) < 0.02 && Math.abs(h - last.h) < 0.02) return;
      last = { x: p.x, z: p.z, h };
      lastSent = now;
      socket.send(JSON.stringify({ t: 'pose', x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: +h.toFixed(2), s: +speed.toFixed(2) }));
    },
    rehello: hello,
  };
}
