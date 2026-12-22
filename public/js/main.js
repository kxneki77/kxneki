// Screens, input, the clock and the modes. The rules live in sim.js, the picture in view.js.
import { createDay, DT, target } from './sim.js';
import { createView } from './view.js';
import { BUILT_IN, clean, askDay, askToday } from './sets.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id);
const REAL = 4;
const FIRST_WAIT = 6000, NEXT_WAIT = 13000, LATE = 14000;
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
    if (!e.repeat) press(e.key);
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'r') && !e.repeat && e.target.tagName !== 'BUTTON' && primary && performance.now() - shownAt > 250) {
    e.preventDefault(); primary();
  }
});
addEventListener('keyup', (e) => release(e.key));
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

const setTouch = () => { if (!view.touch) { view.touch = true; document.body.classList.add('touch'); chrome(); } };
if (matchMedia('(pointer: coarse)').matches) setTouch();
addEventListener('pointerdown', (e) => { sound.unlock(); if (e.pointerType === 'touch') setTouch(); }, true);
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
const SOUND_FOR = { caught: 'caught', park: 'park', split: 'park', full: 'jarFull', cold: 'cold', gold: 'gold', push: 'push', tell: 'wave', win: 'win', lose: 'lose', nothing: 'tap', line: 'tap' };

