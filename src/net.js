// The connection to this block's room: who is here, how they look, where they are, their emotes,
// and (from day 2) what's built. Two ids: the tab id is this connection (two tabs are two people walking
// around); the player key is you, kept in the browser, so your plot stays yours.
import PartySocket from 'partysocket';
import { BLOCK, NET } from './config.js';
import { rememberBlock } from './host.js';

// crypto.randomUUID needs https; a phone testing over Wi-Fi (http://192.168…) doesn't have it
const uid = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

function tabId() {
  // one id per browser tab, kept across reloads, so two tabs are two people
  let id = sessionStorage.getItem('expanse.tab');
  if (!id) {
    id = uid().slice(0, 12);
    sessionStorage.setItem('expanse.tab', id);
  }
  return id;
}

/** Your player key. `?as=name` gives a tab its own player, to test with two people. */
export function playerKey() {
  const as = new URLSearchParams(location.search).get('as');
  if (as) return `as-${as.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24)}-key`;
  let k = localStorage.getItem('expanse.key');
  if (!k) {
    k = uid();
    localStorage.setItem('expanse.key', k);
  }
  return k;
}

export function connect(me, handlers) {
  const room = new URLSearchParams(location.search).get('block') || BLOCK.room;
  rememberBlock(room); // a quick pick on /host
  const socket = new PartySocket({ host: location.host, party: 'block', room, id: tabId() });
  let last = { x: NaN, z: NaN, h: NaN }, lastSent = 0;
  // ?lag=300 (dev only): every message waits half of that each way, to feel the live server's latency locally
  const lag = import.meta.env.DEV ? +new URLSearchParams(location.search).get('lag') || 0 : 0;
  if (lag) {
    const send = socket.send.bind(socket);
    socket.send = (d) => setTimeout(() => send(d), lag / 2);
  }

  // `me.profile()` is read each time, so a changed name, form or look goes out with the next hello
  const hello = () => {
    if (socket.readyState !== 1) return;
    const { name, kind, color, look } = me.profile();
    socket.send(JSON.stringify({ t: 'hello', key: playerKey(), name, kind, color, look, x: me.pos().x, z: me.pos().z, h: me.heading(), via: me.via?.() || undefined }));
  };
  socket.addEventListener('open', () => { hello(); handlers.status?.('online'); });
  socket.addEventListener('close', () => handlers.status?.('reconnecting'));
  socket.addEventListener('message', (e) => (lag ? setTimeout(() => onMsg(e), lag / 2) : onMsg(e)));
  const onMsg = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'welcome') handlers.welcome?.(m);
    else if (m.t === 'join') handlers.join?.(m.p, m);
    else if (m.t === 'leave') handlers.leave?.(m.id);
    else if (m.t === 'pose') handlers.pose?.(m);
    else if (m.t === 'emote') handlers.emote?.(m);
    else handlers.message?.(m); // world, plot, ops, fix: the building tools
  };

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
    /** Sends a building message. Offline edits are dropped: the room sends the whole block again on reconnect. */
    send(m) { if (socket.readyState === 1) socket.send(JSON.stringify(m)); },
    emote(e) { if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'emote', e })); },
  };
}
