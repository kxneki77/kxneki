// How hard is each day for a person? Robot players with human reaction time and human mistakes play seeded days.
// node scripts/difficulty.js [games per day type] [rules as JSON, to try numbers]
import { createDay, RULES, seeded, target } from '../public/js/sim.js';
import { BUILT_IN, clean } from '../public/js/sets.js';

const GAMES = +process.argv[2] || 300;
Object.assign(RULES, JSON.parse(process.argv[3] || '{}'));
const MOVES = ['wait', 'chase', 'orbit', 'zigzag', 'sneak', 'split'];
const RHYTHMS = ['steady', 'double', 'stutter'];
const AHEAD = 170; // what the laptop picture shows in front of the walker

function randomSet(place, day, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const base = day > 3 ? 3 : day > 1 ? 2 : 1;
  return clean({ ...BUILT_IN, place,
    ideas: BUILT_IN.ideas.map((i, n) => ({ ...i, at: 0.06 + n * 0.118, move: day === 1 && n === 0 ? 'wait' : pick(MOVES), pull: Math.min(5, base + Math.floor(rnd() * 3)), size: 1 + Math.floor(rnd() * 3), side: pick(['left', 'right']), worth: n === 4 })),
    boss: { ...BUILT_IN.boss, pull: Math.min(5, 2 + Math.floor(day / 2)), rhythm: pick(RHYTHMS) } });
}

// Sees the world 250 to 350 ms late, thinks about eight times a second, and one decision in ten is wrong or missed.
function person(rnd) {
  const lag = Math.round((0.25 + rnd() * 0.1) * 60), seen = [];
  let wait = 0, steer = 0, k = false, x = false;
  return (s) => {
    const near = target(s);
    let front = null;
    for (const i of s.ideas) if ((i.state === 'waiting' || i.state === 'awake') && i.reveal > 0.5 && i.y > s.y - 40 && i.y - s.y < AHEAD && (!front || Math.hypot(i.x - s.x, i.y - s.y) < Math.hypot(front.x - s.x, front.y - s.y))) front = i;
    seen.push({ x: s.x, px: s.px, vx: s.vx, near: !!near, front: front && { x: front.x, d: Math.hypot(front.x - s.x, front.y - s.y) }, touch: !!s.touching, jar: s.jar.length, focus: s.focus, boss: s.boss.on, wave: s.boss.wave, side: s.boss.side, late: (s.length - s.y) / s.walk > s.total - s.time - 5 });
    if (seen.length <= lag) return { steer: 0, k: false, x: false };
    const o = seen.shift();
    x = false;
    if (--wait <= 0) {
      wait = 6 + Math.floor(rnd() * 5);
      const slip = rnd();
      if (slip < 0.05) { steer = rnd() < 0.5 ? -steer : steer; wait += 8; } // wrong key, or stuck on the old one
      else if (slip < 0.1) wait += 10; // late
      else {
        const goal = o.boss ? 200 - o.side * 45 : o.front && o.front.d < 170 ? 200 - Math.sign(o.front.x - 200) * 45 : 200;
        const off = goal - o.x - (o.px + o.vx) * 0.15;
        steer = Math.abs(off) > 14 ? Math.sign(off) : 0;
        k = o.boss ? !o.wave && o.focus > 25 : (o.touch && o.focus > 20) || (o.late && o.focus > 50);
        x = o.near && o.jar < 3 && (o.touch || rnd() < 0.35);
      }
    }
    return { steer, k, x };
  };
}
const PLAYERS = { person, 'nothing': () => () => ({ steer: 0, k: false, x: false }), 'only K': () => () => ({ steer: 0, k: true, x: false }), 'only X': () => () => ({ steer: 0, k: false, x: true }), 'X and K': () => (s) => ({ steer: 0, k: !s.boss.wave, x: true }) };

const DAYS = [[1, ['lane']], [2, ['market', 'rain', 'night', 'stairs']], [3, ['market', 'rain', 'night', 'stairs']], [5, ['market', 'rain', 'night', 'stairs']], [8, ['market', 'rain', 'night', 'stairs']]];
const t0 = Date.now();
for (const [name, make] of Object.entries(PLAYERS)) {
  const line = [];
  for (const [day, places] of DAYS) {
    let all = 0; const each = [], ends = { sunset: 0, switched: 0 }; let secs = 0;
    for (const place of places) {
      let won = 0;
      for (let n = 0; n < GAMES; n++) {
        const rnd = seeded(`${name}:${day}:${place}:${n}`), s = createDay({ set: randomSet(place, day, rnd), day }), play = make(rnd);
        while (!s.over) s.step(play(s));
        if (s.over === 'won') { won++; secs += s.time; } else ends[s.over]++;
      }
      all += won; each.push(`${place} ${Math.round((won / GAMES) * 100)}`);
    }
    const N = GAMES * places.length;
    line.push(`day ${day}: ${Math.round((all / N) * 100)}%${name === 'person' ? ` (${each.join(', ')}; sunset ${Math.round(ends.sunset / N * 100)}, caught ${Math.round(ends.switched / N * 100)}; ${(secs / all).toFixed(0)} s)` : ''}`);
  }
  console.log(name.padEnd(8), line.join(name === 'person' ? '\n         ' : ' | '));
}
console.log(`${GAMES} games per day type and place, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
