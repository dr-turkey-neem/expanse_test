// The temple's spirit: a warm light behind the paper screen in the hall. After you've sat 60 s in one go
// (inside or in the courtyard: server/temple.js says when), it will speak with you. Its words are written
// here, by hand: a greeting by name, a blessing (once an hour, a few coins, a glow for a few minutes), news of
// the block (who's here, the newest builds, the paper's headlines), riddles (a right answer pays 3, once per
// riddle per day), or quiet. Speaking makes the paper once a day per person.
//
// in:  { t: 'temple', a: 'spirit', q: 'hello' | 'bless' | 'block' | 'riddle' | 'silence' | 'answer', id, k }
// out: { t: 'temple', a: 'spirit', line, riddle?: { id, q, opts }, mood?: 'bless' | 'quiet' | 'glad' }
//      { t: 'temple', a: 'blessed', id, ms } (to everyone: a gentle glow on that wisp)

const BLESS = { pay: 3, every: 3600e3, glow: 4 * 60e3 };
const RIDDLE_PAY = 3;

const GREET = [
  'Ah, {name}. The cushion kept you warm. Come, sit closer.',
  '{name}. I heard you breathing out there. It was a good sound.',
  'Welcome in, {name}. The lanterns told me you were coming.',
  'You stayed long enough to hear me, {name}. Few do.',
  'Hello, little light. {name}, isn’t it? The block hums your name sometimes.',
  '{name}. Leave your worries by the door. They will wait; they always do.',
];
const BLESSINGS = [
  'May your corners be soft and your doors stay open.',
  'May someone wave at you today before you wave first.',
  'Carry this glow a while. Let it be seen.',
  'May the things you build hold, and the things you lose come back smaller.',
  'Go gently. The path remembers kind feet.',
  'May you find a coin where you least expect it, and give one where it’s needed.',
];
const BLESSED_ALREADY = [
  'You still carry my last blessing, {name}. Let it settle. Come back in a while.',
  'Blessings are like tea. Too many at once and they lose their taste.',
];
const QUIET = [
  '…',
  'Yes. Like this.',
  'The quiet is never empty. Listen: someone, somewhere on the block, is laughing.',
  'Breathe in what the bell left behind.',
  'Stay as long as you like. Nobody is counting here. Well, except the coins.',
];
const AGAIN = ['What else would you ask of me?', 'I’m still here.', 'Ask, or don’t. Both are welcome.'];

