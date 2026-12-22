// Screens, input, the clock and the modes. The rules live in sim.js, the picture in view.js.
import { createDay, DT, RULES, target } from './sim.js';
import { createView } from './view.js';
import { BUILT_IN, clean, askDay, askToday } from './sets.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id);
const FIRST_WAIT = 6000, NEXT_WAIT = 13000, LATE = 14000, PATIENCE = 4000;
const STAGES = ['27 Sep', '6 Oct', '11 Oct', '12 Oct', '13 Oct', '17 Oct', '23 Oct'];
const MONTH_TASK = 'Talk to a customer';
const EXAMPLES = ['Email my professor', 'Call the dentist', 'Write my essay'];
const PLACES = {
  lane: ['The lane', ''],
  market: ['The market', 'Ideas come in pairs'],
  rain: ['The rain', 'Your feet slide'],
  night: ['The night', 'You only see as far as your lantern'],
  stairs: ['The stairs', 'A slow climb, but a longer day'],
};

const store = {
  get(key, alt) { try { return JSON.parse(localStorage.getItem(`kx.${key}`)) ?? alt; } catch { return alt; } },
  set(key, value) { try { localStorage.setItem(`kx.${key}`, JSON.stringify(value)); } catch { /* private window */ } },
};

const view = createView($('game'));
const G = { screen: 'title', mode: null, task: '', day: 1, set: null, sim: null, days: 0, score: 0, overTicks: 0, ticket: 0, next: null, retry: null };
const demo = createDay({ set: BUILT_IN, day: 1 });
let frozen = false, slow = 1, hold = 0, acc = 0, last = 0, strideMark = 0, foot = false, primary = null, shownAt = 0;
const learned = store.get('learned', {});
if (learned.x) learned.steer = true; // whoever has parked an idea has steered to it
let muted = store.get('muted', false);

/* ---------- input: keys, buttons and the test hook all go through press and release ---------- */
const held = { left: false, right: false, k: false, drag: 0 };
let parkNow = false;
const KEYS = { arrowleft: 'left', a: 'left', left: 'left', arrowright: 'right', d: 'right', right: 'right', k: 'k', x: 'x' };
const playing = () => G.screen === 'play';

function press(key) {
  const k = KEYS[String(key).toLowerCase()];
  if (!k) return;
  if (k === 'x') { if (playing()) parkNow = true; $('pad-x').classList.add('down'); return; }
  held[k] = true;
  if (k === 'k') $('pad-k').classList.add('down');
}
function release(key) {
  const k = KEYS[String(key).toLowerCase()];
  if (!k) return;
  if (k === 'x' || k === 'k') $(`pad-${k}`).classList.remove('down');
  if (k !== 'x') held[k] = false;
}
function letGo() { ['left', 'right', 'k', 'x'].forEach(release); held.drag = 0; parkNow = false; }
function readInput() {
  const input = { steer: held.drag || (held.right ? 1 : 0) - (held.left ? 1 : 0), k: held.k, x: parkNow };
  parkNow = false;
  return input;
}

addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.target.tagName === 'INPUT') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape' && G.screen !== 'title') return showTitle();
  if (playing()) {
    if (KEYS[e.key.toLowerCase()] || e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
    // a key held down through a restart counts again; only X needs a fresh press
    if (!e.repeat || KEYS[e.key.toLowerCase()] !== 'x') press(e.key);
    return;
  }
  // on an end card the playing keys go again too; the short wait is for a key still going down as it lands
  const key = e.key.toLowerCase(), go = G.screen === 'end' && ['k', 'x', 'r'].includes(key);
  if ((go || ((key === 'enter' || key === ' ') && e.target.tagName !== 'BUTTON')) && !e.repeat && primary && performance.now() - shownAt > (G.screen === 'end' && G.sim.over === 'won' ? 1000 : 350)) {
    e.preventDefault(); primary();
  }
});
addEventListener('keyup', (e) => release(e.key));
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

const setTouch = () => { if (!view.touch) { view.touch = true; document.body.classList.add('touch'); chrome(); } };
if (matchMedia('(pointer: coarse)').matches) setTouch();
addEventListener('pointerdown', (e) => { sound.unlock(); if (e.pointerType === 'touch') setTouch(); }, true);
addEventListener('pointerup', () => sound.unlock(), true); // sound comes back after a call or a locked screen
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
for (const type of ['touchmove', 'gesturestart', 'dblclick']) {
  document.addEventListener(type, (e) => { if (!e.target.closest('.card')) e.preventDefault(); }, { passive: false });
}

