// One place decides what a player gets: shared result, live AI, or a saved set.
import { askProviders } from './providers.js';
import { buildMessages, learn, PROMPT_VERSION } from './prompt.js';
import { exactSet, normalTask, savedSet, TASKS } from './library.js';
import { calmSet, quickCheck } from './safety.js';
import { allowLive, hash, store } from './store.js';
import { MONTH_DOOR, repairSet, STOCK_READ } from './validate.js';

const DAY = 86_400;
const MIN_GOOD_IDEAS = 7; // The model writes 8, so one can be refused. A live set never contains our own filler.
const running = new Map();

/** Two players who ask for the same thing at the same moment share one AI call. */
function once(key, work) {
  if (!running.has(key)) running.set(key, work().finally(() => running.delete(key)));
  return running.get(key);
}

/** The AI writes the useful idea on its own. It joins the detours at a place that differs from set to set. */
export function withHelp(raw) {
  if (!raw.help || typeof raw.help !== 'object' || !Array.isArray(raw.ideas)) return raw;
  const ideas = raw.ideas.slice(0, 7).map((idea) => ({ ...idea, worth: false }));
  ideas.splice(1 + (String(raw.help.name).length + String(raw.read).length) % 5, 0, { ...raw.help, worth: true });
  return { ...raw, ideas };
}

async function askLive({ mode, task, day, learned }, ask) {
  return ask(buildMessages({ mode, task, day, learned }), (raw, model) => {
    if (raw.safety === 'unsafe' || raw.safety === 'selfharm') return calmSet(raw.safety);
    const { set, good, helped } = repairSet(withHelp(raw), { mode, task, day, source: 'live', model, won: day > 1 && mode === 'yours' && !learned?.lost ? learned ?? {} : null, avoid: [...(learned?.caughtBy ?? []), ...(learned?.parked ?? [])] });
    if (mode === 'month') set.door = MONTH_DOOR;
    return good >= MIN_GOOD_IDEAS && helped && set.read !== STOCK_READ ? set : null;
  });
}

/** @returns {{ set, how, attempts }} `how` is one of shared, saved, live, calm, busy, down. */
export async function makeDay(request, { visitor = 'unknown', cache = store, ask = askProviders, library } = {}) {
  const { mode, task, day } = request;
  const quick = quickCheck(task);
  if (quick !== 'fine') return { set: calmSet(quick), how: 'calm', attempts: [] };

  const learned = learn(request.history);
  const key = `day:${hash([PROMPT_VERSION, mode, normalTask(task), day, learned])}`;
  const shared = await cache.get(key);
  if (shared) return { set: shared, how: 'shared', attempts: [] };

  // The example tasks on the title screen have a saved first day, so they never spend the free quota.
  if (mode === 'yours' && day === 1 && !learned && exactSet(request, library)) {
    return { set: savedSet(request, library), how: 'saved', attempts: [] };
  }

  const joined = running.has(key);
  if (!joined && !(await allowLive(visitor, { cache }))) {
    return { set: savedSet(request, library), how: 'busy', attempts: [] };
  }
  const { result, attempts } = await once(key, async () => {
    const answer = await askLive({ mode, task, day, learned }, ask);
    if (answer.result) await cache.set(key, answer.result, 3 * DAY);
    return answer;
  });
  if (result) return { set: result, how: result.ok ? 'live' : 'calm', attempts };
  return { set: savedSet(request, library), how: 'down', attempts };
}

const IST = 5.5 * 3_600_000;
export const istDate = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
export const secondsToMidnight = (now = Date.now()) => Math.ceil((DAY * 1000 - ((now + IST) % (DAY * 1000))) / 1000);

/** The same task and set for everyone until midnight IST. */
export async function makeToday({ now = Date.now(), cache = store, ask = askProviders, library } = {}) {
  const date = istDate(now);
  const task = TASKS.daily[Math.floor(Date.parse(date) / (DAY * 1000)) % TASKS.daily.length];
  const key = `today:${PROMPT_VERSION}:${date}`;
  const wrap = (set, how, attempts = []) => ({ set: { ...set, date, task }, how, attempts });

  const shared = await cache.get(key);
  if (shared) return wrap(shared, 'shared');
  return once(key, async () => {
    const { result, attempts } = await askLive({ mode: 'yours', task, day: 1, learned: null }, ask);
    // Another server may have finished first. The first one stored wins, so everyone plays the same set.
    const first = await cache.get(key);
    if (first) return wrap(first, 'shared', attempts);
    if (result?.ok) {
      await cache.set(key, result, 2 * DAY);
      return wrap(result, 'live', attempts);
    }
    const set = savedSet({ mode: 'yours', task, day: 1 }, library);
    await cache.set(key, set, 600); // Try live AI again in ten minutes.
    return wrap(set, 'down', attempts);
  });
}
