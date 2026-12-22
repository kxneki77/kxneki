// What a player gets when an AI provider is slow, broken, full or gone. No real calls.
import test from 'node:test';
import assert from 'node:assert/strict';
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
