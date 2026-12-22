// Fills data/library.json with real AI sets by calling the deployed game, then writes public/data/saved.json.
//   node scripts/make-library.js --url https://example.com [--budget 40] [--pause 20]
//   node scripts/make-library.js --saved-only      only rewrite public/data/saved.json
// It saves after every set, skips what it already has, and adds only sets that live AI made. Claude has since rewritten
// the words of the sets that are there now, so their `model` is Claude's.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { findProblems, MONTH_TASK, neutral, placeFor, repairSet, unfit } from '../lib/validate.js';
import { setKey, TASKS } from '../lib/library.js';
import { plainRead } from '../lib/prompt.js';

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
// The same grammar repair that live sets get.
for (const [key, set] of Object.entries(sets)) {
  const task = key.split(':')[1];
  set.read = neutral(set.read, task);
  for (const i of set.ideas) { const around = `${i.name} ${i.pitch}`; i.name = neutral(i.name, task, around); i.pitch = neutral(i.pitch, task, around); }
  for (const field of ['name', 'pitch']) set.boss[field] = neutral(set.boss[field], task);
  set.boss.lines = set.boss.lines.map((l) => neutral(l, task));
}
for (const [key, set] of Object.entries(sets)) {
  const problems = [...findProblems(set), ...set.ideas.flatMap((i) => unfit(`${i.name}. ${i.pitch}`, key) ?? [])];
  if (problems.length) { console.log(`dropped ${key}: ${problems.join(', ')}`); delete sets[key]; }
}

const GENERAL = TASKS.common.at(-1).task;

const TITLE = ['Email my professor', 'Call the dentist', 'Write my essay'];
const DAYS = [1, 2, 3, 4];

function writeSaved() {
  const real = {};
  const keep = (key, change) => { if (sets[key]) real[key] = { ...sets[key], ...change }; };
  for (const task of [...TITLE, GENERAL]) for (const day of DAYS) {
    // From day 2 the saved verdict is about a simulated player, so the browser file does not carry it.
    keep(setKey('yours', task, day), { place: placeFor('yours', day), ...(day > 1 && { read: plainRead(null, day, sets[setKey('yours', task, day)]?.door) }) });
  }
  for (let stage = 1; stage <= 7; stage++) keep(setKey('month', MONTH_TASK, stage), { place: placeFor('month', stage) });
  const count = Object.keys(real).length;
  writeFileSync(SAVED, `${JSON.stringify({
    about: count ? 'The live AI in this game chose the moves, strengths and timings of these sets. Claude then rewrote every name, pitch, bet and cat line, and set the objects and theme labels.' : 'PLACEHOLDER for shape only, not AI output.',
    placeholder: !count,
    general: setKey('yours', GENERAL, 1).slice(0, -2),
    sets: count ? real : { placeholder: repairSet({}, { model: 'placeholder' }).set },
  })}\n`);
  console.log(`public/data/saved.json: ${count ? `${count} sets` : 'placeholder only'}`);
}

/** Later days need a yesterday. This simulated player falls for the two strongest ideas. */
function simulatedHistory(previous) {
  const strongest = previous.ideas.filter((i) => !i.worth).sort((a, b) => b.pull - a.pull);
  const slim = (ideas, ms) => ideas.map(({ name, theme, move }, i) => ({ name, theme, move, ...(ms && { ms: ms - i * 900 }) }));
  return { caught: slim(strongest.slice(0, 2), 2400), parked: slim(strongest.slice(2, 4)), ignored: slim(strongest.slice(4)), lost: false };
}

const job = (mode, task, day, chained = day > 1) => ({ key: setKey(mode, task, day), before: chained ? setKey(mode, task, day - 1) : null, body: { mode, task, day } });
const others = TASKS.common.map((t) => t.task).filter((t) => t !== GENERAL && !TITLE.includes(t));
const todayFirst = TASKS.daily.map((_, i) => TASKS.daily[(Math.floor((Date.now() / 3_600_000 + 5.5) / 24) + i) % TASKS.daily.length]);
const jobs = [
  ...[...TITLE, GENERAL].map((t) => job('yours', t, 1)),
  ...[1, 2, 3, 4, 5, 6, 7].map((d) => job('month', MONTH_TASK, d, false)),
  ...[2, 3, 4].flatMap((d) => [...TITLE, GENERAL].map((t) => job('yours', t, d))),
  ...todayFirst.map((t) => job('yours', t, 1)),
  ...[1, 2, 3].flatMap((d) => others.map((t) => job('yours', t, d))),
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
write(LIBRARY, library);
writeSaved();
const owners = new Map();
for (const [key, set] of Object.entries(sets)) for (const { name } of set.ideas) owners.set(name.toLowerCase(), [...(owners.get(name.toLowerCase()) ?? []), key]);
for (const [name, keys] of owners) if (keys.length > 1) console.log(`same name "${name}": ${keys.join(', ')}`);
