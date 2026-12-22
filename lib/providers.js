// Asks free AI providers in order and moves on after an error, a 429, a timeout or a bad reply.
// Model ids, limits and JSON options were checked in the providers' live docs on 22 Dec 2026.
import { parseJson } from './validate.js';
import { SCHEMA } from './prompt.js';

const TOTAL_MS = 12_000;
const MIN_MS = 1_500; // Less time than this is not worth a call.
const MAX_TOKENS = 2_000; // Groq's free tier allows 8,000 tokens a minute per model, so keep this small.

const chat = (url, extra) => ({
  url,
  headers: (key) => ({ authorization: `Bearer ${key}` }),
  body: (messages) => ({
    messages,
    temperature: 0.7, // At 0.9 Qwen wrote phrases that mean nothing.
    response_format: { type: 'json_schema', json_schema: { name: 'day', strict: true, schema: SCHEMA } },
    ...extra,
  }),
  read: (data) => data?.choices?.[0]?.message?.content,
  used: (data) => [data?.usage?.prompt_tokens, data?.usage?.completion_tokens],
});

// Groq seems to count the reply room we ask for against the tokens a minute, so each model asks for what it uses:
// Qwen has never needed more than 501 tokens, and gpt-oss up to 1,053 with its thinking.
const groq = (model, extra) => ({
  label: model.split('/')[1],
  env: 'GROQ_API_KEY',
  ms: 5_000,
  ...chat('https://api.groq.com/openai/v1/chat/completions', { model, max_completion_tokens: MAX_TOKENS, ...extra }),
});

export const PROVIDERS = [
  // On trial: gpt-oss-120b first, because Qwen's lines often made no sense when read aloud.
  groq('openai/gpt-oss-120b', { reasoning_effort: 'low', max_completion_tokens: 1_500, include_reasoning: false }),
  groq('qwen/qwen3.8-27b', { reasoning_effort: 'none', max_completion_tokens: 900 }),
  groq('openai/gpt-oss-20b', { reasoning_effort: 'low', max_completion_tokens: 1_500, include_reasoning: false }),
  {
    label: 'gemini-helium',
    env: 'GEMINI_API_KEY',
    ms: 6_000,
    url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent',
    headers: (key) => ({ 'x-goog-api-key': key }),
    body: (messages) => ({
      systemInstruction: { parts: [{ text: messages[0].content }] },
      contents: [{ role: 'user', parts: [{ text: messages[1].content }] }],
      generationConfig: {
        maxOutputTokens: MAX_TOKENS,
        thinkingConfig: { thinkingLevel: 'minimal' },
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: SCHEMA } },
      },
    }),
    used: (data) => [data?.usageMetadata?.promptTokenCount, data?.usageMetadata?.candidatesTokenCount],
    read: (data) => data?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join(''),
  },
  {
    label: 'nemotron-3.5-super-vl',
    env: 'OPENROUTER_API_KEY',
    ms: 8_000,
    ...chat('https://openrouter.ai/api/v1/chat/completions', {
      model: 'nvidia/nemotron-3.5-super-vl:free',
      max_tokens: MAX_TOKENS,
      reasoning: { enabled: false },
      provider: { require_parameters: true },
    }),
  },
];

/** Which providers have a key. True or false only. */
export const keyStatus = (env = process.env) => ({
  groq: Boolean(env.GROQ_API_KEY),
  gemini: Boolean(env.GEMINI_API_KEY),
  openrouter: Boolean(env.OPENROUTER_API_KEY),
});

// A model that said "too many requests" is left alone for a while, so players do not wait for it.
const restUntil = new Map();

function restSeconds(response) {
  if (response.status === 429) {
    const wait = Number(response.headers.get('retry-after'));
    return Math.min(wait > 0 ? wait : 20, 600);
  }
  return response.status === 401 || response.status === 403 ? 120 : 0;
}

/** Which limit a 429 was about, from the headers: numbers only. Requests are per day and tokens per minute. */
const limitHit = (headers) => Object.fromEntries([['wait', 'retry-after'], ['requestsLeft', 'x-ratelimit-remaining-requests'], ['tokensLeft', 'x-ratelimit-remaining-tokens']]
  .filter(([, name]) => headers.get(name)).map(([field, name]) => [field, Number(headers.get(name))]));

/**
 * The provider's short error code, and the text it rejected if it sent that along. Groq answers 400 when
 * a reply misses the schema by a little, and validate.js can usually repair such a reply. The error
 * message can quote the reply, so it is never logged.
 */
async function readError(response) {
  try {
    const { error } = await response.json();
    const code = String(error?.code ?? error?.type ?? error?.status ?? 'none').replace(/[^\w.-]/g, '').slice(0, 40);
    return { code, rejected: error?.failed_generation };
  } catch { return { code: 'none' }; }
}

/**
 * @param accept  gets the parsed JSON; returns the result to use, or null to try the next model.
 * @returns {{ result, model, attempts }} result is null when every provider failed. `attempts` never
 *          holds player text or reply text, so it is safe to log.
 */
export async function askProviders(messages, accept, {
  fetch: doFetch = globalThis.fetch, env = process.env, providers = PROVIDERS, totalMs = TOTAL_MS, rest = restUntil,
} = {}) {
  const attempts = [];
  const deadline = Date.now() + totalMs;
  for (const provider of providers) {
    const key = env[provider.env];
    if (!key) continue;
    const started = Date.now();
    const note = (outcome, extra) => attempts.push({ model: provider.label, outcome, ms: Date.now() - started, ...extra });
    if ((rest.get(provider.label) ?? 0) > started) { note('resting'); continue; }
    const left = deadline - started;
    if (left < Math.min(MIN_MS, totalMs / 4)) break;
    const ms = Math.min(provider.ms, left);
    try {
      const response = await doFetch(provider.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...provider.headers(key) },
        body: JSON.stringify(provider.body(messages)),
        signal: AbortSignal.timeout(ms),
      });
      if (!response.ok) {
        const seconds = restSeconds(response);
        if (seconds) rest.set(provider.label, Date.now() + seconds * 1000);
        const { code, rejected } = await readError(response);
        const raw = parseJson(rejected);
        const result = raw && accept(raw, provider.label);
        note(result ? 'repaired' : `http ${response.status}`, { code, size: rejected?.length, ...(response.status === 429 && { limit: limitHit(response.headers) }) });
        if (result) return { result, model: provider.label, attempts };
        continue;
      }
      const data = await response.json();
      const raw = parseJson(provider.read(data));
      if (!raw) { note('bad json'); continue; }
      const result = accept(raw, provider.label);
      if (!result) { note('too thin'); continue; }
      note('ok', { tokens: provider.used?.(data) });
      return { result, model: provider.label, attempts };
    } catch (error) {
      note(error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout'
        : error instanceof SyntaxError ? 'bad json' : 'network error');
    }
  }
  return { result: null, model: null, attempts };
}
