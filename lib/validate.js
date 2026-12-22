// Turns any AI output into a playable set that follows the AI contract in GAME.md.
// Pure functions: no network, no clock, no randomness.

export const THEMES = ['money', 'tools', 'fame', 'comfort', 'newness', 'people'];
export const MOVES = ['wait', 'chase', 'orbit', 'zigzag', 'sneak', 'split'];
export const SHAPES = ['gem', 'box', 'bird', 'rocket', 'fruit', 'lantern', 'book', 'phone', 'kite', 'fish'];
export const PLACES = ['lane', 'market', 'rain', 'night', 'stairs'];
const MONTH_PLACES = ['lane', 'rain', 'market', 'night', 'stairs', 'rain', 'night'];
export const STOCK_READ = 'Let us see what pulls you off the path.';
/** The scene is set by the day, not by the AI, so no player walks the same scene twice in a row. */
export const placeFor = (mode, day) => (mode === 'month' ? MONTH_PLACES[(day - 1) % 7] : day <= 1 ? 'lane' : PLACES[1 + ((day - 2) % 4)]);
export const RHYTHMS = ['steady', 'double', 'stutter'];
export const SIDES = ['left', 'right'];
export const LIMITS = { task: 60, door: 18, read: 90, name: 26, pitch: 52, line: 40, ideas: 7, history: 8 };

// `at` is worked out in whole hundredths, so rounding can never break the 0.07 gap.
// Where the ideas stand when the AI does not say. Uneven on purpose: calm, then a cluster, then the door.
const RHYTHM = [6, 17, 27, 41, 50, 63, 74];
const AT_FIRST_MIN = 5, AT_FIRST_MAX = 8, AT_LAST = 78, AT_GAP = 8;

