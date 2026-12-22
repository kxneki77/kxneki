import { makeDay } from '../lib/day.js';
import { savedSet } from '../lib/library.js';
import { json, logOutcome, readBody, wrongMethod } from '../lib/http.js';
import { readRequest } from '../lib/validate.js';

const MAX_BODY = 12_000;

export default {
  async fetch(request) {
    if (request.method !== 'POST') return wrongMethod('POST');
    let body;
    try {
      const raw = await readBody(request, MAX_BODY);
      if (raw === null) return json({ error: 'The request is too large.' }, { status: 400 });
      body = JSON.parse(raw);
    } catch {
      return json({ error: 'The body must be JSON.' }, { status: 400 });
    }
    const input = readRequest(body);
    if (input.error) return json({ error: input.error }, { status: 400 });

    try {
      // Vercel sets x-real-ip itself, so a visitor cannot choose it.
      const outcome = await makeDay(input, { visitor: request.headers.get('x-real-ip') ?? 'unknown' });
      logOutcome('day', outcome, { mode: input.mode, day: input.day });
      return json(outcome.set, { headers: { 'x-kx-how': outcome.how } });
    } catch (error) {
      console.error(JSON.stringify({ route: 'day', how: 'crash', error: error?.name ?? 'unknown' }));
      return json(savedSet(input), { headers: { 'x-kx-how': 'crash' } });
    }
  },
};