let finger = null;
const canvas = $('game');
canvas.addEventListener('pointerdown', (e) => {
  if (finger) return;
  finger = { id: e.pointerId, x: e.clientX };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* scripted pointer */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (!finger || e.pointerId !== finger.id) return;
  const d = e.clientX - finger.x;
  held.drag = Math.abs(d) < 5 ? 0 : Math.max(-1, Math.min(1, d / 38));
  // the anchor follows a long drag, so turning back is instant
  if (Math.abs(d) > 46) finger.x = e.clientX - Math.sign(d) * 46;
});
const lift = (e) => { if (finger && e.pointerId === finger.id) { finger = null; held.drag = 0; } };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
for (const key of ['x', 'k']) {
  const pad = $(`pad-${key}`);
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* scripted pointer */ } press(key); });
  for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(up, () => release(key));
}

/* ---------- the clock ---------- */
const SOUND_FOR = { caught: 'caught', park: 'park', split: 'tap', slip: 'slip', pass: 'pass', paw: 'paw', step: 'stone', full: 'jarFull', cold: 'cold', gold: 'gold', push: 'push', tell: 'wave', win: 'win', lose: 'lose', nothing: 'tap', line: 'tap' };

function tick() {
  const s = G.sim;
  if (s.over) {
    if (++G.overTicks === (s.over === 'won' ? 55 : 40)) endDay();
    return;
  }
  const input = readInput();
  if (Math.abs(input.steer) > 0.3) G.steered += DT;
  s.step(input);
  for (const e of s.events) {
    view.onEvent(e, s);
    if (e.type === 'step') {
      // stones one after another climb the scale, a gap starts it again
      G.climb = s.time - G.trodAt < 1.2 ? G.climb + 1 : 0; G.trodAt = s.time;
      if (G.steered > 0.15 && !(G.goalFor > 0)) learn('steer');
    }
    if (SOUND_FOR[e.type]) sound.play(SOUND_FOR[e.type], { streak: s.streak, close: e.close, n: G.climb });
    if (e.type === 'caught') hold = 0.06;
    if (e.type === 'park') hold = 0.04;
    if (e.type === 'boss') sound.music?.('neki');
    if (e.type === 'park' || e.type === 'split') { if (!learned.x) view.betFor = 3.5; learn('x'); }
  }
  s.events.length = 0;
  if (view.best && !G.beat && G.score + s.score > view.best) { G.beat = view.beat = true; view.cheer = 1; sound.play('best'); }
  if (s.pushing) G.pushed += DT;
  if (!s.onPath) G.off += DT;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (frozen) return;
  if (playing()) {
    teach(dt);
    if (hold > 0) hold -= dt;
    else {
      acc += dt * slow;
      while (acc >= DT && playing()) { acc -= DT; tick(); }
    }
    if (!playing()) return;
    noises();
  }
  paint(dt);
}
function paint(dt) {
  const s = shownSim();
  view.advance(s, dt, hold > 0 ? 0 : slow);
  if (view.menu === 'title') return view.drawMenu();
  view.draw(s, playing() || G.screen === 'end' ? {} : { hud: false, labels: false });
}
const shownSim = () => (G.sim && (playing() || G.screen === 'end') ? G.sim : demo);

function noises() {
  const s = G.sim;
  if (s.over) return;
  const power = Math.min(1, Math.hypot(s.px, s.py) / 130);
  if (power > 0.12) sound.play('pull', { progress: s.y / s.length, force: power });
  if (view.stride - strideMark > 24) { strideMark = view.stride; foot = !foot; sound.play('step', { alt: foot, pushing: s.pushing }); }
}

/* ---------- teaching: one thing at a time, each once: the goal, steering, X, K, and what the flame is ---------- */
let teachClock = 0;
// Slow motion is a moment, not a state: one spell for each control in a day. Once begun it runs
// out by the clock, whatever the player does; the prompt stays after it.
const SPELL = 2.3;
let spells = {};
function slowed(what, rate) { spells[what] ??= 0; return spells[what] < SPELL ? rate : 1; }
function learn(what) { if (!learned[what]) { learned[what] = true; store.set('learned', learned); teachClock = 0; } }
function teach(dt) {
  const s = G.sim;
  let prompt = null, want = 1, pad = '';
  for (const k in spells) spells[k] += dt;
  if (!s.over) {
    const near = target(s), gap = near ? Math.hypot(near.x - s.x, near.y - s.y) : 1e9;
    if (G.goalFor > 0) { G.goalFor -= dt; want = 0.4; if (G.goalFor <= 0) view.goal = ''; }
    else if (!learned.x && near && s.jar.length < 3 && (gap < 105 || s.touching)) {
      prompt = { keys: ['X'], text: 'Park it before it grabs you' }; pad = 'x'; want = slowed('x', 0.12);
    } else if (!learned.steer && G.steerFor > 0) {
      G.steerFor -= dt; want = slowed('steer', 0.6);
      prompt = { keys: ['left', 'right'], text: view.touch ? 'Drag to steer onto the stones' : 'Steer onto the stones' };
    } else if (!learned.flame && s.focus < 45) {
      prompt = { keys: [], text: 'If the flame dies, you stop' };
      if ((teachClock += dt) > 2.6) learn('flame');
    } else if (learned.x && !learned.k && !s.touching && !s.boss.holds && (G.pushFor > 0 || !(view.bet && view.betFor > 0))) {
      // straight after the first park, but never a second order while something has hold of you; the bet waits its turn
      G.pushFor -= dt;
      prompt = { keys: ['K'], text: 'Hold K to push' }; pad = 'k';
      if (s.pushing) { teachClock += dt; if (teachClock > 0.6) learn('k'); } else want = slowed('k', 0.3);
    }
  }
  view.prompt = prompt; view.key = pad === 'x';
  slow += (want - slow) * Math.min(1, dt * 14);
  $('pad-x').classList.toggle('teach', pad === 'x');
  $('pad-k').classList.toggle('teach', pad === 'k');
}

