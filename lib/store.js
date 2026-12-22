// Shared results between players: Vercel's Runtime Cache. If it fails, the game still works.
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';

export const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 32);

export const store = {
  async get(key) {
    try { return (await getCache({ namespace: 'kx' }).get(key)) ?? null; } catch { return null; }
  },
  async set(key, value, ttl) {
    try { await getCache({ namespace: 'kx' }).set(key, value, { ttl }); } catch { /* play on */ }
  },
};

const PER_MINUTE = 12;
const local = new Map();

/** True while this visitor is within about 12 live calls a minute. Keeps a hash of the address for 2 minutes. */
export async function allowLive(visitor, { cache = store, now = Date.now() } = {}) {
  const key = `rate:${hash([visitor, Math.floor(now / 60_000)])}`;
  const before = local.get(key) ?? 0;
  local.set(key, before + 1); // Counted before the await, so a burst cannot slip through.
  if (local.size > 2_000) for (const old of [...local.keys()].slice(0, 1_000)) local.delete(old);
  const count = Math.max(before, (await cache.get(key)) ?? 0) + 1;
  if (count > PER_MINUTE) return false;
  await cache.set(key, count, 120);
  return true;
}