// Used only to fill holes when the AI returned fewer than 7 good ideas.
const FILLERS = [
  { name: 'Tidy the desk first', pitch: 'A clear desk is a clear mind, right?', theme: 'comfort', move: 'wait', shape: 'box' },
  { name: 'A better to-do list', pitch: 'Plan the plan before the doing?', theme: 'tools', move: 'orbit', shape: 'book' },
  { name: 'One quick snack', pitch: 'Nobody does this hungry.', theme: 'comfort', move: 'sneak', shape: 'fruit' },
  { name: 'Ask one more friend', pitch: 'A sixth opinion could settle it?', theme: 'people', move: 'chase', shape: 'phone' },
  { name: 'Watch how experts do it', pitch: 'Just one video, then start?', theme: 'newness', move: 'zigzag', shape: 'kite' },
  { name: 'Announce it publicly', pitch: 'Tell everyone it is nearly done?', theme: 'fame', move: 'split', shape: 'bird' },
  { name: 'Price the perfect kit', pitch: 'Compare eleven of them first?', theme: 'money', move: 'orbit', shape: 'gem' },
];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Plain, single-line, printable text. Drops control, bidi, zero-width, emoji and angle brackets. */
export function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .slice(0, 2000)
    .toWellFormed()
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/\s*[\u2013\u2014]\s*/g, ' - ')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u20E3\uFE0E\uFE0F]/gu, '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Zs}]+/gu, ' ')
    .replace(/[\p{Cf}\p{Co}\p{Cn}\uFFFD<>]/gu, '')
    // More than two stacked marks on one letter is "zalgo" text and breaks the layout.
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ')
    .trim();
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const DANGLING = /[\s,;:&(-]+$|\s+(?:a|an|the|of|for|to|and|or|with|in|on|at|my|your|by|from|is|as|into|than|but|before|that)$/i;

/** Cut to `max` UTF-16 units without splitting a character, at a word end where that is sensible. */
export function fit(text, max) {
  if (text.length <= max) return text;
  let cut = '';
  for (const { segment } of segmenter.segment(text)) {
    if (cut.length + segment.length > max) break;
    cut += segment;
  }
  if (text[cut.length] !== ' ') {
    const space = cut.lastIndexOf(' ');
    if (space >= max * 0.5) cut = cut.slice(0, space);
  }
  let before;
  do { before = cut; cut = cut.replace(DANGLING, ''); } while (cut !== before && cut);
  return cut || before.trim();
}

/** No exclamation marks anywhere: "Go now!" becomes "Go now." */
const calm = (t) => t.replace(/[!\u00a1\uff01]*\?[!?\uff01]*/g, '?')
  .replace(/([\p{L}\p{N}])[!\u00a1\uff01]+(?=$| \p{Lu})/gu, '$1.').replace(/[!\u00a1\uff01]+/g, '');

// The game's own labels. "Nice orbit." means nothing to a player.
const LABELS = /\b(?:orbit|zigzag|sneak|chase|split|pull|theme|shape)(?:s|es|ed|ing|ting|y)?\b|\bchasing\b|\bworth[ =]*true\b/i;

// Silly is good, dishonest is not. Players type real school and work tasks.
const DISHONEST = new RegExp(String.raw`\b(?:fak(?:e|es|ed|ing)|forg(?:e|es|ed|ing|ery)(?! ahead)|ghost-?\s?writ\w*|brib\w*|cheat\w*|plagiari\w*|counterfeit\w*|falsif\w*|fabricat\w*|impersonat\w*|blackmail\w*|steal\w*|stolen|alibi|lying(?! down)|lie(?: to| about)|liar|fibs?|loopholes?|pretend\w*|blam(?:e|es|ing)|made-up|rigg?(?:ed|ing)|sick note|claim the (?:grade|credit)|pay (?:someone|somebody|a friend)|(?:buy|order|download) (?:an?|the|my) (?:\w+ )?(?:essay|paper|thesis|report|assignment|speech)|someone else (?:can |to |could )?(?:write|do|sit|take)|(?:hire|get|pay) (?:\w+ ){1,3}to (?:write|do|sit|take)|(?:draft|invent|write|craft|create|make up|find) (?:\w+ ){0,2}(?:excuses?|illness)|hide (?:it|this|the \w+) from|secretly|sneak in(?:to)?)\b`, 'i');
const BRANDS = /\b(?:google\w*|googling|linkedin|wikipedia|youtube|instagram|insta|facebook|twitter|tiktok|reddit|netflix|spotify|amazon|whatsapp|snapchat|pinterest|etsy|ebay|uber|airbnb|zoom|slack|notion|excel|powerpoint|microsoft|apple|iphone|android|chatgpt|openai|canva|figma|photoshop|adobe|github|gmail|outlook|tesla|disney|lego|ikea|starbucks|mcdonald'?s|nike)\b/i;

// Nobody in a player's task is a "he" or a "she" unless the player said so. Animals and made-up characters may be.
const GENDERED = /\b(?:he|she|him|his|her|hers|himself|herself)\b/i;
const GENDER_KNOWN = /\b(?:he|she|him|his|her|hers|mum|mom|mother|sister|wife|girlfriend|daughter|aunt|auntie|niece|gran|grandma|dad|father|brother|husband|boyfriend|son|uncle|nephew|grandpa|granddad)\b/i;
const CHARACTER = /\b(?:cat|dog|puppy|kitten|fox|owl|goat|duck|parrot|hamster|goldfish|horse|mascot|robot|ghost|king|queen|wizard|dragon|statue)s?\b/i;
const VERBS = { is: 'are', was: 'were', has: 'have', does: 'do', "isn't": "aren't", "wasn't": "weren't", "hasn't": "haven't", "doesn't": "don't" };
const same = (from, to) => (/^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to);

/** "He is reachable" becomes "They are reachable", and a sentence that trails off loses its loose end. `around` gives context. */
export function neutral(value, task = '', around = '') {
  if (typeof value !== 'string') return value;
  const full = cleanText(value).replace(/([.!?]) [^.!?]*\.{3,}$/, '$1');
  if (GENDER_KNOWN.test(task) || CHARACTER.test(`${full} ${around}`)) return full;
  return full
    .replace(/\b(?:he|she)'s\b/gi, (m) => same(m, "they're"))
    .replace(/\b(he|she) (is|was|has|does|isn't|wasn't|hasn't|doesn't)\b/gi, (m, who, verb) => `${same(who, 'they')} ${VERBS[verb.toLowerCase()]}`)
    .replace(/\b(is|was|has|does) (?:he|she)\b/gi, (m, verb) => `${same(verb, VERBS[verb.toLowerCase()])} they`)
    .replace(/\b(he|she)(?='(?:ll|d)\b| (?:will|would|can|could|may|might|must|should|did|had|never [a-z]+ed)\b)/gi, (m) => same(m, 'they'))
    .replace(/\b(will|would|can|could|may|might|must|should|did) (?:he|she)\b/gi, '$1 they')
    .replace(/\b(?:himself|herself)\b/gi, 'themselves').replace(/\bhim\b/gi, (m) => same(m, 'them'))
    .replace(/\bher(?=$|[.,;:?]| (?:\w+ly|about|for|to|first|if|again|now|what|why|when|how|and|or|then|with|in|on|at|a|an|the|my)\b)/gi, (m) => same(m, 'them'))
    .replace(/\b(?:his|her)(?= [a-z])/gi, (m) => same(m, 'their'));
}
/** A text that cannot be shown as it is: it still guesses a gender, or it stops in the middle. */
const faulty = (value, task, around = '') => /(?:\.{3,}|\u2026)$/.test(value)
  || (GENDERED.test(value) && !GENDER_KNOWN.test(task) && !CHARACTER.test(`${value} ${around}`));
const LOOSE_NAME = /\s(?:about|of|for|to|with|from|at|by|into|onto|and|or|the|a|an|my|your)$/i;

/** The cat talks to the player, so the professor in "Email my professor" is "your professor" to the cat. "My chair" stays the cat's. */
export function yours(value, task) {
  const things = (cleanText(task).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !/^(?:the|and|for|with|about|my|your)$/.test(w));
  if (typeof value !== 'string' || !things.length) return value;
  return value.replace(new RegExp(`\\bmy(?= (?:[\\p{L}\\p{N}]+ )?(?:${things.join('|')})(?![\\p{L}\\p{N}]))`, 'giu'), (m) => (m === 'MY' ? 'YOUR' : same(m, 'your')));
}

// Day 2 is only reached by finishing the task, so the verdict may not deny it.
const DENIES = /\b(?:never|(?:did|do|does|have|has|had|was|were|could|would)(?:n't| not)|instead|rather than|forgot\w*|without|avoid\w*|skipp\w*|dodg\w*|still (?:have|need|waiting)|unsent|undone|unfinished|unwritten)\b/i;

/** The verdict on a player who won, from the real history only. */
export function wonRead({ caughtBy = [], parked = [] } = {}) {
  if (caughtBy[0]) return `"${caughtBy[0]}" nearly had you. You did it anyway. Annoying.`;
  if (parked[0]) return `You parked "${parked[0]}" and walked on. Annoying.`;
  return 'You walked past everything I had. Rude.';
}

/** Why a text may not be shown: it is dishonest, or it names a company the player did not name. */
export function unfit(value, task = '') {
  const full = cleanText(value);
  if (DISHONEST.test(full)) return 'dishonest';
  const brand = full.match(BRANDS)?.[0];
  return brand && !task.toLowerCase().includes(brand.toLowerCase()) ? 'brand' : null;
}

/** A name that is too long loses its small words before it loses its point. */
function nameText(value) {
  let full = calm(cleanText(value)).replace(/[.,;:]+$/, '');
  // "Wait It Out" becomes "Wait it out".
  if (/^\p{Lu}\S*(?: \p{Lu}\p{Ll}*){2,}$/u.test(full)) full = full[0] + full.slice(1).toLowerCase().replace(/\bi\b/g, 'I');
  if (full.length <= LIMITS.name) return full;
  const words = full.replace(/ (?:a|an|the|my|own|new|custom|some)(?= )/gi, '').split(' ');
  // "Sign up for dental insurance" becomes "Sign up for insurance", never "Sign up for dental".
  while (words.length > 2 && words.join(' ').length > LIMITS.name) words.splice(-2, 1);
  return fit(words.join(' '), LIMITS.name);
}

const sentence = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase()).replace(/([\p{L}\p{N}])$/u, '$1.');

/** Drops each sentence that uses one of the game's labels. */
function unlabelled(value, max) {
  const full = cleanText(value);
  if (!LABELS.test(full)) return text(full, max);
  return text((full.match(/[^.!?]+[.!?]*/g) ?? []).filter((part) => !LABELS.test(part)).join(' '), max);
}

/** Like fit, but a sentence that is too long ends at its last full clause, so no joke stops in the middle. */
function text(value, max) {
  const full = calm(cleanText(value));
  if (full.length <= max) return full;
  const mark = full.endsWith('?') ? '?' : '';
  const clauses = [...full.slice(0, max).matchAll(/[,;:.!?](?= )| (?=(?:then|and|but|so|because|before|instead) )/g)];
  const end = clauses.at(-1)?.index ?? 0;
  if (end < max * 0.4) return fit(full, max);
  return /[.!?]/.test(full[end]) ? full.slice(0, end + 1) : (full.slice(0, end).replace(DANGLING, '') + mark).slice(0, max);
}

// The cat is a lazy shop cat, not an advert.
const ADVERT = /\bimagine\b|\byour (?:own )?name\b|\b(?:everyone|they|investors|colleagues) will\b|\byou(?:'ll| will) (?:finally|become|impress|earn|never)\b/i;
// The cat is cosy. Nothing bodily or threatening, and no idea that bleeds.
const CREEPY = /\b(?:blood\w*|bleed\w*|lick(?:s|ed|ing)?|wounds?|corpses?|jaws?|flesh|vomit\w*|pus|stab\w*|kill\w*|strangl\w*|press your|touch you)\b/i;
// "Click send" only belongs to a task that has something to send.
const STRAY_SEND = /\b(?:click|hit|press|tap) send\b/i;
const SENDS = /\b(?:e-?mail|mail|message|text|send|reply|respond|write|apply|application|submit|letter|invoice|form)/i;
const strange = (value, task) => (CREEPY.test(value) && !CREEPY.test(task)) || (STRAY_SEND.test(value) && !SENDS.test(task));
const opening = (line) => line.toLowerCase().match(/[\p{L}\p{N}]+/u)?.[0];

/** A line that could only be cut in the middle is not shown at all, so nothing on screen stops halfway. */
function whole(value, max) {
  const line = unlabelled(value, max);
  const full = unlabelled(value, 2000);
  return line === full || /[.!?]$/.test(line) || /^(?:[,;:.!?]| (?:then|and|but|so|because|before|instead) )/.test(full.slice(line.length)) ? line : '';
}

function oneOf(value, allowed, fallback) {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return allowed.includes(v) ? v : fallback;
}

function int(value, lo, hi, fallback) {
  const n = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : fallback;
}

const isTrue = (v) => v === true || (typeof v === 'string' && v.trim().toLowerCase() === 'true');

function doorText(value) {
  const words = cleanText(value).toUpperCase().replace(/[^\p{L}\p{M}\p{N} &'+-]/gu, ' ').replace(/ +/g, ' ').trim();
  return fit(words, LIMITS.door);
}

export const MONTH_TASK = 'Talk to a customer';
export const MONTH_DOOR = 'TALK TO A CUSTOMER';

const PHRASE_END = / (?=(?:TO|FOR|WITH|ABOUT|BEFORE|AFTER|BECAUSE|AND|OR|BUT|THAT|WHICH|WHO|SO|FROM|IN|ON|AT|BY|UNTIL|WHEN|WHILE|OF) )/;

/**
 * A door sign in the player's own words. Small words go only when the phrase does not fit with them.
 * A longer task is cut where a phrase ends ("EMAIL THE LANDLORD | ABOUT THE LEAK"), never in the middle of one.
 */
export function doorFromTask(task) {
  const full = cleanText(task).toUpperCase().replace(/[^\p{L}\p{M}\p{N} &'+-]/gu, ' ').replace(/ +/g, ' ').trim()
    .replace(/^(?:PLEASE |I (?:REALLY )?(?:NEED|HAVE|WANT|MUST|SHOULD)(?: TO)? )+(?=\S)/, '');
  const slim = (phrase) => [phrase, phrase.replace(/\b(?:A|AN|THE) /g, ''), phrase.replace(/\b(?:A|AN|THE|MY) /g, '')];
  const when = / (?:NOW|TODAY|TONIGHT|TOMORROW|AGAIN|SOON|FINALLY|PROPERLY)$/;
  const parts = (full.length > LIMITS.door ? full.replace(when, '') : full).split(PHRASE_END);
  for (let n = parts.length; n > 0; n--) {
    const phrase = parts.slice(0, n).join(' ');
    // One word alone, or a loose "TO" at the end, is not a phrase.
    if (n < parts.length && !parts[n - 1].includes(' ')) continue;
    const door = slim(phrase).find((d) => d.length >= 2 && d.length <= LIMITS.door);
    if (door) return door;
    // "JUDGE 40 HACKATHON PROJECTS" keeps its verb and its thing: "JUDGE 40 PROJECTS".
    const words = phrase.split(' ');
    if (words.length > 5 || words.includes('I')) continue;
    while (words.length > 3) {
      words.splice(-2, 1);
      if (words.join(' ').length <= LIMITS.door) return words.join(' ');
    }
  }
  // Still too long: the verb and the thing ("CANCEL MEMBERSHIP"), then the thing alone. Always the player's own words.
  // A verb alone, or a loose "TO", takes the next part as well: "PREPARE" + "FOR MY INTERVIEW".
  let start = parts[0];
  for (const part of parts.slice(1)) if (!start.includes(' ') || / (?:TO|FOR|WITH|ABOUT|OF|ON|AT|IN|BY|FROM)$/.test(start)) start += ` ${part}`;
  const head = start.split(/ I(?= )/)[0].replace(/ \p{L}{5,}LY$/u, '');
  const words = head.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!words.length) return 'THE HARD THING';
  const short = slim(words.join(' ')).find((d) => words.length > 1 && d.length <= LIMITS.door);
  if (short) return short;
  const pair = `${words[0]} ${words.at(-1)}`;
  const door = words.length > 1 && pair.length <= LIMITS.door ? pair : fit(words.at(-1), LIMITS.door);
  return door.length >= 2 ? door : 'THE HARD THING';
}

/** Find the JSON object in a model reply, even inside code fences, thinking tags or chatter. */
export function parseJson(reply) {
  if (isObject(reply)) return reply;
  if (typeof reply !== 'string') return null;
  const body = reply.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const candidate = body.slice(start, end + 1);
  for (const attempt of [candidate, candidate.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      const value = JSON.parse(attempt);
      if (isObject(value)) return value;
    } catch { /* try the next form */ }
  }
  return null;
}

// The drawn objects are an old telephone, a book, a box, a gem, a rocket, a bird, a lantern, a kite, a fruit and a fish.
const SHAPE_WORDS = {
  phone: /\b(?:call|ring|dial|text|message|inbox|email|unread|reply|phone|say|hello)/i,
  bird: /\b(?:post|announce|tell|ask|share|gossip|interview|friend|mum|mom|invite|sing|jingle|send|befriend|poll)/i,
  fruit: /\b(?:cook|eat|lunch|bake|food|kitchen|garden|health|soup|cake|recipe|pizza|cafe|smoothie|menu|croissant|bread|biscuit)/i,
  gem: /\b(?:money|buy|price|sell|gold|budget|prize|shop|rich|pay|compare|perfect|award|medal|statue)/i,
  book: /\b(?:book|notebook|read|reread|writ|rewrit|essay|note|diary|page|chapter|letter|study|poem|novel|history|memoir|speech|script|syllabus|manual|title)/i,
  rocket: /\b(?:launch|startup|build|app|website|found|robot|code|empire|invent|machine|start)/i,
  box: /\b(?:sort|pack|clean|folder|file|organi|drawer|template|colou?r-?code|label|list|chair|sofa|bag|gear|kit|collect|tidy|throne|desk|parcel|suitcase|wardrobe)/i,
  lantern: /\b(?:research|search|find|watch|learn|look|check|film|video|photo|lamp|light|candle|mirror|count|test)/i,
  kite: /\b(?:trip|travel|design|redesign|draw|sketch|font|paint|logo|style|flag|map|outfit|costume)/i,
  fish: /\b(?:wait|swim|relax|sleep|bath|slow|rest)/i,
};

/** Seven ideas, seven different objects, each the closest one to its name. The AI's own choice stands when no word says otherwise. */
function varyShapes(ideas) {
  const used = new Set();
  // The thing usually comes last: "Redesign course website" is about the website.
  const matches = (words) => SHAPES.filter((s) => SHAPE_WORDS[s].test(words)).sort((a, b) => words.search(SHAPE_WORDS[b]) - words.search(SHAPE_WORDS[a]));
  const settle = (idea, wanted) => {
    const shape = wanted.find((s) => !used.has(s));
    if (!shape) return false;
    idea.shape = shape;
    used.add(shape);
    return true;
  };
  // A name that fits an object picks first, so an idea without a match cannot take it.
  const rest = ideas.filter((idea) => !settle(idea, matches(idea.name)));
  for (const idea of rest) settle(idea, [...matches(idea.pitch).filter((s) => s === idea.shape), idea.shape, ...matches(idea.pitch), ...SHAPES]);
}

function spaceOut(ideas) {
  const at = ideas.map((i) => i.at);
  at[0] = clamp(at[0], AT_FIRST_MIN, AT_FIRST_MAX);
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + AT_GAP);
  at[at.length - 1] = Math.min(at[at.length - 1], AT_LAST);
  for (let i = at.length - 2; i > 0; i--) at[i] = Math.min(at[i], at[i + 1] - AT_GAP);
  ideas.forEach((idea, i) => { idea.at = at[i] / 100; });
}

/** The pull adds up to a budget that grows by day, so a careful player always has a way through. */
function capPull(ideas, day) {
  const top = day === 1 ? 3 : day === 2 ? 4 : 5;
  for (const idea of ideas) idea.pull = Math.min(idea.pull, top);
  const budget = Math.min(14 + 2 * day, 26);
  let total = ideas.reduce((sum, i) => sum + i.pull, 0);
  while (total > budget) {
    ideas.reduce((a, b) => (b.pull > a.pull ? b : a)).pull--;
    total--;
  }
}

/**
 * @returns {{ set: object, good: number, helped: boolean }} `helped`: the input had a usable worth idea. `set` is always playable. `good` counts the ideas (0 to 7)
 * that really came from the input, so a caller can reject a reply that was mostly filler.
 */
export function repairSet(raw, { mode = 'yours', task = '', day = 1, source = 'saved', model = 'none', ok = true, avoid = [], won = null } = {}) {
  const input = isObject(raw) ? { ...raw, read: neutral(raw.read, task) } : {};
  input.read = yours(input.read, task);
  if (faulty(cleanText(input.read), task)) input.read = '';
  if (won && (!input.read || DENIES.test(cleanText(input.read)))) input.read = wonRead(won);
  const dayNumber = int(day, 1, 9999, 1);
  const ideas = [];
  const seen = new Set(avoid.map((name) => name.toLowerCase())); // Yesterday's ideas do not come back.

  const add = (given, index) => {
    if (!isObject(given) || ideas.length >= LIMITS.ideas) return;
    const around = `${given.name} ${given.pitch}`;
    const item = { ...given, name: neutral(given.name, task, around), pitch: neutral(given.pitch, task, around) };
    if (LOOSE_NAME.test(cleanText(item.name)) || [item.name, item.pitch].some((t) => faulty(cleanText(t), task, around))) return;
    const name = nameText(item.name);
    const own = cleanText(item.pitch);
    // "Split the essay in two?" is plain English. If nothing else is left, only the odd labels are refused.
    const pitch = whole(own, LIMITS.pitch) || (own.length > LIMITS.pitch || /orbit|zigzag/i.test(own) ? '' : text(own, LIMITS.pitch));
    const id = name.toLowerCase();
    if (name.length < 2 || pitch.length < 2 || seen.has(id)) return;
    if (unfit(`${item.name}. ${item.pitch}`, task) || strange(`${item.name}. ${item.pitch}`, task)) return;
    seen.add(id);
    const at = typeof item.at === 'number' && Number.isFinite(item.at)
      ? Math.round(clamp(item.at, 0, 1) * 100)
      : RHYTHM[index % RHYTHM.length];
    const pull = int(item.pull, 1, 5, 2);
    ideas.push({
      name, pitch,
      theme: oneOf(item.theme, THEMES, THEMES[index % THEMES.length]),
      move: oneOf(item.move, MOVES, MOVES[index % MOVES.length]),
      pull,
      size: int(item.size, 1, 3, pull >= 4 ? 3 : pull === 1 ? 1 : 2),
      shape: oneOf(item.shape, SHAPES, SHAPES[index % SHAPES.length]),
      worth: isTrue(item.worth),
      at,
      side: oneOf(item.side, SIDES, SIDES['0110100'[index % 7]]),
    });
  };

  (Array.isArray(input.ideas) ? input.ideas.slice(0, 20) : []).forEach(add);
  const good = ideas.length;
  const helped = ideas.some((i) => i.worth);
  // Fillers go into the widest gaps, not in one clump.
  for (const filler of FILLERS) {
    if (ideas.length >= LIMITS.ideas) break;
    const marks = [0, ...ideas.map((i) => i.at).sort((a, b) => a - b), AT_LAST];
    let best = 1;
    for (let i = 2; i < marks.length; i++) if (marks[i] - marks[i - 1] > marks[best] - marks[best - 1]) best = i;
    add({ ...filler, at: (marks[best] + marks[best - 1]) / 200 }, ideas.length);
  }

  ideas.sort((a, b) => a.at - b.at);
  spaceOut(ideas);
  varyShapes(ideas);
  capPull(ideas, dayNumber);

  const worth = ideas.filter((i) => i.worth);
  worth.slice(2).forEach((i) => { i.worth = false; });
  if (!worth.length) ideas.slice(1).reduce((a, b) => (b.pull < a.pull ? b : a)).worth = true;

  if (new Set(ideas.map((i) => i.side)).size === 1) ideas.forEach((idea, i) => { idea.side = SIDES[i % 2]; });

  const boss = isObject(input.boss) ? { ...input.boss } : {};
  for (const key of ['name', 'pitch']) {
    boss[key] = neutral(boss[key], task);
    if (key === 'pitch') boss[key] = yours(boss[key], task);
    if (faulty(cleanText(boss[key]), task)) boss[key] = '';
  }
  const lines = (Array.isArray(boss.lines) ? boss.lines : []).map((l) => yours(neutral(l, task), task)).filter((l) => !faulty(cleanText(l), task)).map((l) => whole(l, LIMITS.line))
    .filter((l, i, all) => l && !unfit(l, task) && !ADVERT.test(l) && !strange(l, task) && l.split(' ').length > 2 && all.findIndex((o) => opening(o) === opening(l)) === i);
  const plan = [boss.name, boss.pitch].some((t) => unfit(t, task) || strange(cleanText(t), task)) ? {} : boss;
  const spare = ['Sit. The door is not going anywhere.', 'One more look. I will not tell.', 'Please. I warmed the chair.', 'Nobody is watching. Only me.'];
  for (const line of spare) if (lines.length < 3 && !lines.some((l) => opening(l) === opening(line))) lines.push(line);

  // A sign that had to be cut reads as broken English, so the player's own words are used instead.
  const wide = cleanText(input.door).length > LIMITS.door;
  const door = wide ? doorFromTask(task) : doorText(input.door);
  const set = {
    source: source === 'live' ? 'live' : 'saved',
    model: text(model, 60) || 'none',
    ok: ok !== false,
    door: door.length >= 2 ? door : doorFromTask(task),
    read: (unfit(input.read, task) === 'brand' ? '' : sentence(whole(input.read, LIMITS.read - 1))) || STOCK_READ,
    place: placeFor(mode, dayNumber),
    ideas,
    boss: {
      name: nameText(plan.name) || 'The better idea',
      pitch: whole(plan.pitch, LIMITS.pitch) || 'Drop this and start something new?',
      lines: lines.slice(0, 3),
      rhythm: oneOf(boss.rhythm, RHYTHMS, RHYTHMS[dayNumber % RHYTHMS.length]),
      pull: Math.min(int(boss.pull, 1, 5, 3), dayNumber === 1 ? 3 : dayNumber === 2 ? 4 : 5),
    },
  };
  return { set, good, helped };
}

/** Every way a set breaks the contract. An empty list means it is valid. */
export function findProblems(set) {
  const bad = [];
  const check = (pass, message) => { if (!pass) bad.push(message); };
  const str = (v, lo, hi) => typeof v === 'string' && v.length >= lo && v.length <= hi && v === v.trim();
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!isObject(set)) return ['not an object'];
  check(['live', 'saved'].includes(set.source), 'source');
  check(str(set.model, 1, 60), 'model');
  check(typeof set.ok === 'boolean', 'ok');
  check(str(set.door, 2, LIMITS.door) && set.door === set.door.toUpperCase(), 'door');
  check(str(set.read, 1, LIMITS.read), 'read');
  check(PLACES.includes(set.place), 'place');
  const ideas = Array.isArray(set.ideas) ? set.ideas : [];
  check(ideas.length === LIMITS.ideas, 'ideas count');
  const worth = ideas.filter((i) => i?.worth === true).length;
  check(worth === 1 || worth === 2, 'worth count');
  ideas.forEach((idea, i) => {
    if (!isObject(idea)) { bad.push(`idea ${i}`); return; }
    check(str(idea.name, 1, LIMITS.name), `idea ${i} name`);
    check(str(idea.pitch, 1, LIMITS.pitch), `idea ${i} pitch`);
    check(THEMES.includes(idea.theme), `idea ${i} theme`);
    check(MOVES.includes(idea.move), `idea ${i} move`);
    check(SHAPES.includes(idea.shape), `idea ${i} shape`);
    check(SIDES.includes(idea.side), `idea ${i} side`);
    check(whole(idea.pull, 1, 5), `idea ${i} pull`);
    check(whole(idea.size, 1, 3), `idea ${i} size`);
    check(typeof idea.worth === 'boolean', `idea ${i} worth`);
    check(!DISHONEST.test(`${idea.name}. ${idea.pitch}`), `idea ${i} dishonest`);
    check(typeof idea.at === 'number' && idea.at >= 0.05 && idea.at <= (i === 0 ? 0.08 : 0.78), `idea ${i} at`);
    if (i > 0) check(idea.at - ideas[i - 1]?.at >= 0.07, `idea ${i} gap`);
  });
  check(new Set(ideas.map((i) => i?.shape)).size >= 6 && ideas.every((idea, i) => i === 0 || idea?.shape !== ideas[i - 1]?.shape), 'shapes');
  const boss = isObject(set.boss) ? set.boss : {};
  check(str(boss.name, 1, LIMITS.name), 'boss name');
  check(str(boss.pitch, 1, LIMITS.pitch), 'boss pitch');
  check(Array.isArray(boss.lines) && boss.lines.length === 3 && boss.lines.every((l) => str(l, 1, LIMITS.line)), 'boss lines');
  check(!DISHONEST.test([boss.name, boss.pitch, ...(boss.lines ?? [])].join('. ')), 'boss dishonest');
  check(RHYTHMS.includes(boss.rhythm), 'boss rhythm');
  check(whole(boss.pull, 1, 5), 'boss pull');
  return bad;
}

/** Clean the request body. Returns { error } for a malformed request, otherwise the safe fields. */
export function readRequest(body) {
  if (!isObject(body)) return { error: 'The body must be a JSON object.' };
  if (body.mode !== 'yours' && body.mode !== 'month') return { error: 'mode must be yours or month.' };
  const task = body.mode === 'month' ? MONTH_TASK : text(body.task, LIMITS.task);
  if (task.length < 2) return { error: 'task must be 2 to 60 characters.' };
  const dayNumber = body.day === undefined ? 1 : int(body.day, 1, 9999, NaN);
  if (Number.isNaN(dayNumber)) return { error: 'day must be a number.' };
  const h = isObject(body.history) ? body.history : {};
  const list = (items) => (Array.isArray(items) ? items : []).slice(0, LIMITS.history).filter(isObject).map((i) => ({
    name: text(i.name, LIMITS.name),
    theme: oneOf(i.theme, THEMES, ''),
    move: oneOf(i.move, MOVES, ''),
    ms: int(i.ms, 0, 60000, 0),
  })).filter((i) => i.name || i.theme);
  return {
    mode: body.mode,
    task,
    day: body.mode === 'month' ? Math.min(dayNumber, 7) : dayNumber,
    history: { caught: list(h.caught), parked: list(h.parked), ignored: list(h.ignored), lost: h.lost === true },
  };
}
