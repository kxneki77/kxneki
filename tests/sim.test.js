// The rules of a day: fair, repeatable, and impossible to win without playing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDay, DT } from '../public/js/sim.js';
import { robot } from '../public/js/robot.js';
import { BUILT_IN, clean } from '../public/js/sets.js';

const saved = JSON.parse(readFileSync(new URL('../public/data/saved.json', import.meta.url)));
const sets = Object.values(saved.sets).flat().filter((s) => s?.ideas);
const play = (set, day, hands) => {
  const s = createDay({ set, day });
  for (let i = 0; i < 90 / DT && !s.over; i++) s.step(hands(s));
  return s;
};
const idle = () => ({ steer: 0, k: false, x: false });
const onlyK = () => ({ steer: 0, k: true, x: false });

test('every day ends', () => {
  for (const hands of [idle, onlyK, robot]) assert.ok(play(BUILT_IN, 1, hands).over);
});
test('doing nothing loses on every day', () => {
  for (const day of [1, 2, 3]) assert.equal(play(BUILT_IN, day, idle).over, 'switched', `day ${day}`);
});
test('only holding K loses on every day', () => {
  for (const day of [1, 2, 3]) assert.equal(play(BUILT_IN, day, onlyK).over, 'switched', `day ${day}`);
});
test('a careful player can win every saved set', () => {
  assert.ok(sets.length > 0);
  const lost = sets.filter((s) => play(clean(s), 1, robot).over !== 'won').map((s) => s.door);
  assert.deepEqual(lost, []);
});
test('the same set and keys give the same run', () => {
  const [a, b] = [play(BUILT_IN, 2, robot), play(BUILT_IN, 2, robot)];
  assert.deepEqual([a.over, a.time, a.x, a.y, a.score, a.focus], [b.over, b.time, b.x, b.y, b.score, b.focus]);
});
test('the jar never holds more than three', () => {
  const s = createDay({ set: BUILT_IN, day: 1 });
  for (let i = 0; i < 60 / DT && !s.over; i++) { s.step({ ...robot(s), x: i % 2 === 0 }); assert.ok(s.jar.length <= 3); }
});

// Momentum: clean parks in a row pay more and make you faster, until something gets hold of you.
const calm = clean({ ...BUILT_IN, ideas: BUILT_IN.ideas.map((i) => ({ ...i, move: 'wait' })) });
test('each clean park adds to the streak, the multiplier and the points, and a close one pays double', () => {
  const s = createDay({ set: calm, day: 1 }), parks = [];
  for (const [n, gap] of [[0, 60], [1, 10], [2, 60]]) {
    const i = s.ideas[n];
    Object.assign(s, { x: i.x, y: i.y - i.r - 10 - gap, parkWait: 0 });
    s.step({ steer: 0, k: false, x: true });
    parks.push(...s.events.filter((e) => e.type === 'park')); s.events.length = 0;
  }
  assert.deepEqual(parks.map((e) => [e.mult, e.close, e.points]), [[2, false, 200], [3, true, 600], [4, false, 400]]);
});
test('being held ends the streak, a brush does not', () => {
  const s = createDay({ set: calm, day: 1 }), i = s.ideas[0];
  s.streak = 3; s.mult = 4;
  Object.assign(s, { x: i.x, y: i.y });
  for (let n = 0; n < 0.2 / DT; n++) { s.x = i.x; s.y = i.y; s.step(idle()); }
  assert.equal(s.streak, 3);
  for (let n = 0; n < 0.2 / DT; n++) { s.x = i.x; s.y = i.y; s.step(idle()); }
  assert.deepEqual([s.streak, s.mult], [0, 1]);
  assert.equal(s.events.filter((e) => e.type === 'slip').length, 1);
});
test('small steps score once each and stay on the path', () => {
  const s = createDay({ set: calm, day: 5 });
  assert.ok(s.steps.length > 15);
  assert.ok(s.steps.every((p) => Math.abs(p.x - 200) < s.half));
  let n = 0;
  for (let i = 0; i < 60 / DT && !s.over; i++) { s.step(robot(s)); n += s.events.filter((e) => e.type === 'step').length; s.events.length = 0; }
  assert.equal(n, s.steps.filter((p) => p.got).length);
  assert.equal(n, s.stats.steps);
});
test('a streak makes the walk faster', () => {
  const pace = (mult) => { const s = createDay({ set: calm, day: 1 }); s.ideas.length = 0; s.mult = mult; for (let i = 0; i < 120; i++) s.step(idle()); return s.y; };
  assert.ok(pace(5) > pace(1) * 1.2);
});
test('parking an idea that already had you still pays the base and starts you off again', () => {
  const s = createDay({ set: calm, day: 1 }), i = s.ideas[0];
  for (let n = 0; n < 0.5 / DT; n++) { s.x = i.x; s.y = i.y; s.step(idle()); }
  s.events.length = 0;
  const before = s.score;
  s.step({ steer: 0, k: false, x: true });
  const e = s.events.find((v) => v.type === 'park');
  assert.deepEqual([e.clean, e.points, s.streak, s.mult], [false, 100, 1, 2]);
  assert.ok(s.score - before >= 100);
});
test('each of the cat\'s seats pays once, and only if the paw never held you', () => {
  const run = (x) => {
    const s = createDay({ set: calm, day: 2 }), seen = [];
    s.ideas.length = 0; s.y = s.length * 0.79; s.time = 0;
    for (let n = 0; n < 40 / DT && !s.over; n++) { s.focus = 100; s.time = 1; if (s.boss.on) s.x = x(s); s.step(idle()); seen.push(...s.events); s.events.length = 0; }
    return seen;
  };
  const clear = run((s) => 200 - s.boss.side * 30).filter((e) => e.type === 'paw');
  assert.deepEqual(clear.map((e) => [e.seat, e.points]), [[0, 400], [1, 600], [2, 800]]);
  const held = run((s) => s.boss.x);
  assert.equal(held.filter((e) => e.type === 'paw').length, 0);
});