export const RIDDLES = [
  { id: 'candle', q: 'I grow shorter the longer I stay lit. What am I?', opts: ['A shadow', 'A candle', 'A river'], a: 1 },
  { id: 'steps', q: 'The more of me you take, the more you leave behind. What am I?', opts: ['Footsteps', 'Coins', 'Breaths'], a: 0 },
  { id: 'river', q: 'I have a mouth but never speak, a bed but never sleep. What am I?', opts: ['A bell', 'A cushion', 'A river'], a: 2 },
  { id: 'bell', q: 'Strike me and I sing. Leave me be and I keep the quiet. What am I?', opts: ['A lantern', 'A bell', 'A stone'], a: 1 },
  { id: 'light', q: 'I can fill a whole room and take up no space at all. What am I?', opts: ['Light', 'Felt', 'A crowd'], a: 0 },
  { id: 'name', q: 'It was given to you, yet others use it far more than you do. What is it?', opts: ['Your coins', 'Your hat', 'Your name'], a: 2 },
  { id: 'dew', q: 'I come each dawn without walking and leave by noon without a sound. What am I?', opts: ['Dew', 'A cat', 'The paper'], a: 0 },
];
const RIGHT = ['Yes. {answer}. You listen well.', '{answer}. Of course. The bell is smiling.', 'Just so: {answer}. Take these, with my thanks.'];
const WRONG = ['Not quite. It was {answer}. Sit with it; it will make sense by morning.', 'Ah, no: {answer}. Riddles are patient. So am I.'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const end = (t) => (/[.!?…]$/.test(t) ? t : t + '.'); // a quoted headline ends once
const day = () => new Date().toISOString().slice(0, 10);
const BUILDS = ['home', 'land', 'room', 'tower', 'castle', 'shelf'];

export class Spirit {
  constructor(block) {
    this.b = block;
    this.blessed = new Map(); // pid → when (ms)
    this.riddled = new Map(); // `${pid}:${day}` → Set of riddle ids asked or answered today
    this.asked = new Map(); // conn id → the riddle it's answering
  }

  async message(conn, pid, m) {
    const name = conn.state?.name || 'friend';
    const send = (r) => conn.send(JSON.stringify({ t: 'temple', a: 'spirit', ...r }));
    const q = m.q;
    if (q === 'hello') {
      send({ line: fill(pick(GREET), { name }), mood: 'glad' });
      this.b.news?.(`${name} spoke with the temple’s spirit`, 'note', `spirit:${pid}:${day()}`);
      return;
    }
    if (q === 'bless') {
      const last = this.blessed.get(pid) || 0;
      if (Date.now() - last < BLESS.every) return send({ line: fill(pick(BLESSED_ALREADY), { name }) });
      this.blessed.set(pid, Date.now());
      await this.b.pay(pid, BLESS.pay, 'blessing');
      this.b.broadcast(JSON.stringify({ t: 'temple', a: 'blessed', id: conn.id, ms: BLESS.glow }));
      return send({ line: pick(BLESSINGS), mood: 'bless' });
    }
    if (q === 'block') return send({ line: await this.block(conn) });
    if (q === 'silence') return send({ line: pick(QUIET), mood: 'quiet' });
    if (q === 'riddle') {
      const key = `${pid}:${day()}`;
      const done = this.riddled.get(key) || new Set();
      const left = RIDDLES.filter((r) => !done.has(r.id));
      if (!left.length) return send({ line: 'You’ve heard all my riddles today, ' + name + '. Come back tomorrow; I’ll have thought of them again.' });
      const r = pick(left);
      this.asked.set(conn.id, r.id);
      return send({ line: r.q, riddle: { id: r.id, opts: r.opts } });
    }
    if (q === 'answer') {
      const r = RIDDLES.find((x) => x.id === m.id);
      if (!r || this.asked.get(conn.id) !== r.id) return send({ line: pick(AGAIN) });
      this.asked.delete(conn.id);
      const key = `${pid}:${day()}`;
      if (!this.riddled.has(key)) this.riddled.set(key, new Set());
      this.riddled.get(key).add(r.id); // one try per riddle per day, right or wrong
      const answer = r.opts[r.a];
      if (+m.k === r.a) {
        await this.b.pay(pid, RIDDLE_PAY, 'riddle');
        return send({ line: fill(pick(RIGHT), { answer }), mood: 'glad' });
      }
      return send({ line: fill(pick(WRONG), { answer }) });
    }
  }

  /** What the spirit knows of the block: who's here, the newest build, a headline. */
  async block(conn) {
    const names = [...new Set([...this.b.getConnections()].filter((c) => c.id !== conn.id && c.state?.name).map((c) => c.state.name))];
    const bits = [];
    if (!names.length) bits.push('Only you and the wind on the block just now. And me.');
    else if (names.length === 1) bits.push(`${names[0]} is on the block with you. Have you said hello?`);
    else bits.push(`${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''} are on the block with you.`);
    let items = [];
    try { await this.b.newsDesk().load(); items = this.b.newsDesk().items || []; } catch {}
    const built = items.find((i) => BUILDS.includes(i.kind));
    if (built) bits.push(`The newest thing raised, the paper says: “${end(built.text)}”`);
    const head = items.find((i) => i !== built && !/spirit/.test(i.text));
    if (head) bits.push(`And today’s paper: “${end(head.text)}”`);
    if (!built && !head) bits.push('The paper is quiet today. Maybe you’ll give it something to say.');
    return bits.join(' ');
  }

  close(conn) { this.asked.delete(conn.id); }
}
