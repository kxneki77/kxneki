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
