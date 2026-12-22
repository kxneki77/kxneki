// Checks the deployed site. Run with: LIVE=https://kxneki.app npm test
// Uses no AI quota: it never sends a valid, new task.
import test from 'node:test';
import assert from 'node:assert/strict';

const site = process.env.LIVE;
const opts = { skip: site ? false : 'set LIVE to the address of the site' };
const get = (path, init) => fetch(new URL(path, site), { signal: AbortSignal.timeout(15000), ...init });
const post = (body) => get('/api/day', { method: 'POST', headers: { 'content-type': 'application/json' }, body });

test('the page and everything it loads are there', opts, async () => {
  const page = await get('/');
  assert.equal(page.status, 200);
  const todo = [...(await page.text()).matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|mailto:)/.test(u));
  const seen = new Set();
  while (todo.length) {
    const path = new URL(todo.pop(), site).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    const res = await get(path);
    assert.equal(res.status, 200, path);
    if (path.endsWith('.js')) for (const m of (await res.text()).matchAll(/from\s+['"](\.[^'"]+)['"]/g)) todo.push(new URL(m[1], new URL(path, site)).pathname);
  }
  assert.ok(seen.size >= 5);
});
test('at least one AI provider is switched on, and no key is shown', opts, async () => {
  const text = await (await get('/api/health')).text();
  assert.equal(JSON.parse(text).ok, true);
  assert.doesNotMatch(text, /gsk_|sk-or-|AIza/);
});
test("today's shared task is playable", opts, async () => {
  const today = await (await get('/api/today')).json();
  assert.ok(today.task);
  assert.equal(today.ideas.length, 7);
});
test('bad requests are refused, not crashed on', opts, async () => {
  for (const body of ['not json', '[]', '{}', JSON.stringify({ mode: 'yours', task: 'x'.repeat(20000), day: 1 })]) {
    assert.equal((await post(body)).status, 400, body.slice(0, 20));
  }
  assert.equal((await get('/api/day')).status, 405);
});
test('private files are not served', opts, async () => {
  for (const path of ['/.env', '/.env.local', '/.git/config', '/notes/QUALITY.md', '/GAME.md']) assert.equal((await get(path)).status, 404, path);
});
