// The rules of one day. No drawing, no clock, no network: the same set and the
// same inputs always give the same run. Units: world width 400, y grows forward.
export const DT = 1 / 60;
export const RULES = {
  length: 1900, centre: 200, dayTime: 36, walk: 58, offPath: 0.4, steer: 170,
  daySlip: 2, dayMin: 27,
  half: 112, halfStep: 4, halfMin: 84,
  focus: 100, refill: 8, drain: 32, drainDay: 2, drainMax: 35, drainOne: 20, drainFirst: 8, gentle: 10, stuck: 0.4,
  pullRange: 170, pullForce: 26, pullCap: 150, rampTo: 1.8, dayGrowth: 0.08,
  kSpeed: 1.8, kPull: 0.5, kCost: 17, kFloor: 5,
  parkRange: 130, parkEvery: 0.5, jar: 3, cool: 14, coolRate: 1.6,
  bossFrom: 0.8, catReach: 50, catDrain: 9, catDay: 14, playerR: 10,
  pullDay: 2.1, pullStep: 0.8, catDayOne: 3.4, catStep: 0.2, catLate: 27, catEase: 0.5,
  cold: 50, gold: 300, win: 500, perSecond: 10,
  // momentum: each clean park in a row makes you faster and every point worth more, until something gets hold of you
  parked: 100, paw: 200, close: 2, closeGap: 24, passed: 25, multMax: 5, stride: 0.08, slipMs: 250,
  // small steps: a trail of stones that runs close to the ideas, worth a little each
  // rain: your feet slide, so nothing pulls quite as hard
  wetGrip: 5, wetPull: 0.88,
  stepGap: 58, stepReach: 24, stepPoint: 10, stepFocus: 0.6, stepLean: 58,
};
const R = RULES;

