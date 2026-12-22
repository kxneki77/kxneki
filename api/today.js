import { makeToday, secondsToMidnight } from '../lib/day.js';
import { json, logOutcome, wrongMethod } from '../lib/http.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return wrongMethod('GET');
    const outcome = await makeToday();
    logOutcome('today', outcome);
    // Vercel's CDN keeps a live set for up to five minutes, never past midnight IST.
    const seconds = outcome.set.source === 'live' ? Math.min(300, secondsToMidnight()) : 0;
    return json(outcome.set, {
      headers: {
        'x-kx-how': outcome.how,
        ...(seconds && { 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `max-age=${seconds}` }),
      },
    });
  },
};
