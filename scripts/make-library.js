// Fills data/library.json with real AI sets by calling the deployed game, then writes public/data/saved.json.
//   node scripts/make-library.js --url https://example.com [--budget 40] [--pause 20]
//   node scripts/make-library.js --saved-only      only rewrite public/data/saved.json
// It saves after every set, skips what it already has, and keeps only sets that live AI made.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { findProblems, repairSet } from '../lib/validate.js';
import { setKey, TASKS } from '../lib/library.js';

const LIBRARY = new URL('../data/library.json', import.meta.url);
const SAVED = new URL('../public/data/saved.json', import.meta.url);
const { values: args } = parseArgs({ options: {
  url: { type: 'string' }, budget: { type: 'string', default: '40' }, pause: { type: 'string', default: '20' }, 'saved-only': { type: 'boolean' },
} });

function write(file, value) {
  const temporary = new URL(`${file.href}.tmp`);
  writeFileSync(temporary, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(temporary, file);
}
let library;
try { library = JSON.parse(readFileSync(LIBRARY, 'utf8')); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
  library = { sets: {} };
}
const { sets } = library;

const MONTH_TASK = 'Talk to a customer';
const GENERAL = TASKS.common.at(-1).task;

function writeSaved() {
  const keys = [
    ...[1, 2, 3, 4, 5, 6, 7].map((d) => setKey('month', MONTH_TASK, d)),
    ...[1, 2, 3].map((d) => setKey('yours', GENERAL, d)),
    ...TASKS.common.slice(0, 2).map((t) => setKey('yours', t.task, 1)),
  ];
  const real = Object.fromEntries(keys.filter((k) => sets[k]).map((k) => [k, sets[k]]));
  const empty = !Object.keys(real).length;
  write(SAVED, {
    about: empty ? 'PLACEHOLDER for shape only, not AI output.' : 'Real AI sets saved from the live game.',
    placeholder: empty,
    sets: empty ? { placeholder: repairSet({}, { model: 'placeholder' }).set } : real,
  });
  console.log(`public/data/saved.json: ${empty ? 'placeholder only' : `${Object.keys(real).length} real sets`}`);
}

/** Days 2 and 3 need a yesterday. This simulated player falls for the two strongest ideas. */
function simulatedHistory(previous) {
  const strongest = previous.ideas.filter((i) => !i.worth).sort((a, b) => b.pull - a.pull);
  const slim = (ideas, ms) => ideas.map(({ name, theme, move }, i) => ({ name, theme, move, ...(ms && { ms: ms - i * 900 }) }));
  return { caught: slim(strongest.slice(0, 2), 2400), parked: slim(strongest.slice(2, 4)), ignored: slim(strongest.slice(4)), lost: false };
}

const job = (mode, task, day, chained = day > 1) => ({ key: setKey(mode, task, day), before: chained ? setKey(mode, task, day - 1) : null, body: { mode, task, day } });
const jobs = [
  job('yours', GENERAL, 1),
  ...[1, 2, 3, 4, 5, 6, 7].map((d) => job('month', MONTH_TASK, d)),
  ...TASKS.common.slice(0, -1).map((t) => job('yours', t.task, 1)),
  job('yours', GENERAL, 2), job('yours', GENERAL, 3),
  ...TASKS.daily.map((t) => job('yours', t, 1)),
  ...TASKS.common.slice(0, -1).map((t) => job('yours', t.task, 2)),
  ...TASKS.common.slice(0, -1).map((t) => job('yours', t.task, 3)),
];

if (!args['saved-only']) {
  const budget = Number(args.budget), pause = Number(args.pause) * 1000;
  const url = URL.canParse(args.url ?? '') ? new URL('/api/day', args.url) : null;
  if (!url || !Number.isInteger(budget) || budget < 1 || !(pause >= 0)) {
    console.error('Usage: node scripts/make-library.js --url https://the-game [--budget 40] [--pause 20]');
    process.exit(2);
  }
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  let calls = 0, added = 0, misses = 0;
  for (const { key, before, body } of jobs) {
    if (sets[key] || (before && !sets[before])) continue;
    while (calls < budget && misses < 3) {
      calls++;
      let how = 'no answer', set = null;
      try {
        const response = await fetch(url, {
          method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(25_000),
          body: JSON.stringify({ ...body, ...(before && { history: simulatedHistory(sets[before]) }) }),
        });
        how = response.headers.get('x-kx-how') ?? `http ${response.status}`;
        if (response.ok) set = await response.json();
      } catch (error) { how = error.name; }
      if (set?.source === 'live' && set.ok && !findProblems(set).length) {
        sets[key] = { ...set, source: 'saved' };
        write(LIBRARY, library);
        added++; misses = 0;
        console.log(`${calls}/${budget} ${key}: ${set.model}`);
        if (how !== 'shared') await sleep(pause);
        break;
      }
      misses++;
      console.log(`${calls}/${budget} ${key}: not live (${how})`);
      if (misses < 3) await sleep(Math.max(pause, 1) * 3);
    }
    if (calls >= budget || misses >= 3) break;
  }
  const missing = jobs.filter((j) => !sets[j.key]).length;
  console.log(`${added} added with ${calls} calls. ${jobs.length - missing} of ${jobs.length} sets saved.${misses >= 3 ? ' Stopped: three misses in a row.' : ''}`);
}
if (!Object.keys(sets).length) write(LIBRARY, library);
writeSaved();
