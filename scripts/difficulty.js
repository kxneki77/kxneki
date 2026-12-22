// How hard is each day for a person? Robot players with human reaction time and human mistakes play seeded days.
// node scripts/difficulty.js [games per day type] [rules as JSON, to try numbers]
import { createDay, RULES, seeded, target } from '../public/js/sim.js';
import { BUILT_IN, clean } from '../public/js/sets.js';

const GAMES = +process.argv[2] || 300;
Object.assign(RULES, JSON.parse(process.argv[3] || '{}'));
const MOVES = ['wait', 'chase', 'orbit', 'zigzag', 'sneak', 'split'];
const RHYTHMS = ['steady', 'double', 'stutter'];
// How often a newcomer does the right thing at each decision, and how far they drift before steering back.
const NEW = { k: 0.3, caught: 0.25, early: 0.04, drift: 45, ...JSON.parse(process.argv[4] || '{}') };
const LEAN = 45;
const AHEAD = 170; // what the laptop picture shows in front of the walker

function randomSet(place, day, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const base = day > 3 ? 3 : day > 1 ? 2 : 1;
  return clean({ ...BUILT_IN, place,
    ideas: BUILT_IN.ideas.map((i, n) => ({ ...i, at: 0.06 + n * 0.118, move: day === 1 && n === 0 ? 'wait' : pick(MOVES), pull: Math.min(5, base + Math.floor(rnd() * 3)), size: 1 + Math.floor(rnd() * 3), side: pick(['left', 'right']), worth: n === 4 })),
    boss: { ...BUILT_IN.boss, pull: Math.min(5, 2 + Math.floor(day / 2)), rhythm: pick(RHYTHMS) } });
}

// Sees the world 250 to 350 ms late, and one decision in ten is wrong or late.
// A first-timer (skill 0) reacts: walks the middle, wakes up when pulled well off it, parks mostly once caught.
// A practised player (skill 1) plans: leans away early and parks before contact.
const person = (skill) => (rnd) => {
  const lag = Math.round((0.25 + rnd() * 0.1) * 60), seen = [];
  let wait = 0, steer = 0, k = false, x = false;
  return (s) => {
    let front = null, fd = 170;
    for (const i of s.ideas) {
      const d = Math.hypot(i.x - s.x, i.y - s.y);
      if ((i.state === 'waiting' || i.state === 'awake') && i.reveal > 0.5 && i.y - s.y < AHEAD && d < fd) { fd = d; front = i; }
    }
    seen.push({ x: s.x, push: s.px + s.vx, near: !!target(s), front: front && front.x, touch: !!s.touching, jar: s.jar.length, focus: s.focus, boss: s.boss.on, wave: s.boss.wave, side: s.boss.side, late: (s.length - s.y) / s.walk > s.total - s.time - 5 });
    x = false;
    if (seen.length <= lag) return { steer: 0, k: false, x };
    const o = seen.shift();
    if (--wait <= 0) {
      wait = (skill ? 6 : 12) + Math.floor(rnd() * (skill ? 5 : 9));
      const slip = rnd();
      if (slip < 0.05) { steer = rnd() < 0.5 ? -steer : steer; k = !k; } // wrong key
      else if (slip < 0.1) wait += 12; // late
      else {
        const goal = !skill ? 200 : o.boss ? 200 - o.side * LEAN : o.front ? 200 - Math.sign(o.front - 200) * LEAN : 200;
        const off = goal - o.x - o.push * (skill ? 0.15 : 0);
        steer = Math.abs(off) > (skill ? 14 : NEW.drift) ? Math.sign(off) : 0;
        const sure = skill || rnd() < NEW.k;
        k = sure && (o.boss ? !o.wave && o.focus > 25 : (o.touch && o.focus > 20) || (o.late && o.focus > 50));
        x = o.near && (o.touch ? rnd() < (skill ? 1 : NEW.caught) : rnd() < (skill ? 0.35 : NEW.early));
      }
    }
    return { steer, k, x };
  };
};
const ONLY = process.argv[5];
const PLAYERS = { 'first time': person(0), practised: person(1), 'nothing': () => () => ({ steer: 0, k: false, x: false }), 'only K': () => () => ({ steer: 0, k: true, x: false }), 'only X': () => () => ({ steer: 0, k: false, x: true }), 'X and K': () => (s) => ({ steer: 0, k: !s.boss.wave, x: true }) };

const DAYS = [[1, ['lane']], [2, ['market', 'rain', 'night', 'stairs']], [3, ['market', 'rain', 'night', 'stairs']], [5, ['market', 'rain', 'night', 'stairs']], [8, ['market', 'rain', 'night', 'stairs']]];
const t0 = Date.now();
for (const [name, make] of Object.entries(PLAYERS)) {
  if (ONLY && name !== ONLY) continue;
  const line = [], isPerson = name === 'first time' || name === 'practised', games = name === 'first time' ? GAMES : Math.ceil(GAMES / 5);
  for (const [day, places] of DAYS) {
    let all = 0; const each = [], ends = { sunset: 0, switched: 0 }; let secs = 0;
    for (const place of places) {
      let won = 0;
      for (let n = 0; n < games; n++) {
        const rnd = seeded(`${name}:${day}:${place}:${n}`), s = createDay({ set: randomSet(place, day, rnd), day }), play = make(rnd);
        while (!s.over) s.step(play(s));
        if (s.over === 'won') { won++; secs += s.time; } else ends[s.over]++;
      }
      all += won; each.push(`${place} ${Math.round((won / games) * 100)}`);
    }
    const N = games * places.length;
    line.push(`day ${day}: ${Math.round((all / N) * 100)}%${isPerson ? ` (${each.join(', ')}; sunset ${Math.round(ends.sunset / N * 100)}, caught ${Math.round(ends.switched / N * 100)}; ${(secs / all).toFixed(0)} s)` : ''}`);
  }
  console.log(name.padEnd(10), line.join(isPerson ? '\n         ' : ' | '));
}
console.log(`${GAMES} games per day type and place for people, a fifth of that for the rest, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
