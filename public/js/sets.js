// Where a day comes from: the live AI, the saved library, or the one set built in here.
const THEMES = ['money', 'tools', 'fame', 'comfort', 'newness', 'people'];
const MOVES = ['wait', 'chase', 'orbit', 'zigzag', 'sneak', 'split'];
const SHAPES = ['gem', 'box', 'bird', 'rocket', 'fruit', 'lantern', 'book', 'phone', 'kite', 'fish'];
const PLACES = ['lane', 'market', 'rain', 'night', 'stairs'];
const RHYTHMS = ['steady', 'double', 'stutter'];

const idea = (name, pitch, theme, move, pull, size, shape, at, side, worth = false) =>
  ({ name, pitch, theme, move, pull, size, shape, at, side, worth });

export const BUILT_IN = {
  source: 'saved', model: 'handwritten', ok: true, door: 'THE HARD THING', place: 'lane',
  read: 'You look like someone who tidies the desk first.',
  ideas: [
    idea('A new notes app', 'You would be so organised by tonight.', 'tools', 'wait', 3, 2, 'phone', 0.06, 'right'),
    idea('Start a podcast', 'Two friends, one mic, no plan.', 'fame', 'chase', 2, 2, 'bird', 0.18, 'left'),
    idea('Learn to bake bread', 'It only takes nine hours.', 'comfort', 'orbit', 2, 2, 'fruit', 0.3, 'right'),
    idea('Sell stickers online', 'Everyone loves stickers.', 'money', 'split', 3, 3, 'box', 0.42, 'left'),
    idea('Ask a friend to help', 'They did this last year.', 'people', 'wait', 3, 1, 'lantern', 0.54, 'right', true),
    idea('A brand new plan', 'The old one is a day old.', 'newness', 'zigzag', 3, 2, 'kite', 0.66, 'left'),
    idea('One quick video', 'It is only four minutes.', 'comfort', 'sneak', 4, 2, 'fish', 0.77, 'right'),
  ],
  boss: { name: 'Start again tomorrow', pitch: 'Mornings are better.', lines: ['Tomorrow is a fresher day.', 'You are not ready yet.', 'One more idea before you knock?'], rhythm: 'steady', pull: 3 },
};

const text = (v, max, alt) => {
  const t = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return (t || alt).slice(0, max);
};
const pick = (v, list, alt) => (list.includes(v) ? v : alt);
const num = (v, a, b, alt) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.max(a, Math.min(b, +v)) : alt);

export function clean(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ideas)) return null;
  const src = raw.ideas.filter((i) => i && typeof i === 'object' && i.name).slice(0, 7);
  if (src.length < 3) return null;
  while (src.length < 7) src.push(BUILT_IN.ideas[src.length]);
  const ideas = src.map((i, n) => {
    const d = BUILT_IN.ideas[n];
    return {
      name: text(i.name, 26, d.name), pitch: text(i.pitch, 52, ''),
      theme: pick(i.theme, THEMES, d.theme), move: pick(i.move, MOVES, 'wait'),
      pull: Math.round(num(i.pull, 1, 5, 3)), size: Math.round(num(i.size, 1, 3, 2)),
      shape: pick(i.shape, SHAPES, d.shape), worth: i.worth === true,
      at: num(i.at, 0.05, 0.78, d.at), side: pick(i.side, ['left', 'right'], n % 2 ? 'left' : 'right'),
    };
  }).sort((a, b) => a.at - b.at);
  ideas[0].at = Math.min(ideas[0].at, 0.08);
  const tight = ideas.some((i, n) => n && i.at - ideas[n - 1].at < 0.069);
  if (tight) ideas.forEach((i, n) => { i.at = 0.06 + n * 0.118; });
  if (!ideas.some((i) => i.worth)) ideas[4].worth = true;
  const b = raw.boss || {}, bd = BUILT_IN.boss;
  return {
    source: raw.source === 'live' ? 'live' : 'saved', model: text(raw.model, 40, ''), ok: raw.ok !== false,
    door: text(raw.door, 18, BUILT_IN.door).toUpperCase(), read: text(raw.read, 120, BUILT_IN.read),
    place: pick(raw.place, PLACES, 'lane'), date: text(raw.date, 10, ''), task: text(raw.task, 60, ''), ideas,
    boss: {
      name: text(b.name, 26, bd.name), pitch: text(b.pitch, 52, bd.pitch),
      lines: [0, 1, 2].map((n) => text(b.lines && b.lines[n], 40, bd.lines[n])),
      rhythm: pick(b.rhythm, RHYTHMS, 'steady'), pull: Math.round(num(b.pull, 1, 5, 3)),
    },
  };
}

async function call(url, body, ms) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch(url, body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal }
      : { signal: stop.signal });
    return res.ok ? clean(await res.json()) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

export const askDay = (body, ms) => call('/api/day', body, ms);
export const askToday = (ms) => call('/api/today', null, ms);