/* ---------- where a day comes from ---------- */
let savedFile = null;
fetch('data/saved.json').then((r) => (r.ok ? r.json() : null)).then((j) => { savedFile = j; }).catch(() => {});

function savedDay(mode, task, day) {
  const sets = savedFile && !savedFile.placeholder && (savedFile.sets || savedFile);
  let found = null;
  if (sets && typeof sets === 'object') {
    const all = Object.entries(sets).filter(([, v]) => v && Array.isArray(v.ideas));
    const words = task.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    let top = -1, knows = false;
    all.forEach(([key, v], n) => {
      const k = key.toLowerCase();
      if (words.some((w) => k.includes(w))) knows = true;
      const score = (k.startsWith(mode) ? 10 : 0) + words.filter((w) => k.includes(w)).length * 3 + (k.endsWith(`:${day}`) ? 2 : 0) + ((n + day) % 7) / 10;
      if (score > top) { top = score; found = v; }
    });
    // nothing in the library is about this task: use the set written to fit any task
    if (mode === 'yours' && !knows) found = sets[`${savedFile.general}:${(day - 1) % 4 + 1}`] || found;
  }
  const set = clean(found) || clean(BUILT_IN);
  set.source = 'saved';
  if (mode === 'yours') set.place = day === 1 ? 'lane' : ['market', 'rain', 'night', 'stairs'][(day - 2) % 4];
  else if (!found) set.place = Object.keys(PLACES)[(day - 1) % 5];
  return set;
}
const ask = (mode, task, day, history, ms) => askDay({ mode, task, day, history: history || { caught: [], parked: [], ignored: [], lost: false } }, ms);

/* ---------- starting ---------- */
async function start(mode, { task, set, day } = {}) {
  const ticket = ++G.ticket;
  G.mode = mode;
  G.task = (mode === 'month' ? MONTH_TASK : (task || '').trim().length > 1 ? task : (mode === 'today' ? 'the thing you are avoiding' : EXAMPLES[0])).trim().slice(0, 60);
  G.days = 0; G.score = 0; G.beat = false; G.next = null; G.retry = null; G.late = null;
  const first = mode === 'month' ? day || 1 : 1;
  if (set) return play(clean(set) || savedDay(mode, G.task, first), first);
  showLoading();
  const asked = mode === 'today' ? askToday(LATE) : ask(mode, G.task, first, null, LATE);
  const got = await Promise.race([asked, new Promise((r) => { setTimeout(r, FIRST_WAIT, null); })]);
  if (ticket !== G.ticket) return;
  // a live day that came too late is kept for the next try
  if (!got) asked.then((set) => { if (set && ticket === G.ticket) G.late = set; });
  if (got?.task && mode === 'today') G.task = got.task;
  play(got || savedDay(mode, G.task, first), first);
}

function play(set, day) {
  G.set = set; G.day = day; G.overTicks = 0; G.screen = 'play';
  // on the first walk ever the first idea waits a little further on, so the goal and steering come first
  G.sim = createDay({ set: learned.x || day > 1 ? set : later(set), day: G.mode === 'month' ? Math.min(day, 3) : day }); // any day of the month can be opened first, so none is a wall
  if (!frozen) letGo();
  G.pushed = 0; G.off = 0; G.steered = 0; G.climb = 0; G.trodAt = -9; G.steerFor = 6; G.pushFor = 7; G.goalFor = learned.goal ? 0 : 2.2;
  acc = 0; slow = 1; hold = 0; teachClock = 0; spells = {}; strideMark = 0; parkNow = false;
  view.score = G.score;
  view.reset(G.sim);
  view.goal = learned.goal ? '' : 'Reach the door before sunset.'; learn('goal');
  if (day === 1) G.was = store.get('top', 0); // the best from before this run, so nobody beats themselves
  view.best = G.mode === 'yours' ? G.was : 0;
  const [, effect] = PLACES[set.place];
  view.banner = { title: set.door, text: effect ? `${effect}.` : '' };
  view.bet = bet(set, day); view.betFor = learned.x ? 3.5 : 0;
  view.beat = G.beat; view.cheer = 0;
  view.day = day; view.days = G.days;
  render();
  if (frozen) paint(0);
}