function tick() {
  const s = G.sim;
  if (s.over) {
    if (++G.overTicks === 55) endDay();
    return;
  }
  s.step(readInput());
  for (const e of s.events) {
    view.onEvent(e, s);
    if (SOUND_FOR[e.type]) sound.play(SOUND_FOR[e.type]);
    if (e.type === 'caught') hold = 0.06;
    if (e.type === 'park') hold = 0.04;
    if (e.type === 'boss') sound.music?.('neki');
    if (e.type === 'park' || e.type === 'split') learn('x');
  }
  s.events.length = 0;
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

/* ---------- teaching: each control is shown the first time it is useful ---------- */
let teachClock = 0;
// Slow motion is a moment, not a state: one spell for each control in a day. Once begun it runs
// out by the clock, whatever the player does; the prompt stays after it.
const SPELL = 2.3;
let spells = {};
function slowed(what, rate) { spells[what] ??= 0; return spells[what] < SPELL ? rate : 1; }
function learn(what) { if (!learned[what]) { learned[what] = true; store.set('learned', learned); teachClock = 0; } }
function teach(dt) {
  const s = G.sim, t = view.touch;
  let prompt = null, want = 1, pad = '';
  for (const k in spells) spells[k] += dt;
  if (!s.over && G.day === 1) {
    const near = target(s), off = s.x - 200;
    if (!learned.steer && (held.left || held.right || held.drag) && Math.abs(off) < 30) { teachClock += dt; if (teachClock > 0.25) learn('steer'); }
    if ((!learned.x || (s.touching && !s.usedX)) && s.time > 1.3 && near && s.jar.length < 3) {
      prompt = { key: 'X', text: 'Park it' }; pad = 'x';
      want = slowed('x', 0.12);
    } else if (learned.x && !learned.k && (s.y > 420 || Math.abs(s.px) > 40)) {
      prompt = { key: 'K', text: 'Hold to push' }; pad = 'k';
      if (s.pushing) { teachClock += dt; if (teachClock > 0.7) learn('k'); } else want = slowed('k', 0.3);
    } else if (!learned.steer && Math.abs(s.px) > 12 && Math.abs(off) > 8) {
      prompt = { key: t ? '' : off > 0 ? '←' : '→', text: t ? 'Drag to steer back' : 'Steer back' };
    } else if (!learned.cat && s.boss.on) {
      prompt = { key: 'K', text: 'Go while the paw is up' }; pad = 'k';
      teachClock += dt; if (teachClock > 5) learn('cat');
    }
  }
  view.prompt = prompt;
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
  G.days = 0; G.score = 0; G.next = null; G.retry = null; G.late = null;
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
  G.sim = createDay({ set, day });
  if (!frozen) letGo();
  acc = 0; slow = 1; hold = 0; teachClock = 0; spells = {}; strideMark = 0; parkNow = false;
  view.reset(G.sim);
  const [, effect] = PLACES[set.place];
  view.banner = { title: set.door, text: effect ? `${effect}.` : '' };
  view.bet = bet(set, day);
  view.day = day; view.days = G.days; view.score = G.score;
  render();
  if (frozen) paint(0);
}

async function nextDay() {
  const ticket = G.ticket, day = G.day + 1;
  if (!G.next) return;
  if (!G.next.set) showLoading();
  const set = await G.next.promise;
  if (ticket === G.ticket) play(set, day);
}
function again() {
  G.ticket++;
  const same = (G.mode === 'yours' && G.retry) || G.late || (G.mode === 'yours' ? G.first : G.set);
  const day = G.mode === 'month' ? G.day : 1;
  G.days = 0; G.score = 0; G.next = null; G.retry = null; G.late = null;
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
  if (won) G.days++;
  if (G.mode === 'yours') {
    if (won) {
      const next = { set: null }, day = G.day + 1;
      next.promise = ask('yours', G.task, day, history, NEXT_WAIT).then((set) => {
        next.set = set || savedDay('yours', G.task, day);
        // without the AI, say only what really happened
        if (!set) next.set.read = history.caught[0] ? `“${history.caught[0].name}” held you for ${(history.caught[0].ms / 1000).toFixed(1)} seconds.` : 'Nothing caught you. The cat is annoyed.';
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
  if (on) tag.textContent = !madeByAI(G.set) ? 'built-in set' : G.set.source === 'live' ? `live AI${G.set.model ? ` · ${G.set.model}` : ''}` : 'saved AI';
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
    el('p', 'lead', 'Walk to the thing you keep avoiding. New ideas will try to drag you off the path.'),
    el('div', 'field', label, input),
    chips,
    button('big', 'Start walking', go, best ? `Your best: ${plural(best, 'day')}` : ''),
    el('div', 'row',
      button('plain', 'Today', () => start('today'), streak ? `${plural(streak, 'day')} in a row` : 'One day, everyone'),
      button('plain', 'My month', () => { G.screen = 'month'; render(); }, done ? `${done} of 7 done` : '7 real days')),
  );
}

function loadingCard() {
  const what = G.mode === 'today' ? 'today\'s ideas' : `better things to do than “${lower(G.task)}”`;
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
      b.replaceChildren(d, el('span', '', ok ? 'You kept walking' : 'I switched'), el('span', '', ok ? 'Again' : 'Play'));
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
const fallsFor = () => most(G.sim.history().caught, (i) => i.ms + 300);
function fileBlock() {
  const { caught, ignored } = G.sim.history(), fall = fallsFor();
  const past = most(ignored.filter((i) => !caught.some((k) => k.theme === i.theme)), () => 1);
  const row = (name, what) => el('p', '', el('span', '', name), ' ', el('b', '', what));
  const next = row(`So on day ${G.day + 1},`, `3 of 7 ideas are about ${THEME[fall] || ''}`);
  next.id = 'next-count'; next.style.visibility = 'hidden'; // its room is kept, so the button stays put
  return el('div', 'file', row('You fall for', THEME[fall] || 'nothing, today'), past ? row('You walk past', THEME[past]) : null, fall ? next : null);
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

function daysChart() {
  const top = Math.max(REAL, G.days, 1);
  const row = (name, n) => { const bar = el('i'); bar.style.width = `${(n / top) * 100}%`; return el('div', '', name, bar, String(n)); };
  return el('div', 'days', row('You', G.days), row('Chaital', REAL));
}

function shareText() {
  const s = G.sim, won = s.over === 'won', url = location.origin;
  const thing = s.by ? ` I started “${s.by.name}” instead.` : '';
  if (G.mode === 'today') return `kxneki, ${G.set.date || today()}: ${won ? `I reached the door with ${s.score} points.` : `I did not reach the door.${thing}`} Streak: ${plural(streakNow(), 'day')}. ${url}`;
  if (G.mode === 'month') return `kxneki, ${STAGES[G.day - 1]}: ${won ? 'a new idea won on the real day. This time I kept walking.' : `same as the real day.${thing}`} ${url}`;
  return `I lasted ${plural(G.days, 'day')} on “${lower(G.task)}”.${won ? '' : thing} The real number to beat is ${REAL}. ${url}`;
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

function endCard() {
  const s = G.sim, won = s.over === 'won', by = s.by && s.by.name, { cold, gold } = s.stats;
  const extras = el('div', 'row', button('plain', 'Share', copyShare), G.mode === 'month' ? button('plain', 'All days', () => { G.screen = 'month'; render(); }) : button('plain', 'Menu', showTitle));
  const task = lower(G.task);
  const lostLine = by ? `You didn't ${task}. You started “${by}”.` : `You didn't ${task}. The sun went down first.`;
  const lostToday = G.set.task ? lostLine : `The door stayed shut. ${by ? `You started “${by}”.` : 'The sun went down first.'}`;
  const why = s.over === 'sunset' ? 'You ran out of day before the door.' : 'It held on until your focus was gone.';
  const parked = cold + gold ? `${plural(cold, 'parked idea')} went cold` : 'nothing parked';
  const points = (n, note) => el('p', 'points', el('b', '', String(n)), el('span', '', note));

  if (G.mode === 'yours' && won) {
    primary = nextDay;
    card(el('h2', 'huge', `Day ${G.day} done`), readBlock(), fileBlock(), points(G.score, `points, ${parked}`), button('big', `Walk day ${G.day + 1}`, nextDay));
    if (G.next.set) showRead(G.next.set);
    return;
  }
  if (G.mode === 'month') {
    const last = G.day === 7, next = () => start('month', { day: G.day + 1 });
    primary = won ? (last ? showTitle : next) : again;
    card(
      el('h2', won ? 'huge' : '', won ? (last ? 'All seven days' : 'You kept walking') : lostLine),
      el('p', 'read', won ? `On ${STAGES[G.day - 1]} 2026, a new idea beat me. It did not beat you.` : `Same as me on ${STAGES[G.day - 1]}. ${why}`),
      el('p', 'soft', madeByAI(G.set) ? 'The date is real. The ideas are made up by AI.' : 'The date is real.'),
      button('big', won ? (last ? 'Now walk your own' : `Go to ${STAGES[G.day]}`) : 'Try this day again', primary), extras);
    return;
  }
  primary = again;
  if (G.mode === 'today') {
    const t = store.get('today', {});
    card(
      el('h2', won ? 'huge' : '', won ? 'Today is done' : lostToday),
      points(s.score, `points, best today ${t.top}`),
      el('p', 'read', `${plural(t.streak, 'day')} in a row`, el('small', '', 'A new door opens at midnight, India time.')),
      button('big', 'Walk it again', again), extras);
    return;
  }
  const beat = G.days > REAL ? 'You beat my real number.' : G.days === REAL ? 'Exactly my real number.' : `My real number is ${REAL}.`;
  const changed = el('p', 'soft changed', 'The cat has changed the road for you.');
  changed.id = 'changed'; changed.style.visibility = G.retry?.after ? '' : 'hidden';
  card(el('h2', '', lostLine), el('p', 'read', `You lasted ${plural(G.days, 'day')}. ${beat}`), daysChart(), changed, button('big', 'Start again', again), extras);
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
      score: G.score + (playing() ? s.score : 0), over: on ? s.over : null, by: on && s.by ? s.by.name : null,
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
