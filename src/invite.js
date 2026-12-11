// Bringing a friend: one tap shares a link to this block with your name on it, and whoever opens it
// is expected. They're greeted by name, arrive beside you (or at your plot if you've gone), are pointed
// at the free plot nearest yours, and you get a note when they're here.
//   ?block=mossy-thimble&from=Ana   the link: which block and who invited, nothing else
// A full block (all four plots taken) offers a fresh one first. Also here: the "who's here" list
// behind the "2 here" chip, with a Go to for each person.
import * as THREE from 'three';
import { MOVE } from './config.js';
import { center, plots } from './world/layout.js';
import { emote } from './people/kinds.js';
import { landHint } from './build/land.js';
import { toast } from './panel.js';
import { sound } from './audio/index.js';

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Who invited you, from the link ('' if nobody). */
export const INVITED_BY = clean(new URLSearchParams(location.search).get('from'));

// ---------- a fresh block's name: two felt-ish words ----------
const SOFT = ['woolly', 'mossy', 'fuzzy', 'cosy', 'toasty', 'plum', 'honey', 'velvet', 'clover', 'maple', 'tufty', 'snug', 'sleepy', 'merry', 'pocket', 'button', 'minty', 'apricot', 'puffin', 'dusky'];
const THING = ['thimble', 'acorn', 'mitten', 'pompom', 'teacup', 'pebble', 'bobbin', 'sprout', 'pinecone', 'tassel', 'muffin', 'lantern', 'biscuit', 'marble', 'ribbon', 'hedgehog', 'puddle', 'quilt', 'meadow', 'kettle'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const pretty = (room) => room.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

const CSS = `
#hud #here[aria-expanded=true],#hud #invite[aria-expanded=true]{background:var(--green);color:#fff;border-color:var(--green)}
#hud #invite{background:#f2c45a;border-color:#c9962e66;color:#3b2a08}
.iv-card{position:fixed;left:12px;z-index:5;width:min(330px,calc(100vw - 24px));background:var(--paper);border-radius:16px;box-shadow:0 10px 36px #0003;padding:14px 14px 12px;
  font:14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);transform-origin:20% 100%;animation:ivin .18s cubic-bezier(.2,.8,.2,1)}
@media (max-width:640px){.iv-card{right:12px;width:auto}}
@keyframes ivin{from{opacity:0;transform:translateY(6px) scale(.97)}}
.iv-card[hidden]{display:none}
.iv-card h3{margin:0 0 8px;font:500 19px/1.15 Georgia,serif}
.iv-card p{margin:0 0 10px;color:var(--muted);font-size:13.5px}
.iv-card ul{list-style:none;margin:0 0 10px;padding:0;max-height:min(46vh,300px);overflow:auto}
.iv-card li{display:flex;align-items:center;gap:10px;padding:7px 2px;border-top:1px solid #0000000f}
.iv-card li:first-child{border-top:0}
.iv-dot{flex:0 0 auto;width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 45% 40%,#fffdf2 0 18%,var(--c) 52%,color-mix(in srgb,var(--c) 30%,transparent) 72%,transparent 74%);box-shadow:0 0 10px color-mix(in srgb,var(--c) 70%,transparent)}
.iv-who{flex:1;min-width:0}
.iv-who b{display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.iv-who small{display:block;color:var(--muted);font-size:12px}
.iv-card button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.iv-go{background:#245e50;color:#fff;border:0;border-radius:14px;padding:7px 13px;font-weight:700;font-size:13px}
.iv-main{display:block;width:100%;background:#245e50;color:#fff;border:0;border-radius:11px;padding:11px;font-weight:650;font-size:15px;margin-top:4px}
.iv-main.gold{background:#f2c45a;color:#3b2a08;box-shadow:0 2px 0 #c9962e}
.iv-alt{display:block;width:100%;background:none;border:0;color:var(--muted);padding:9px;font-size:13.5px;font-weight:600;margin-top:2px}
.iv-link{width:100%;font:13px ui-monospace,Menlo,monospace;padding:8px;border:1px solid #b9c3b6;border-radius:8px;background:#fffef9;color:var(--ink)}
.iv-note{position:fixed;left:50%;top:max(60px,calc(env(safe-area-inset-top) + 56px));z-index:6;transform:translateX(-50%);display:flex;align-items:center;gap:10px;
  background:#243b37f0;color:#fff;border-radius:22px;padding:7px 8px 7px 14px;font:600 14px/1.2 system-ui,-apple-system,sans-serif;box-shadow:0 6px 20px #0003;
  max-width:calc(100vw - 24px);animation:ivnote .35s cubic-bezier(.3,1.5,.5,1)}
@keyframes ivnote{from{opacity:0;transform:translate(-50%,-10px) scale(.9)}}
.iv-note .hand{font-size:20px;display:inline-block;animation:ivwave 1.1s ease-in-out 2;transform-origin:70% 80%}
@keyframes ivwave{0%,100%{transform:rotate(0)}20%,60%{transform:rotate(18deg)}40%,80%{transform:rotate(-10deg)}}
.iv-note button{font:inherit;font-size:13px;border:0;border-radius:16px;padding:6px 11px;cursor:pointer;background:#fffef9;color:#243b37;white-space:nowrap}
.iv-note button.x{background:none;color:#fffc;padding:4px 6px;font-size:17px}
`;

/**
 * @param o.place (x, z, heading) moves you there at once, camera and all (src/main.js)
 */
export function createInvite({ net, me, you, others, builder, place }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const phone = matchMedia('(pointer: coarse)').matches;
  const from = same(INVITED_BY, me.name) ? '' : INVITED_BY; // opening your own link is just coming back

  const hereBtn = document.getElementById('here'), inviteBtn = document.getElementById('invite');
  const card = document.createElement('div');
  card.className = 'iv-card';
  card.hidden = true;
  document.body.append(card);
  let showing = null; // 'here' | 'invite' | null

  // ---------- the link ----------
  function link(room = net.room) {
    const u = new URL(location.pathname, location.href);
    u.searchParams.set('block', room);
    u.searchParams.set('from', me.name);
    return u.href;
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    // no clipboard API (a phone on http://192.168…): the old way
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
  /** Phones get the share sheet; elsewhere the link is copied. Resolves 'shared' | 'copied' | 'cancelled' | 'failed'. */
  async function send(url) {
    if (phone && navigator.share) {
      try { await navigator.share({ title: 'Expanse', text: `${me.name} invited you to the block`, url }); return 'shared'; }
      catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
    }
    return (await copy(url)) ? 'copied' : 'failed';
  }
  function showLink(url) {
    // couldn't share or copy: show the link to copy by hand
    open('invite', `<h3>Invite a friend</h3><p>Copy this link and send it to a friend:</p><input class="iv-link" readonly value="${esc(url)}">`);
    const input = card.querySelector('.iv-link');
    input.focus();
    input.select();
  }

  const full = () => { const ps = Object.values(builder.world.plots); return ps.length > 0 && ps.every((p) => p.owner); };

  async function invite() {
    if (full()) {
      return open('invite', `<h3>This block is full</h3><p>All four plots are taken. Start a fresh block and bring your friend there, or invite them here to visit.</p>
        <button class="iv-main gold" data-act="new">Start a new block for us</button><button class="iv-alt" data-act="here">Invite to this block anyway</button>`);
    }
    close();
    const url = link(), r = await send(url);
    if (r === 'copied') toast('Link copied: send it to a friend');
    else if (r === 'failed') showLink(url);
  }

  async function newBlock() {
    let room;
    do room = `${pick(SOFT)}-${pick(THING)}`; while (room === net.room);
    const r = await send(link(room)); // first, while the tap still counts: the share sheet and the clipboard both need it
    sessionStorage.setItem('expanse.newBlock', JSON.stringify({ room, r }));
    const u = new URL(location.href);
    u.searchParams.set('block', room);
    u.searchParams.delete('from');
    location.assign(u.href);
  }
  // just moved to a new block: say so
  try {
    const nb = JSON.parse(sessionStorage.getItem('expanse.newBlock') || 'null');
    if (nb?.room === net.room) {
      sessionStorage.removeItem('expanse.newBlock');
      const said = nb.r === 'copied' ? 'Link copied: send it to a friend.' : nb.r === 'shared' ? 'Your friend has the link.' : 'Tap Invite to bring a friend.';
      setTimeout(() => toast(`Welcome to ${pretty(nb.room)}, your new block. ${said}`), 400);
    }
  } catch {}

  // ---------- who's here ----------
  const plotOf = (pid) => pid && Object.keys(builder.world.plots).find((k) => builder.world.plots[k].owner === pid);
  const plotWord = (pid) => { const id = plotOf(pid); return id ? `Plot ${id.slice(1)}` : 'No plot yet'; };
  function renderHere() {
    const rows = [`<li><i class="iv-dot" style="--c:${esc(you.color)}"></i><span class="iv-who"><b>${esc(me.name)} (you)</b><small>${plotWord(builder.pid)}</small></span></li>`];
    for (const [id, a] of others) {
      rows.push(`<li><i class="iv-dot" style="--c:${esc(a.color)}"></i><span class="iv-who"><b>${esc(a.name)}</b><small>${a.neighbor ? 'Neighbor' : plotWord(a.pid)}</small></span><button class="iv-go" data-go="${esc(id)}">Go to</button></li>`);
    }
    const n = 1 + [...others.values()].filter((a) => !a.neighbor).length; // like the HUD count, neighbors aren't counted as people
    return `<h3>${n === 1 ? 'Just you here' : `${n} here`}</h3><ul>${rows.join('')}</ul>${n === 1 ? (others.size ? '<p>Only the neighbors so far. Invite a friend to move in!</p>' : '<p>Nobody else is here yet.</p>') : ''}<button class="iv-main gold" data-act="invite">Invite a friend</button>`;
  }
  let chase = 0;
  function goTo(id) {
    // jog to them, and keep aiming at where they are now until you're beside them (a tap elsewhere stops it)
    clearInterval(chase);
    const aim = () => {
      const a = others.get(id);
      if (!a || (you.target && you.target !== aim.t)) return clearInterval(chase);
      const p = a.root.position, d = new THREE.Vector3().subVectors(you.root.position, p).setY(0);
      if (d.length() < 2.6 && !you.target) return clearInterval(chase);
      if (d.lengthSq() < 0.01) d.set(0, 0, 1);
      you.target = aim.t = new THREE.Vector3(p.x, 0, p.z).add(d.setLength(2.2)); // stop beside them, not on top
      you.maxSpeed = MOVE.jog;
    };
    you.target = null;
    aim();
    chase = setInterval(aim, 300);
    close();
  }

  // ---------- the card ----------
  function placeCard() {
    const bar = hereBtn.closest('.bar');
    card.style.bottom = `${innerHeight - bar.getBoundingClientRect().top + 8}px`;
  }
  function open(kind, html) {
    showing = kind;
    card.innerHTML = html;
    card.hidden = false;
    placeCard();
    hereBtn.setAttribute('aria-expanded', kind === 'here');
    inviteBtn.setAttribute('aria-expanded', kind === 'invite');
  }
  function close() {
    showing = null;
    card.hidden = true;
    hereBtn.setAttribute('aria-expanded', false);
    inviteBtn.setAttribute('aria-expanded', false);
  }
  card.addEventListener('pointerdown', (e) => e.stopPropagation());
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go) goTo(b.dataset.go);
    else if (b.dataset.act === 'new') newBlock();
    else if (b.dataset.act === 'invite') invite();
    else if (b.dataset.act === 'here') { close(); send(link()).then((r) => (r === 'copied' ? toast('Link copied: send it to a friend') : r === 'failed' && showLink(link()))); }
  });
  hereBtn.onclick = () => (showing === 'here' ? close() : open('here', renderHere()));
  inviteBtn.onclick = () => (showing === 'invite' ? close() : invite());
  addEventListener('pointerdown', (e) => { if (showing && !e.target.closest('#here, #invite, .iv-card')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('resize', () => showing && placeCard());
  const refresh = () => { if (showing === 'here') { const top = card.querySelector('ul')?.scrollTop; card.innerHTML = renderHere(); if (top) card.querySelector('ul').scrollTop = top; } };

  // ---------- arriving from an invite ----------
  let pending = !!from; // still to be placed
  const friendPlot = () => Object.keys(builder.world.plots).find((k) => same(builder.world.plots[k].name, from));
  const friendHere = () => [...others.values()].find((a) => same(a.name, from));

  function arriveBeside(x, z) {
    // a couple of steps from your friend, on the side toward the plaza, facing them
    const d = new THREE.Vector2(-x, -z);
    if (d.length() < 3) d.set(0, 1);
    d.setLength(2.4);
    place(x + d.x, z + d.y, Math.atan2(-d.x, -d.y));
    setTimeout(() => { emote(you, 'wave'); net.emote('wave'); }, 700);
    toast(`You’re here! ${from} is right beside you.`);
  }
  function onWelcome(m) {
    refresh();
    if (!pending) return;
    const f = m.players.find((p) => same(p.name, from));
    if (f) { pending = false; arriveBeside(f.x, f.z); }
  }
  function onMessage(m) {
    if (m.t === 'plot' || m.t === 'world') refresh();
    if (m.t !== 'world' || !pending) return;
    pending = false;
    const id = friendPlot();
    if (!id) return toast(`${from} isn’t here right now. Look around, they may be back soon.`);
    // your friend has gone: wait at their plot, just inside the corner nearest the plaza
    const [cx, cz] = center(plots().find((p) => p.id === id));
    place(cx * 0.65, cz * 0.65, Math.atan2(cx, cz));
    toast(`${from} isn’t here right now, so here’s ${from}’s plot.`);
  }

  // the newcomer's hint points at the free plot nearest your friend's
  if (from) {
    landHint.pick = (free) => {
      const id = friendPlot(), f = friendHere();
      const byDist = (x, z) => (a, b) => Math.hypot(a.g.position.x - x, a.g.position.z - z) - Math.hypot(b.g.position.x - x, b.g.position.z - z);
      if (id) {
        const n = +id.slice(1);
        const next = free.filter((g) => Math.abs(g.p.n - n) % 2 === 1).sort(byDist(you.root.position.x, you.root.position.z))[0]; // plots 1–2, 2–3, 3–4, 4–1 share an edge
        if (next) return { flag: next, title: `The plot next to ${esc(from)}’s is free`, small: 'Walk in to claim it, and you’ll be neighbors' };
        const across = free[0];
        return across && { flag: across, title: `Plot ${across.p.n} is free`, small: `Across the plaza from ${esc(from)}’s. Walk in to claim it` };
      }
      if (!f) return null;
      const near = [...free].sort(byDist(f.root.position.x, f.root.position.z))[0];
      return near && { flag: near, title: `Plot ${near.p.n} is free`, small: `The nearest one to ${esc(from)}. Walk in to claim it` };
    };
  }

  // ---------- your friend arrives ----------
  const greeted = new Set();
  let noteEl = null, noteTimer = 0;
  function onJoin(p, m) {
    refresh();
    const yours = same(m?.via, me.name) && !greeted.has(p.name.toLowerCase());
    if (!p.neighbor) sound.play('bell', yours); // someone joins the block: a soft bell; your friend: two
    if (!yours) return;
    greeted.add(p.name.toLowerCase());
    noteEl?.remove();
    clearTimeout(noteTimer);
    noteEl = document.createElement('div');
    noteEl.className = 'iv-note';
    noteEl.innerHTML = `<span class="hand">👋</span><span>${esc(p.name)} is here!</span><button data-a="wave">Wave back</button><button class="x" aria-label="Close">×</button>`;
    noteEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    const el = noteEl;
    const gone = () => { el.remove(); if (noteEl === el) noteEl = null; };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.a === 'wave') { emote(you, 'wave'); net.emote('wave'); }
      gone();
    };
    document.body.append(el);
    noteTimer = setTimeout(gone, 12000);
  }

  return { onWelcome, onJoin, onMessage, refresh, via: () => from };
}
