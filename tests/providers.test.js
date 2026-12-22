// What a player gets when an AI provider is slow, broken, full or gone. No real calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDay } from '../lib/day.js';
import { askProviders } from '../lib/providers.js';
import { findProblems } from '../lib/validate.js';

const memory = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v) }; };
const env = { GROQ_API_KEY: 'test', GEMINI_API_KEY: 'test', OPENROUTER_API_KEY: 'test' };
const say = (status, body, headers) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
let n = 0;
const day = (fetch, totalMs = 600) => makeDay(
  { mode: 'yours', task: `write essay number ${n += 1}`, day: 1, history: { caught: [], parked: [], ignored: [], lost: false } },
  { visitor: `t${n}`, cache: memory(), ask: (m, accept) => askProviders(m, accept, { fetch, env, totalMs, rest: new Map() }) },
);
const never = (_, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));

const broken = {
  'every provider refuses': async () => say(500, { error: {} }),
  'every quota is used up': async () => say(429, { error: {} }, { 'retry-after': '60' }),
  'the network is down': async () => { throw new TypeError('fetch failed'); },
  'the reply is not JSON': async () => say(200, '<html>sorry</html>'),
  'the reply is empty': async () => say(200, {}),
  'nobody answers in time': never,
};
for (const [name, fetch] of Object.entries(broken)) {
  test(`still playable and honestly labelled when ${name}`, async () => {
    const started = Date.now();
    const { set, how } = await day(fetch);
    assert.equal(how, 'down');
    assert.equal(set.source, 'saved');
    assert.equal(set.ideas.length, 7);
    assert.deepEqual(findProblems(set), []);
    assert.ok(Date.now() - started < 3000, 'gave up in time');
  });
}
test('a second provider is tried when the first one fails', async () => {
  const seen = new Set();
  await day(async (url) => { seen.add(new URL(url).host); return say(503, {}); });
  assert.ok(seen.size >= 2, [...seen].join(', '));
});

const saved = JSON.parse(readFileSync(new URL('../public/data/saved.json', import.meta.url)));
test('every saved line the player reads is there, fits and is used once', () => {
  assert.equal(Object.keys(saved.sets).length, 23);
  const seen = new Map();
  const check = (where, kind, line, max) => {
    assert.ok(typeof line === 'string' && line.trim().length > 1, `${where}: empty ${kind}`);
    assert.ok(line.length <= max, `${where}: ${kind} is ${line.length} characters, ${max} at most: ${line}`);
    const id = `${kind}: ${line.toLowerCase()}`;
    assert.ok(!seen.has(id), `${where} repeats a ${kind} from ${seen.get(id)}: ${line}`);
    seen.set(id, where);
  };
  for (const [key, set] of Object.entries(saved.sets)) {
    check(key, 'read', set.read, 90);
    assert.doesNotMatch(set.read, /[A-Z]{2,}/, `${key}: the cat shouts`);
    assert.match(set.model, /^claude/, `${key}: Claude wrote these words, so Claude is credited`);
    for (const { name, pitch } of [...set.ideas, set.boss]) { check(key, 'name', name, 26); check(key, 'pitch', pitch, 52); }
    for (const line of set.boss.lines) check(key, 'cat line', line, 40);
  }
});
test('an example task asks the live AI on day 1, and gets its own saved set only when every model fails', async () => {
  const examples = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8').match(/const EXAMPLES = \[(.*?)\]/)[1].match(/'[^']+'/g).map((t) => t.slice(1, -1));
  assert.equal(examples.length, 3);
  for (const task of examples) {
    let asked = 0;
    const { set, how } = await makeDay({ mode: 'yours', task, day: 1, history: { caught: [], parked: [], ignored: [], lost: false } },
      { visitor: 'example', cache: memory(), ask: async () => { asked += 1; return { result: null, attempts: [] }; } });
    assert.equal(asked, 1, task);
    assert.equal(how, 'down');
    assert.equal(set.source, 'saved', 'a saved set is never shown as live');
    assert.ok(Object.values(saved.sets).some((s) => s.read === set.read), `${task} has its own saved bet`);
  }
});
test('a refused call logs which limit it was, in numbers only', async () => {
  const { attempts } = await day(async () => say(429, { error: { code: 'rate_limit_exceeded' } }, { 'retry-after': '7', 'x-ratelimit-remaining-requests': '61', 'x-ratelimit-remaining-tokens': '120' }));
  assert.deepEqual(attempts[0].limit, { wait: 7, requestsLeft: 61, tokensLeft: 120 });
});