function later(set) {
  const a = set.ideas[0].at, z = set.ideas.at(-1).at, to = Math.max(a, 0.15);
  return z - to < 0.2 ? set : { ...set, ideas: set.ideas.map((i) => ({ ...i, at: to + (i.at - a) * (z - to) / (z - a) })) };
}

async function nextDay() {
  const ticket = G.ticket, day = G.day + 1;
  if (!G.next) return;
  if (!G.next.set) showLoading();
  // someone who wants to walk on is not kept waiting for the cat
  const set = G.next.set || await Promise.race([G.next.promise, new Promise((r) => { setTimeout(() => r(savedDay('yours', G.task, day)), PATIENCE); })]);
  if (ticket === G.ticket) play(set, day);
}
function again() {
  G.ticket++;
  const same = (G.mode === 'yours' && G.retry) || G.late || (G.mode === 'yours' ? G.first : G.set);
  const day = G.mode === 'month' ? G.day : 1;
  G.days = 0; G.score = 0; G.beat = false; G.next = null; G.retry = null; G.late = null;
  if (G.mode === 'today' && same.task) G.task = same.task;
  play(same, day);
}

/* ---------- finishing ---------- */
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const dayBefore = (d) => new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);
const streakNow = () => { const t = store.get('today', {}); return t.last === today() || t.last === dayBefore(today()) ? t.streak : 0; };

function endDay() {
  const s = G.sim, won = s.over === 'won', history = s.history(), ticket = G.ticket;
  if (G.day === 1) G.first = G.set;
  G.score += s.score;
  if (G.mode === 'yours') { G.top = G.was; store.set('top', Math.max(store.get('top', 0), G.score)); }
  if (won) G.days++;
  if (G.mode === 'yours') {
    if (won) {
      const next = { set: null }, day = G.day + 1;
      next.promise = ask('yours', G.task, day, history, NEXT_WAIT).then((set) => {
        next.set = set || savedDay('yours', G.task, day);
        // without the AI, say only what really happened
        if (!set) next.set.read = history.caught[0] ? (history.caught[0].ms < 1000 ? `“${history.caught[0].name}” only brushed you. The cat is annoyed.` : `“${history.caught[0].name}” held you for ${seconds(history.caught[0].ms / 1000)}.`) : 'Nothing caught you. The cat is annoyed.';
        if (ticket === G.ticket && G.screen === 'end') showRead(next.set);
        return next.set;
      });
      G.next = next;
    } else {
      store.set('best', Math.max(store.get('best', 0), G.days));
      ask('yours', G.task, 1, history, NEXT_WAIT).then((set) => { 
        if (!set || ticket !== G.ticket || set.source !== 'live') return;
        set.place = 'lane'; set.after = history.caught.length > 0; G.retry = set;
        if (G.screen === 'end') showChanged();
      });
    }
  }
  if (G.mode === 'today') {
    const t = store.get('today', {}), date = G.set.date || today();
    if (t.last !== date) { t.streak = t.last === dayBefore(date) ? (t.streak || 0) + 1 : 1; t.last = date; t.top = 0; }
    t.best = Math.max(t.best || 0, t.streak); t.top = Math.max(t.top || 0, s.score);
    store.set('today', t);
  }
  if (G.mode === 'month' && won) store.set('month', [...new Set([...store.get('month', []), G.day])]);
  G.screen = 'end';
  render();
}