export function seeded(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// [paw down for, paw waiting for], repeated
const RHYTHM = {
  steady: [[0.9, 1.2]],
  double: [[0.45, 0.35], [0.45, 1.3]],
  stutter: [[0.3, 0.3], [0.7, 0.9], [0.45, 1.3]],
};

export function createDay({ set, day = 1 }) {
  const rand = seeded(JSON.stringify([set.door, set.ideas, day]));
  const stairs = set.place === 'stairs';
  const half = Math.max(R.halfMin, R.half - R.halfStep * (day - 1));
  const s = {
    set, day, place: set.place, length: R.length, half,
    total: Math.max(R.dayMin, R.dayTime - R.daySlip * (day - 1)) + (stairs ? 5 : 0), time: 0,
    walk: R.walk * (stairs ? 0.97 : 1),
    x: R.centre, y: 0, vx: 0, vy: 0, px: 0, py: 0, // px,py: how hard you are being dragged
    focus: R.focus, onPath: true, usedX: false, held: 0, pushing: false, winded: false, touching: null,
    ideas: [], jar: [], parkWait: 0, score: 0, streak: 0, bestStreak: 0, mult: 1, over: null, by: null,
    boss: { ...set.boss, on: false, x: R.centre, y: R.length - 40, side: 1, spot: 0, beat: 0, wave: 0, tell: 0, line: '', t: 0, heldMs: 0, passed: -1 },
    stats: { cold: 0, gold: 0, parked: 0, close: 0, steps: 0, paws: 0 },
    events: [],
  };
  const ys = set.ideas.map((i) => i.at * R.length);
  const sides = set.ideas.map((i) => (i.side === 'left' ? -1 : 1));
  if (set.place === 'market') {
    for (let i = 1; i + 1 < ys.length; i += 2) {
      ys[i] = ys[i + 1] = (ys[i] + ys[i + 1]) / 2;
      sides[i + 1] = -sides[i];
    }
  }
  set.ideas.forEach((idea, i) => {
    // the first thing a newcomer meets stands still, whatever the set asks for
    const calm = day === 1 && i === 0 ? { ...idea, move: 'wait' } : idea;
    s.ideas.push(makeIdea(calm, {
      id: i, x: R.centre + sides[i] * (66 + rand() * 40), y: ys[i], dir: sides[i], phase: rand() * 6.28,
    }));
  });
  // a set says which ideas are strong, the day says how strong strong is: one set is never far harder than another
  const mean = s.ideas.reduce((a, i) => a + i.pull, 0) / s.ideas.length, base = R.pullDay + R.pullStep * Math.min(6, day - 1);
  for (const i of s.ideas) i.grip = base + clamp(i.pull - mean, -1.5, 1.5) * 0.6;
  s.boss.grip = R.catDayOne + R.catStep * Math.min(6, day - 1) - (day > 2 ? R.catEase : 0) + clamp(set.boss.pull - 4, -1, 1) * 0.2;
  s.steps = layTrail(s, rand);
  s.nextId = s.ideas.length;
  s.step = (input) => step(s, input);
  s.settle = () => { while (s.jar.length) openJar(s, 0); };
  s.history = () => history(s);
  return s;
}

// the trail swings towards every idea, just out of its reach, and leans away from each of the cat's seats
function layTrail(s, rand) {
  const steps = [], wide = s.half - 26, swing = rand() * 6.28;
  const cat = R.length * R.bossFrom, seat = (R.length - cat) / 3;
  for (let y = 150; y < R.length - 50; y += R.stepGap) {
    if (y > cat - 30) { steps.push({ x: R.centre + (Math.floor(Math.max(0, y - cat) / seat) % 2 ? 1 : -1) * 28, y, got: false }); continue; }
    let x = Math.sin(y / 170 + swing) * 26;
    for (const i of s.ideas) x += Math.sign(i.homeX - R.centre) * R.stepLean * Math.max(0, 1 - Math.abs(i.homeY - y) / 105);
    steps.push({ x: R.centre + clamp(x, -wide, wide), y, got: false });
  }
  return steps;
}

function makeIdea(src, at) {
  return {
    name: src.name, pitch: src.pitch, theme: src.theme, move: src.move, shape: src.shape,
    pull: src.pull, size: src.size, worth: !!src.worth, child: false,
    r: 12 + src.size * 5, homeX: at.x, homeY: at.y, state: 'waiting', awake: 0,
    reveal: src.move === 'sneak' ? 0 : 1, touchMs: 0, touching: false, force: 0, seen: false,
    ang: 0, rad: 0, ...at,
  };
}

const live = (i) => i.state === 'waiting' || i.state === 'awake';

function moveIdea(s, i) {
  const dx = s.x - i.x, dy = s.y - i.y, d = Math.hypot(dx, dy) || 1;
  const wakeAt = i.move === 'sneak' ? 110 : i.move === 'orbit' ? 170 : 240;
  if (i.state === 'waiting' && d < wakeAt) {
    i.state = 'awake';
    i.ang = Math.atan2(i.y - s.y, i.x - s.x);
    i.rad = d;
    if (i.move === 'sneak') s.events.push({ type: 'sneak', idea: i });
  }
  if (i.state !== 'awake') return;
  i.awake += DT;
  const passed = s.y - i.y;
  if (i.move === 'chase' || i.move === 'sneak') {
    let v = passed > 120 ? 0 : 26 + i.pull * 3;
    if (i.move === 'sneak') { i.reveal = Math.min(1, i.reveal + DT * 4); if (i.awake < 1) v = 85; }
    const step = Math.min(v * DT, Math.max(0, d - i.r - 4));
    i.x += (dx / d) * step; i.y += (dy / d) * step;
  } else if (i.move === 'orbit') {
    if (i.awake < 8 || i.touching) {
      i.ang += 1.5 * i.dir * DT;
      i.rad = Math.max(i.r + 6, i.rad - 14 * DT);
      i.x += (s.x + Math.cos(i.ang) * i.rad - i.x) * 0.14;
      i.y += (s.y + Math.sin(i.ang) * i.rad - i.y) * 0.14;
    } else { i.x += i.dir * 90 * DT; if (Math.abs(i.x - 200) > 320) i.state = 'gone'; }
  } else if (i.move === 'zigzag') {
    const amp = Math.abs(i.homeX - R.centre);
    i.x = R.centre + i.dir * Math.cos(i.awake * 1.5) * amp;
    i.y = i.homeY + Math.sin(i.awake * 3) * 12;
  }
}

function pulls(s) {
  const ramp = (1 + (R.rampTo - 1) * clamp(s.y / s.length, 0, 1)) * (1 + R.dayGrowth * Math.min(8, s.day - 1))
    * (s.place === 'stairs' ? 0.85 : s.place === 'rain' ? R.wetPull : 1); // narrow and slow is hard enough, and so is wet
  let fx = 0, fy = 0, touch = null;
  for (const i of s.ideas) {
    i.force = 0;
    const was = i.touching;
    i.touching = false;
    if (!live(i)) continue;
    const dx = i.x - s.x, dy = i.y - s.y, d = Math.hypot(dx, dy) || 1;
    if (d < R.pullRange) {
      i.seen = true;
      const f = R.pullForce * i.grip * (0.25 + 0.75 * (1 - d / R.pullRange)) * ramp * (0.35 + 0.65 * i.reveal);
      // the force fades out at arm's length, so you are held beside it and can still see it
      const near = clamp((d - i.r) / 14, 0, 1);
      i.force = f;
      fx += (dx / d) * f * near; fy += (dy / d) * f * near;
    }
    if (d < i.r + R.playerR) {
      i.touching = true;
      i.touchMs += DT * 1000;
      if (!touch || i.pull > touch.pull) touch = i;
      if (!was) { i.hold = 0; s.events.push({ type: 'caught', idea: i }); }
      i.hold += DT * 1000;
      if (i.hold > R.slipMs && s.streak) { s.events.push({ type: 'slip', lost: s.streak, idea: i }); setStreak(s, 0); }
    } else if (was) s.events.push({ type: 'free', idea: i });
  }
  return { fx, fy, touch };
}

function setStreak(s, n) {
  s.streak = n;
  s.bestStreak = Math.max(s.bestStreak, n);
  s.mult = Math.min(R.multMax, 1 + n);
}
function earn(s, points) { const n = points * s.mult; s.score += n; return n; }

function stepBoss(s) {
  const b = s.boss;
  if (!b.on) {
    if (s.y < s.length * R.bossFrom) return;
    b.on = true; b.t = 0; b.spot = -1;
    s.events.push({ type: 'boss' });
  }
  // the cat has three seats, each one closer to the door, on alternating sides
  const zone = s.length * (1 - R.bossFrom);
  const spot = clamp(Math.floor((s.y - s.length * R.bossFrom) / (zone / 3)), 0, 2);
  if (spot > b.spot) {
    b.spot = spot;
    b.side = spot % 2 ? -1 : 1;
    b.x = R.centre + b.side * (s.half - 14);
    b.y = s.length * R.bossFrom + (zone / 3) * (spot + 1) - 20;
    b.line = b.lines[spot];
    b.t = -0.7; b.heldMs = 0;
    s.events.push({ type: 'line', text: b.line });
  }
  b.t += DT;
  const seq = RHYTHM[b.rhythm] || RHYTHM.steady;
  const loop = seq.reduce((a, [on, off]) => a + on + off, 0);
  let t = b.t < 0 ? b.t : b.t % loop, on = false, next = b.t < 0 ? -b.t : 0;
  if (t >= 0) {
    for (const [up, off] of seq) {
      if (t < up) { on = true; break; }
      if (t < up + off) { next = up + off - t; break; }
      t -= up + off;
    }
  }
  const was = b.wave > 0, told = b.tell > 0;
  b.wave = on ? 1 : 0;
  b.tell = on ? 0 : clamp(1 - next / 0.35, 0, 1);
  if (b.tell > 0 && !told) s.events.push({ type: 'tell' });
  if (on && !was) { b.beat++; s.events.push({ type: 'wave' }); }
}

function openJar(s, n) {
  const [c] = s.jar.splice(n, 1);
  if (c.worth) {
    s.focus = R.focus; const points = earn(s, R.gold); s.stats.gold++;
    s.events.push({ type: 'gold', idea: c, slot: n, points });
  } else {
    const points = earn(s, R.cold); s.stats.cold++;
    s.events.push({ type: 'cold', idea: c, slot: n, points });
  }
}

export function target(s) {
  let best = null, bd = R.parkRange;
  for (const i of s.ideas) {
    if (!live(i)) continue;
    const d = Math.hypot(i.x - s.x, i.y - s.y);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function park(s) {
  if (s.parkWait > 0) return;
  const i = target(s);
  if (!i) { s.events.push({ type: 'nothing', boss: s.boss.on }); return; }
  if (s.jar.length >= R.jar) { s.parkWait = 0.25; s.events.push({ type: 'full' }); return; }
  s.parkWait = R.parkEvery;
  s.usedX = true;
  if (i.move === 'split' && !i.child) {
    i.state = 'parked';
    for (const dir of [-1, 1]) {
      const kid = makeIdea({ ...i, worth: i.worth && dir > 0, pull: Math.max(1, i.pull - 1), size: Math.max(1, i.size - 1), move: 'wait' },
        { id: s.nextId++, x: i.x + dir * 34, y: i.y + 22, dir, phase: i.phase });
      kid.child = true; kid.grip = i.grip * 0.7;
      s.ideas.push(kid);
    }
    s.events.push({ type: 'split', idea: i });
    return;
  }
  // waiting until it almost has you is worth double, but only if it never got hold
  const clean = !(i.touching && i.hold > R.slipMs), close = clean && Math.hypot(i.x - s.x, i.y - s.y) < i.r + R.playerR + R.closeGap;
  i.state = 'parked'; i.touching = false;
  s.stats.parked++;
  if (close) s.stats.close++;
  // one that already had you still pays, and gets you going again, but only a clean one builds on a streak
  let points;
  if (clean) { setStreak(s, s.streak + 1); points = earn(s, R.parked * (close ? R.close : 1)); }
  else { points = R.parked; s.score += points; setStreak(s, Math.max(1, s.streak)); }
  s.jar.push({ name: i.name, theme: i.theme, shape: i.shape, worth: i.worth, left: R.cool, x: i.x, y: i.y });
  s.events.push({ type: 'park', idea: i, slot: s.jar.length - 1, points, mult: s.mult, close, clean });
}

function step(s, input) {
  if (s.over) return;
  s.time += DT;
  s.parkWait = Math.max(0, s.parkWait - DT);
  if (input.x) park(s);
  for (const i of s.ideas) moveIdea(s, i);
  stepBoss(s);

  const { fx, fy, touch } = pulls(s);
  s.touching = touch;
  s.onPath = Math.abs(s.x - R.centre) <= s.half;
  if (!input.k) s.winded = false;
  if (s.focus <= R.kFloor) s.winded = true;
  const push = !!input.k && !s.winded;
  if (push && !s.pushing) s.events.push({ type: 'push' });
  s.pushing = push;

  let dragX = fx, dragY = fy * 0.4;
  const b = s.boss;
  if (b.on && b.wave) dragX += b.side * (60 + 24 * b.grip);
  dragX = clamp(dragX, -R.pullCap, R.pullCap);
  dragY = clamp(dragY, -26, 14);
  if (push) { dragX *= R.kPull; dragY *= R.kPull; }
  s.px = dragX; s.py = dragY;

  const want = clamp(input.steer || 0, -1, 1) * R.steer;
  const grip = s.place === 'rain' ? R.wetGrip : 11;
  s.vx += (want - s.vx) * Math.min(1, grip * DT);
  s.x = clamp(s.x + (s.vx + dragX) * DT, 22, 378);

  // under the paw the cat itself has hold of you
  // (on day 1 its first seat only drags, and after that it drains slowly)
  const inPaw = !touch && b.on && !!b.wave && (s.day > 1 || b.spot > 0) && Math.abs(s.x - b.x) < R.catReach, drain = s.day === 1 ? R.drainOne : Math.min(R.drainMax, R.drain + R.drainDay * (s.day - 2));
  b.holds = inPaw;
  let v = s.walk * (1 + R.stride * (s.mult - 1)) * (s.onPath ? 1 : R.offPath) * (push ? R.kSpeed : 1);
  if (touch) v *= push ? 0.8 : R.stuck; // it has hold of you
  if (b.on && b.wave) v *= push ? 0.75 : 0.45;
  s.vy = Math.max(v * 0.35, v + dragY);
  s.y = Math.min(s.length, s.y + s.vy * DT);

  // the cat: held, and your streak goes; past a seat with no paw on you, and it pays like nothing else on the road
  if (inPaw) {
    b.heldMs += DT * 1000;
    if (b.heldMs > R.slipMs && s.streak) { s.events.push({ type: 'slip', lost: s.streak, idea: null, cat: true }); setStreak(s, 0); }
  }
  if (b.on && b.spot > b.passed && s.y >= b.y) {
    b.passed = b.spot;
    if (b.heldMs <= R.slipMs) { s.stats.paws++; setStreak(s, s.streak + 1); s.events.push({ type: 'paw', seat: b.spot, points: earn(s, R.paw), mult: s.mult }); }
  }

  // on day 1 an idea is gentle until you have used X once, but it tightens if you never do
  if (touch) {
    s.held += DT;
    s.focus -= (s.day === 1 && !s.usedX ? Math.min(drain, R.drainFirst + Math.max(0, s.held - R.gentle) * 6) : drain) * DT;
  } else if (inPaw) s.focus -= Math.min(drain, s.day > 2 ? R.catLate : R.catDrain + R.catDay * (s.day - 1)) * DT;
  if (push) s.focus = Math.max(Math.min(s.focus, R.kFloor), s.focus - R.kCost * DT);
  else if (!touch && !inPaw && s.onPath && !(b.on && b.wave)) s.focus += R.refill * DT;
  s.focus = clamp(s.focus, 0, R.focus);

  if (!touch) for (const p of s.steps) {
    if (p.got || Math.abs(p.y - s.y) > R.stepReach || Math.hypot(p.x - s.x, p.y - s.y) > R.stepReach) continue;
    p.got = true; s.stats.steps++;
    s.focus = Math.min(R.focus, s.focus + R.stepFocus);
    s.events.push({ type: 'step', x: p.x, y: p.y, points: earn(s, R.stepPoint), n: s.stats.steps });
  }

  for (let n = s.jar.length - 1; n >= 0; n--) {
    s.jar[n].left -= DT * R.coolRate;
    if (s.jar[n].left <= 0) openJar(s, n);
  }
  for (const i of s.ideas) {
    if (!live(i)) continue;
    if (!i.passed && i.seen && i.touchMs === 0 && i.y < s.y - 45) { i.passed = true; s.events.push({ type: 'pass', idea: i, points: earn(s, R.passed) }); }
    if (i.y < s.y - 260) i.state = 'gone';
  }

  if (s.focus <= 0 && (touch || inPaw)) { s.over = 'switched'; s.by = touch || { name: b.name }; s.events.push({ type: 'lose' }); }
  else if (s.y >= s.length && Math.abs(s.x - R.centre) < 40) {
    s.over = 'won';
    s.score += R.win + Math.floor(s.total - s.time) * R.perSecond;
    s.settle();
    s.events.push({ type: 'win' });
  } else if (s.time >= s.total) {
    s.over = 'sunset';
    s.by = s.ideas.filter((i) => i.touchMs > 300).sort((a, c) => c.touchMs - a.touchMs)[0] || null;
    s.events.push({ type: 'lose' });
  }
}

function history(s) {
  const row = (i) => ({ name: i.name, theme: i.theme, move: i.move });
  const main = s.ideas.filter((i) => !i.child);
  const caught = s.ideas.filter((i) => i.touchMs > 150).sort((a, b) => b.touchMs - a.touchMs);
  return {
    caught: caught.slice(0, 8).map((i) => ({ ...row(i), ms: Math.round(i.touchMs) })),
    parked: main.filter((i) => i.state === 'parked').slice(0, 8).map(row),
    ignored: main.filter((i) => i.state !== 'parked' && i.seen && i.touchMs <= 150).slice(0, 8).map(row),
    lost: s.over !== 'won',
  };
}
