// Saved AI sets, used when live AI is not available. scripts/make-library.js fills data/library.json.
import { readFileSync } from 'node:fs';
import { doorFromTask, findProblems, MONTH_DOOR, placeFor, repairSet } from './validate.js';
import { hash } from './store.js';
import { plainRead } from './prompt.js';

const load = (path, fallback) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
};
export const TASKS = load(new URL('../data/tasks.json', import.meta.url), { common: [], doors: {}, daily: ['Write the first page'] });
const LIBRARY = load(new URL('../data/library.json', import.meta.url), { sets: {} });

const SMALL = new Set(['a', 'an', 'the', 'my', 'to', 'i', 'need', 'must', 'have', 'please', 'that', 'some']);

/** "Email my Professor!" and "email the professor" are the same task. */
export function normalTask(task) {
  const words = task.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ');
  const kept = words.filter((w) => w && !SMALL.has(w));
  return (kept.length ? kept : words).join(' ') || task.trim();
}

export const setKey = (mode, task, day) => `${mode}:${normalTask(task)}:${day}`;

const similar = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

function closestTask(task) {
  const words = normalTask(task).split(' ');
  let best = TASKS.common.at(-1)?.task ?? '';
  let top = 0;
  for (const entry of TASKS.common) {
    const own = normalTask(entry.task).split(' ');
    const score = words.reduce((sum, w) => sum + (own.some((o) => similar(w, o)) ? 2 : entry.words.some((o) => similar(w, o)) ? 1 : 0), 0);
    if (score > top) { top = score; best = entry.task; }
  }
  return best;
}

const DOORS = new Map(Object.entries(TASKS.doors).map(([task, door]) => [normalTask(task), door]));
export const doorFor = (task) => DOORS.get(normalTask(task)) ?? doorFromTask(task);

/** True when the library has a set for exactly this task and day. */
export const exactSet = ({ mode, task, day }, library = LIBRARY) => Boolean(library.sets?.[setKey(mode, task, day)]);

/** The closest saved set, always playable. The door and the verdict are fitted to this player by code. */
export function savedSet({ mode, task, day, history = null }, library = LIBRARY) {
  const sets = library.sets ?? {};
  const near = day <= 4 ? day : 2 + (day % 3);
  const wanted = mode === 'month'
    ? [setKey('month', task, day)]
    : [setKey('yours', task, near), setKey('yours', closestTask(task), near), setKey('yours', closestTask(task), 1)];
  let found = wanted.map((key) => sets[key]).find(Boolean);
  if (!found) {
    const any = Object.keys(sets).filter((key) => key.startsWith('yours:')).sort();
    if (any.length) found = sets[any[parseInt(hash(normalTask(task)).slice(0, 8), 16) % any.length]];
  }
  const set = found && !findProblems(found).length
    ? structuredClone(found)
    : repairSet({}, { task, day, model: 'placeholder' }).set;
  if (found !== sets[wanted[0]] || !found) set.door = doorFor(task);
  if (mode === 'month') set.door = MONTH_DOOR;
  const read = plainRead(history, day, set.door);
  // The month sets are made without a yesterday, so their own verdict fits any player who has none.
  const ownRead = mode === 'month' && found && !history?.caught.length && !history?.parked.length && !history?.ignored.length;
  if (ownRead) { /* keep the AI's line */ } else if (read) set.read = read;
  else if (found !== sets[wanted[0]]) set.read = 'Saved ideas today. The door is still yours.';
  set.place = placeFor(mode, day);
  return { ...set, source: 'saved', ok: true };
}