/* ---------- screens ---------- */
function el(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
}
function button(cls, text, fn, note) {
  const b = el('button', cls, text, note ? el('small', '', note) : null);
  b.type = 'button';
  b.addEventListener('click', () => { sound.unlock(); sound.play('tap'); fn(b); });
  return b;
}
const lower = (t) => (/^[A-Z][a-z]/.test(t) || /^A /.test(t) ? t[0].toLowerCase() + t.slice(1) : t).replace(/[.!?\s]+$/, '');
// the player's own words, said back to the player
const YOURS = { my: 'your', mine: 'yours', me: 'you', myself: 'yourself', i: 'you', "i'm": "you're", "i've": "you've", "i'll": "you'll", "i'd": "you'd" };
const yours = (t) => t.replace(/’/g, "'").replace(/\b(?:i'(?:m|ve|ll|d)|myself|mine|my|me|i)\b/gi, (w) => YOURS[w.toLowerCase()]);
// "You didn't email your professor." needs a doing word first; any other task is quoted as it stands
const DOING = new Set('email call write start finish send clean book pay study read fix ask tell talk go do make apply return submit file cancel renew reply answer message text phone ring visit meet see speak practise practice learn revise review prepare plan draft edit print sign fill open close sort tidy wash cook buy sell order pack move unpack exercise run walk train stretch join quit stop leave break register schedule arrange organise organize update build design code test ship launch publish post upload download check change get take give bring find look try begin complete work help apologise apologize confront thank invite wake sleep eat drink save delete mow paint repair replace install set put cut'.split(' '));
function undone(text) {
  const task = lower(text).replace(/^(?:i (?:(?:need|have|want|ought|got|am supposed) to|should|must|gotta)|(?:need|have|want) to|to)\s+/i, '');
  return DOING.has(task.split(/[^a-z]/i)[0].toLowerCase()) ? `You didn't ${yours(task)}.` : `You didn't get to “${yours(lower(text))}”.`;
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function showTitle() { G.ticket++; G.screen = 'title'; view.reset(demo); letGo(); render(); }
function showLoading() { G.screen = 'loading'; render(); }

function card(...kids) { $('screen').replaceChildren(el('section', 'card', el('div', 'in', ...kids))); shownAt = performance.now(); }

// a set written by hand, or by nobody we can name, is never called AI
const madeByAI = (set) => !!set && !['', 'none', 'handwritten', 'placeholder'].includes(set.model);
const STOCK = ['', BUILT_IN.read, 'Let us see what pulls you off the path.'];
// the cat's guess about how you will dodge the task, or, after a loss, what it saw you do
function bet(set, day) {
  if (day !== 1 || !['yours', 'today'].includes(G.mode) || !madeByAI(set) || STOCK.includes(set.read)) return null;
  return { head: set.after ? 'The cat remembers' : 'The cat\'s bet', text: set.read };
}
// saved sets get their verdict from code, and so does a live set that came without one
const readByAI = (set) => madeByAI(set) && set.source === 'live' && !STOCK.includes(set.read);

function chrome() {
  const tag = $('tag'), on = (G.screen === 'play' || G.screen === 'end') && G.set;
  tag.hidden = !on;
  if (on) tag.textContent = !madeByAI(G.set) ? 'built-in set' : G.set.source === 'live' ? `live AI${G.set.model ? ` · ${G.set.model}` : ''}` : /^claude/.test(G.set.model) ? 'saved set · words by Claude' : 'saved AI';
  $('btn-menu').hidden = G.screen === 'title';
  $('pads').hidden = !(playing() && view.touch);
  document.body.classList.toggle('playing', playing());
}

function render() {
  chrome();
  view.setMenu(playing() ? '' : G.screen === 'end' ? 'end' : 'title');
  document.body.classList.toggle('menu', !!view.menu);
  document.body.classList.toggle('ended', G.screen === 'end');
  sound.music?.(playing() ? 'road' : G.screen === 'end' ? '' : 'title');
  primary = null;
  if (playing()) { $('screen').replaceChildren(); document.activeElement?.blur?.(); return; }
  view.prompt = null; view.banner = null;
  ({ title: titleCard, loading: loadingCard, month: monthCard, end: endCard })[G.screen]();
  if (frozen) paint(0); // a new layout empties the canvas
}

function titleCard() {
  const input = el('input');
  Object.assign(input, { id: 'task', maxLength: 60, placeholder: EXAMPLES[0], autocomplete: 'off', value: store.get('task', '') });
  const go = () => { const task = input.value.trim(); store.set('task', task); input.blur(); start('yours', { task }); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sound.play('tap'); go(); } });
  const label = el('label', '', 'What are you avoiding?'); label.htmlFor = 'task';
  const chips = el('div', 'chips', ...EXAMPLES.map((t) => button('', t, () => { input.value = t; go(); })));
  const streak = streakNow(), done = store.get('month', []).length, best = store.get('best', 0);
  primary = go;
  const part = (cls, big, small) => el('span', cls, el('b', '', big), el('small', '', small));
  const name = el('h1', '', part('key', 'K', 'keep going'), part('key', 'X', 'park it'), part('', 'neki', 'the cat that waves you away'));
  name.setAttribute('aria-label', 'kxneki');
  card(
    name,
    el('p', 'lead', 'Reach the door before sunset, and park every idea that tries to grab you.'),
    el('div', 'field', label, input),
    chips,
    button('big', 'Start walking', go, best ? `Your best: ${plural(best, 'day')}` : ''),
    el('div', 'row',
      button('plain', 'Today', () => start('today'), streak ? `${plural(streak, 'day')} in a row` : 'One day, everyone'),
      button('plain', 'My month', () => { G.screen = 'month'; render(); }, done ? `${done} of 7 done` : '7 real days')),
  );
}

function loadingCard() {
  const what = G.mode === 'today' ? 'today\'s ideas' : `better things to do than “${yours(lower(G.task))}”`;
  card(el('h2', '', `The cat is inventing ${what}…`));
}

function monthCard() {
  const done = store.get('month', []);
  const nextUp = STAGES.findIndex((_, n) => !done.includes(n + 1));
  const go = (n) => start('month', { day: n });
  primary = () => go(nextUp < 0 ? 1 : nextUp + 1);
  card(
    el('h2', '', 'My real month'),
    el('p', '', 'I had to talk to a customer. Seven times in 28 days, a new idea won instead.'),
    el('p', 'soft', 'The dates are real.'),
    el('div', 'stages', ...STAGES.map((d, i) => {
      const n = i + 1, ok = done.includes(n);
      const b = button(`plain${ok ? ' done' : ''}`, '', () => go(n));
      b.replaceChildren(d, el('span', '', PLACES[savedDay('month', MONTH_TASK, n).place][0]), el('span', '', ok ? 'You kept walking' : 'Play'));
      return b;
    })),
  );
}

function readBlock() {
  return el('p', 'read', el('small', '', 'One moment'), el('span', '', 'The cat is thinking about you…'));
}
/* ---------- what the cat keeps on you: counted from the day just walked, never guessed ---------- */
const THEME = { money: 'making money', tools: 'new tools', fame: 'applause', comfort: 'the cosy way out', newness: 'shiny new things', people: 'asking someone' };
// the same sum the AI is given (tally in lib/prompt.js)
function most(items, weight) {
  const sums = {};
  for (const i of items) if (THEME[i.theme]) sums[i.theme] = (sums[i.theme] || 0) + weight(i);
  return Object.keys(sums).sort((a, b) => sums[b] - sums[a] || a.localeCompare(b))[0];
}
// a brush is not a fall, and neither is the honest small step
const honest = () => !!G.sim.by?.worth; // the small honest step is the task itself, so it is never blamed
const good = (name) => G.sim.ideas.some((i) => i.name === name && i.worth);
const fallsFor = () => most(G.sim.history().caught.filter((i) => i.ms >= 1000 && !good(i.name)), (i) => i.ms + 300);
function fileBlock() {
  const { caught, ignored } = G.sim.history(), fall = fallsFor();
  const past = most(ignored.filter((i) => !good(i.name) && !caught.some((k) => k.theme === i.theme)), () => 1);
  const row = (name, what) => el('p', '', el('span', '', name), ' ', el('b', '', what));
  const next = row(`So on day ${G.day + 1},`, `3 of 7 ideas are about ${THEME[fall] || ''}`);
  next.id = 'next-count'; next.style.visibility = 'hidden'; // its room is kept, so the button stays put
  return el('div', 'file', fall ? row('You fall for', THEME[fall]) : null, past ? row('You walk past', THEME[past]) : null, fall ? next : null);
}
// only a road built from what caught you counts as changed
function showChanged() { const p = $('changed'); if (p && G.retry?.after) p.style.visibility = ''; }

function showRead(set) {
  const fall = fallsFor(), n = set.ideas.filter((i) => i.theme === fall).length, row = $('next-count');
  if (row && madeByAI(set) && set.source === 'live' && n > 1) { row.lastChild.textContent = `${n} of ${set.ideas.length} ideas are about ${THEME[fall]}`; row.style.visibility = ''; }

  const box = document.querySelector('.read span');
  if (box) { box.textContent = set.read; box.previousSibling.textContent = readByAI(set) ? 'What the cat learned' : 'What happened'; }
  const b = document.querySelector('.card .big');
  if (b) b.textContent = `Walk day ${G.day + 1}: ${PLACES[set.place][0].toLowerCase()}`;
}

function shareText() {
  const s = G.sim, won = s.over === 'won', url = location.origin;
  const thing = s.by && s.over === 'switched' && !honest() ? ` I started “${s.by.name}” instead.` : '';
  if (G.mode === 'today') return `kxneki, ${G.set.date || today()}: ${won ? `I reached the door with ${s.score} points.` : `I did not reach the door.${thing}`} Streak: ${plural(streakNow(), 'day')}. ${url}`;
  if (G.mode === 'month') return `kxneki, ${STAGES[G.day - 1]}: ${won ? 'a new idea won on the real day. This time I kept walking.' : `same as the real day.${thing}`} ${url}`;
  return `I lasted ${plural(G.days, 'day')} on “${lower(G.task)}”.${won ? '' : thing} ${num(G.score)} points. ${url}`;
}
async function copyShare(b) {
  const text = shareText();
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = el('textarea'); t.value = text; document.body.append(t); t.select();
    try { ok = document.execCommand('copy'); } catch { /* shown below */ }
    t.remove();
  }
  b.textContent = ok ? 'Copied' : 'Could not copy';
  setTimeout(() => { b.textContent = 'Share'; }, 1600);
}

