#!/usr/bin/env node
// Wipes a block on the live server (or the dev server) and starts it fresh.
//
//   npm run reset                               the default block (test-block), live
//   npm run reset -- demo                       the block called "demo"
//   npm run reset -- demo --showcase            …and lay out the showcase plot (server/showcase.js)
//   npm run reset -- demo --local               on the dev server (npm run dev), not the live one
//
// It needs RESET_KEY: from .env.local (never committed) or the environment. The live Worker must have the
// same value as its secret (README, "Starting a block over"). The live address is LIVE below, or EXPANSE_URL;
// the dev server's is http://localhost:5201, or EXPANSE_DEV_URL.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LIVE = 'https://expanse-test.expanse-test.workers.dev';
const DEV = 'http://localhost:5201';
const DEFAULT_BLOCK = 'test-block'; // src/config.js BLOCK.room

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const block = args.find((a) => !a.startsWith('--')) || DEFAULT_BLOCK;
const unknown = [...flags].filter((f) => !['--local', '--showcase'].includes(f));
if (unknown.length) fail(`Unknown option ${unknown.join(' ')}. Use --local and --showcase.`);

const key = process.env.RESET_KEY || fromEnvFile('RESET_KEY');
if (!key) fail('No RESET_KEY. Put a line RESET_KEY=… in .env.local (see the README, "Starting a block over").');

const base = (flags.has('--local') ? process.env.EXPANSE_DEV_URL || DEV : process.env.EXPANSE_URL || LIVE).replace(/\/$/, '');
const url = `${base}/admin/reset?block=${encodeURIComponent(block)}${flags.has('--showcase') ? '&showcase' : ''}`;

console.log(`Resetting block "${block}" on ${base}${flags.has('--showcase') ? ', with the showcase' : ''}…`);
let res;
try {
  res = await fetch(url, { method: 'POST', headers: { 'x-reset-key': key } });
} catch (e) {
  fail(`Couldn't reach ${base} (${e.cause?.code || e.message}).${flags.has('--local') ? ' Is the dev server running (npm run dev -- --port 5201)?' : ''}`);
}
const body = await res.json().catch(() => ({}));
if (!res.ok || !body.ok) fail(`Refused (${res.status}): ${body.msg || 'no reason given'}`);
console.log(`Done: ${body.pieces} pieces on a fresh block.`);
if (body.showcase) {
  console.log(`The showcase is on plot ${body.showcase.plot.slice(1)}, looked after by ${body.showcase.owner.slice(3)}.`);
  if (body.showcase.skipped.length) console.log(`  (left out, the build rules said no: ${body.showcase.skipped.join(', ')})`);
}

function fromEnvFile(name) {
  try {
    const text = readFileSync(fileURLToPath(new URL('../.env.local', import.meta.url)), 'utf8');
    const line = text.split(/\r?\n/).find((l) => l.trim().startsWith(`${name}=`));
    return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : '';
  } catch {
    return '';
  }
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
