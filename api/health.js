import { json, wrongMethod } from '../lib/http.js';
import { keyStatus } from '../lib/providers.js';

export default {
  fetch(request) {
    if (request.method !== 'GET') return wrongMethod('GET');
    const providers = keyStatus();
    return json({ ok: Object.values(providers).some(Boolean), providers });
  },
};