const num = (n) => Math.round(n).toLocaleString('en-US');
const seconds = (n) => { const r = Math.max(1, Math.round(n)); return `${r} second${r === 1 ? '' : 's'}`; };
function winNote(s) {
  const best = G.top && G.score > G.top ? 'New best' : G.top ? `Best ${num(G.top)}` : '';
  return [G.day > 1 ? `points today, ${num(G.score)} in all` : 'points', best].filter(Boolean).join('. ');
}
// where the points came from (the same sums as the end of step in sim.js)
function madeOf(s) {
  const door = RULES.win, time = Math.floor(s.total - s.time) * RULES.perSecond;
  return el('p', 'made', `The road ${num(s.score - door - time)}, the door ${num(door)}, daylight\u00a0left\u00a0${num(time)}`);
}
// Why this walk ended and what to do about it. Every line is read off the run.
function lesson(s) {
  if (s.over === 'sunset') {
    if (s.y >= s.length) return 'You were beside the door, not at it. Steer to the middle.';
    // an idea is named only if it is what really cost the time
    if (s.held > 3 && s.held >= G.off) return s.by && s.by.touchMs > 3000 && !honest() ? `“${s.by.name}” held you for ${seconds(s.by.touchMs / 1000)}. Park it with X.` : `Ideas held you for ${seconds(s.held)}. Park them with X.`;
    if (G.off > 2) return `You were off the path for ${seconds(G.off)}. It is slower there.`;
    if (G.pushed < 0.5) return 'Hold K to go faster.';
    return 'Park ideas in a row to go faster.';
  }
  if (!s.touching) return 'The paw put your flame out. Push with K when it lifts.';
  const ms = (s.touching.hold ?? s.touching.touchMs) / 1000;
  if (s.jar.length >= 3) return 'Your drawer was full. Steer clear until something goes cold.';
  const it = honest() ? 'An idea' : 'It';
  if (!s.usedX) return `${it} held you until your flame went out. Press X to park it.`;
  if (ms < 1 && G.pushed > 2) return 'Pushing with K burned your flame down. Push in short bursts.';
  return `${it} held you until your flame went out. Press X sooner.`;
}
// how near the door was: in steps once it stings, before that as a share of the road
function nearness(s) {
  const part = s.y / s.length;
  if (part < 0.9) return [`${Math.floor(part * 100)}%`, ' of the way to the door'];
  const n = Math.max(1, Math.ceil(Math.max(s.length - s.y, Math.abs(s.x - 200) - 40) / 10));
  return [String(n), ` step${n === 1 ? '' : 's'} from the door`];
}
function endCard() {
  const s = G.sim, won = s.over === 'won', by = s.over === 'switched' && !honest() && s.by && s.by.name;
  const end = s.over === 'switched' ? 'Your flame went out.' : 'The sun went down first.';
  const extras = el('div', 'row', button('plain', 'Share', copyShare), G.mode === 'month' ? button('plain', 'All days', () => { G.screen = 'month'; render(); }) : button('plain', 'Menu', showTitle));
  const task = undone(G.task);
  const lostLine = by ? `${task} You started “${by}”.` : `${task} ${end}`;
  const lostToday = G.set.task ? lostLine : `The door stayed shut. ${by ? `You started “${by}”.` : end}`;
  const why = lesson(s);
  const points = (n, note) => el('p', 'points', el('b', '', String(n)), el('span', '', note));

  if (G.mode === 'yours' && won) {
    primary = nextDay;
    card(el('h2', 'huge', `Day ${G.day} done`), readBlock(), fileBlock(), points(num(s.score), winNote(s)), madeOf(s), button('big', `Walk day ${G.day + 1}`, nextDay));
    if (G.next.set) showRead(G.next.set);
    return;
  }
  if (G.mode === 'month') {
    const done = store.get('month', []), last = done.length === 7, to = G.day < 7 ? G.day + 1 : Math.max(1, STAGES.findIndex((_, n) => !done.includes(n + 1)) + 1), next = () => start('month', { day: to });
    primary = won ? (last ? showTitle : next) : again;
    card(
      el('h2', won ? 'huge' : '', won ? (last ? 'All seven days' : 'You kept walking') : lostLine),
      el('p', 'read', won ? `On ${STAGES[G.day - 1]} 2026, a new idea beat me. It did not beat you.` : `Same as me on ${STAGES[G.day - 1]}. ${why}`),
      points(num(s.score), 'points'),
      el('p', 'soft', madeByAI(G.set) ? 'The date is real. The ideas are made up by AI.' : 'The date is real.'),
      button('big', won ? (last ? 'Now walk your own' : `Go to ${STAGES[to - 1]}`) : 'Try this day again', primary), extras);
    return;
  }
  primary = again;
  if (G.mode === 'today') {
    const t = store.get('today', {});
    card(
      el('h2', won ? 'huge' : '', won ? 'Today is done' : lostToday),
      points(num(s.score), t.top > s.score ? `points. Best today ${num(t.top)}` : 'points, your best today'),
      el('p', 'read', `${plural(t.streak, 'day')} in a row`, el('small', '', 'A new door opens at midnight, India time.')),
      button('big', 'Walk it again', again), extras);
    return;
  }
  const short = G.top - G.score, near = short <= Math.max(500, G.top * 0.2);
  // a best far out of reach is a wall, so then the card points at the run itself
  const best = G.top && short < 0 ? '. New best' : G.top && !short ? '. Level with your best' : G.top && near ? `. ${num(short)} short of your best` : s.bestStreak > 3 ? `. ${s.bestStreak} in a row` : s.bestStreak === 1 ? '. Three more in a row for x5' : s.bestStreak ? `. ${s.bestStreak} in a row. ${['Three', 'Two', 'One'][s.bestStreak - 1]} more for x5` : '';
  const [far, rest] = nearness(s);
  const changed = el('p', 'soft changed', 'The cat has changed the road for you.');
  changed.id = 'changed'; changed.style.visibility = G.retry?.after ? '' : 'hidden';
  card(
    el('h2', '', lostLine),
    el('p', 'far', el('b', '', far), rest),
    el('p', 'gap', `${num(G.score)} points${best}`),
    el('p', 'why', lesson(s)),
    G.days ? el('p', 'soft lasted', `You lasted ${plural(G.days, 'day')}.`) : null,
    changed, button('big', G.day > 1 ? 'Go again from day 1' : 'Go again', again), extras);
  fit();
}
// a long task on a small phone: the words and the big number give way, never the buttons
function fit() {
  const box = document.querySelector('.in'), parts = [[box.querySelector('h2'), 15], [box.querySelector('.far b'), 30]];
  for (let n = 0; n < 14 && box.scrollHeight > box.clientHeight; n++) for (const [p, least] of parts) p.style.fontSize = `${Math.max(least, parseFloat(getComputedStyle(p).fontSize) * 0.94)}px`;
}

