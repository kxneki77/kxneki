export function json(value, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

export const wrongMethod = (allow) => json({ error: `Use ${allow}.` }, { status: 405, headers: { allow } });

/** Reads at most `max` bytes. Returns null when there is more. */
export async function readBody(request, max) {
  if (Number(request.headers.get('content-length')) > max) return null;
  if (!request.body) return '';
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** One log line per request: what happened, never what the player typed. */
export function logOutcome(route, { how, attempts }, extra = {}) {
  console.log(JSON.stringify({ route, how, ...extra, attempts }));
}