/* ---------- page buttons and start-up ---------- */
$('btn-menu').addEventListener('click', () => { sound.play('tap'); showTitle(); });
const showSound = () => { $('btn-sound').setAttribute('aria-pressed', String(!muted)); sound.setMuted(muted); };
$('btn-sound').addEventListener('click', () => { muted = !muted; store.set('muted', muted); showSound(); sound.play('tap'); });
addEventListener('resize', () => { view.resize(); if (frozen) paint(0); });

/* ---------- test hook ---------- */
window.__kx = {
  state() {
    const s = G.sim, on = s && (playing() || G.screen === 'end');
    return {
      screen: G.screen, mode: G.mode, day: G.day, days: G.days, task: G.task,
      focus: on ? s.focus : null, timeLeft: on ? Math.max(0, s.total - s.time) : null, progress: on ? s.y / s.length : 0,
      x: on ? s.x : null, y: on ? s.y : null, onPath: on ? s.onPath : null, pull: on ? { x: s.px, y: s.py } : null,
      jar: on ? s.jar.map(({ name, worth, left }) => ({ name, worth, left })) : [],
      ideas: on ? s.ideas.map((i) => ({ name: i.name, move: i.move, pull: i.pull, x: i.x, y: i.y, state: i.state, touching: i.touching, force: i.force, worth: i.worth })) : [],
      boss: on ? { on: s.boss.on, x: s.boss.x, y: s.boss.y, wave: s.boss.wave, tell: s.boss.tell, line: s.boss.line, name: s.boss.name } : null,
      source: G.set ? G.set.source : null, model: G.set ? G.set.model : null, place: G.set ? G.set.place : null,
      score: G.score + (playing() ? s.score : 0), mult: on ? s.mult || 1 : null, streak: on ? s.streak || 0 : null, over: on ? s.over : null, by: on && s.by ? s.by.name : null,
    };
  },
  start: (mode, options) => start(mode, options),
  freeze() { frozen = true; },
  unfreeze() { frozen = false; last = performance.now(); acc = 0; },
  step(n = 1) { for (let i = 0; i < n && playing(); i++) tick(); paint(n * DT); },
  press, release,
};

showSound();
render();
requestAnimationFrame(frame);
