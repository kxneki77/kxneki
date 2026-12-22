// Turns the state of a day into a picture. Owns the layout, the camera, weight and words; art.js draws the things.
import * as art from './art.js';
import { target } from './sim.js';

const C = art.PAL;
const SHOW = `"${art.FONT}", "Arial Black", Impact, sans-serif`;
const TEXT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const FX = { push: 'push' }; // nothing is ever printed over the walker
const CAT = 0.95; // the cat is the star
const ARM = 84; // how far out a held idea hangs
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const num = (n) => Math.round(n).toLocaleString('en-US');
const ease = (k) => 1 - (1 - k) ** 3;
const unit = (k) => Math.max(0, Math.min(1, k));

export function createView(canvas) {
  const c = canvas.getContext('2d');
  const v = { w: 0, h: 0, S: 1, cam: 0, t: 0, touch: false, stride: 0, banner: null, prompt: null, day: 1, days: 0, score: 0, best: 0, beat: false, cheer: 0, bet: null, betFor: 0, menu: true };
  let dpr = 1;

  // The whole screen is one printed label. Wide: a panel, the path, a panel. Tall: a strip above the path.
  v.resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = v.w = Math.max(200, window.innerWidth), h = v.h = Math.max(200, window.innerHeight);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    v.wide = w > h * 1.25;
    v.slots = null;
    if (v.menu) menuLayout(w, h);
    else if (v.wide) {
      const m = Math.round(Math.max(10, Math.min(20, h * 0.022))), side = Math.round((w * 0.355) / 2 - m);
      v.left = { x: m, y: m, w: side, h: h - 2 * m };
      v.play = { x: m + side, y: m, w: w - 2 * (m + side), h: h - 2 * m };
      v.right = { x: w - m - side, y: m, w: side, h: h - 2 * m };
      v.top = null;
      v.S = Math.min(v.play.w / 350, v.play.h / 280); v.horizon = 0.77;
    } else {
      const m = Math.round(Math.max(8, w * 0.014)), strip = Math.round(Math.max(96, Math.min(170, h * 0.15)));
      v.left = v.right = null;
      v.top = { x: m, y: m, w: w - 2 * m, h: strip };
      v.play = { x: m, y: m + strip, w: w - 2 * m, h: h - 2 * m - strip };
      v.S = Math.min(v.play.w / 285, v.play.h / 380); v.horizon = 0.68;
    }
    const root = document.documentElement.style, form = v.left || v.top;
    for (const k of ['x', 'y', 'w', 'h']) { root.setProperty(`--play-${k}`, `${v.play[k]}px`); root.setProperty(`--form-${k}`, `${form[k]}px`); }
    document.body.classList.toggle('wide', v.wide);
  };
  // Menus are a label too: the cat fills the picture, the words are printed on the red panel.
  function menuLayout(w, h) {
    const m = Math.round(Math.max(8, Math.min(20, h * 0.022)));
    v.right = v.left = v.top = null;
    if (v.wide) {
      const side = Math.round(Math.max(360, Math.min(620, w * 0.4)));
      v.left = { x: m, y: m, w: side, h: h - 2 * m };
      v.play = { x: m + side, y: m, w: w - 2 * m - side, h: h - 2 * m };
    } else {
      const pic = Math.round(v.menu === 'end' ? Math.max(h * (h < 600 ? 0.26 : 0.36), h - 2 * m - Math.max(445, h * 0.56)) : Math.max(h * (h < 600 ? 0.17 : 0.25), h - 2 * m - Math.max(530, h * 0.6)));
      v.play = { x: m, y: m, w: w - 2 * m, h: pic };
      v.top = { x: m, y: m + pic, w: w - 2 * m, h: h - 2 * m - pic };
    }
    if (v.menu === 'end') { v.S = Math.min(v.play.w / 290, v.play.h / 290); v.horizon = 0.8; return; }
    v.S = Math.min(v.play.w / 300, v.play.h / 250); v.horizon = 0.77;
  }
  v.setMenu = (on) => { if (on !== v.menu) { v.menu = on; v.resize(); } };
  v.resize();
  // Where a point of the path lands in the picture, in units inside the play rectangle, and how big things are there.
  // From the walker down it is a plain map. Ahead, the road runs to a horizon and everything on it shrinks.
  const FAR = 240;
  let hz = 0;
  v.see = (x, y) => {
    const W = v.play.w / v.S, H = v.play.h / v.S, d = y - v.cam, wy = H * v.horizon;
    if (!hz || d <= 0) return { x: W / 2 + (x - 200) * (hz ? 1 - 0.5 * d / (wy - H * hz) * 0.74 : 1), y: wy - d, z: 1 };
    const run = wy - H * hz, k = d / (run + d * (1 - run / FAR)), z = 1 - 0.74 * Math.min(1, k);
    return { x: W / 2 + (x - 200) * z + Math.sin(Math.min(1, k) * Math.PI) * k * v.half * 0.13, y: wy - run * k, z };
  };
  const at = (x, y) => { const p = v.see(x, y); return { x: v.play.x + p.x * v.S, y: v.play.y + p.y * v.S, z: p.z }; };

  v.reset = (s) => Object.assign(v, { cam: s.y, fx: [], words: [], pops: [], trod: [], thump: 0, tear: null, tally: v.score || 0, rush: 0, gait: 0, shake: 0, jarShake: 0, flash: 0, flashColor: '#fff', open: 0, stride: 0, bubble: null, prompt: null, flying: null, grab: null, held: null, drawer: 0, drawerFor: 0, shown: 0, focus: 100, blocks: [] });
  v.reset({ y: 0 });

  const fx = (kind, x, y) => { v.fx = v.fx.slice(-20); v.fx.push({ kind, x, y, age: 0 }); };
  const word = (x, y, text, tone = 'paper') => { v.words = [{ x, y, text, tone, age: 0 }]; };

  // points jump up from the thing that earned them
  const pop = (p, text, size, tone) => { v.pops = v.pops.slice(-4); v.pops.push({ x: p.x, y: p.y, text, size, tone, age: 0 }); };

  v.onEvent = (e, s) => {
    const i = e.idea, big = v.wide ? 1.35 : 1;
    if (e.type === 'park' && e.points) {
      const from = v.held && v.held.idea === i && v.held.at ? v.held.at : at(i.x, i.y);
      // the big one starts above the hat, never over the walker
      pop(e.close ? { x: from.x, y: Math.min(from.y, at(s.x, s.y).y - 44 * v.S) } : from, `${e.close ? 'Close one! ' : ''}+${num(e.points)}`, (e.close ? 27 : 24) * big, e.close ? 'red' : 'gold');
      v.thump = 1;
    }
    if (e.type === 'paw') { const p = at(s.x, s.y); pop({ x: p.x, y: p.y - 44 * v.S }, `+${num(e.points)}`, 36 * big, 'gold'); v.thump = 1; }
    // clear of the thing it came from
    if (e.type === 'pass' && e.points) { const p = at(i.x, i.y); pop({ x: p.x, y: p.y - (i.r + 12) * v.S }, `+${num(e.points)}`, 17 * big, 'quiet'); }
    if (e.type === 'step') { v.trod = v.trod.slice(-5); v.trod.push({ x: e.x, y: e.y, n: s.steps.findIndex((p) => p.x === e.x && p.y === e.y), age: 0 }); }
    if (e.type === 'slip') v.tear = { mult: v.mult || 1, age: 0 };
    if (FX[e.type]) fx(FX[e.type], ...(i && e.type !== 'cold' && e.type !== 'gold' && e.type !== 'free' ? [i.x, i.y] : [s.x, s.y]));
    if (e.type === 'caught') { v.shake = 7; v.grab = { x: i.x, y: i.y, age: 0 }; }
    if (e.type === 'free') v.grab = null;
    if (e.type === 'park') { v.shake = 3; const p = v.held && v.held.idea === i && v.held.at ? v.held.at : at(i.x, i.y); v.held = null; v.flying = { x: p.x, y: p.y, z: p.z, slot: e.slot, idea: i, age: 0 }; v.drawerFor = 0.62; }
    if (e.type === 'split') { v.shake = 5; word(i.x, i.y + 30, 'Now two'); }
    if (e.type === 'full') { v.jarShake = 1; word(s.x, s.y + 56, 'Drawer full', 'red'); }
    if (e.type === 'cold') v.drawerFor = 0.35;
    if (e.type === 'gold') { v.drawerFor = 0.7; v.flash = 0.35; v.flashColor = C.gold; word(s.x, s.y + 56, e.points ? `Still good +${num(e.points)}` : 'Still good', 'dark'); }
    if (e.type === 'tell') fx('wave', s.boss.x, s.boss.y);
    if (e.type === 'wave') v.shake = 5;
    if (e.type === 'line') v.bubble = { text: e.text, age: 0 };
    if (e.type === 'lose') { v.shake = 10; v.flash = 0.3; v.flashColor = C.red; }
  };

  v.advance = (s, dt, slow) => {
    v.t += dt;
    v.cam += (s.y - v.cam) * Math.min(1, dt * 10);
    v.mult = s.mult || 1;
    v.tally += (v.score + s.score - v.tally) * Math.min(1, dt * 12);
    v.thump = Math.max(0, v.thump - dt * 3.2);
    v.cheer = Math.max(0, v.cheer - dt * 1.4);
    if (v.betOn) v.betFor -= dt;
    if (v.tear && (v.tear.age += dt) > 0.75) v.tear = null;
    for (const p of v.pops) p.age += dt;
    for (const p of v.trod) p.age += dt;
    v.trod = v.trod.filter((p) => p.age < 0.35);
    v.pops = v.pops.filter((p) => p.age < (p.tone === 'quiet' ? 0.8 : 1.15));
    if (!s.over) { v.rush += s.vy * dt * slow * 0.8; v.gait += dt * slow * Math.max(0.55, s.vy / 46); }
    v.stride += s.over ? 0 : s.vy * dt * slow;
    v.shake = Math.max(0, v.shake - dt * 30);
    v.jarShake = Math.max(0, v.jarShake - dt * 2.5);
    v.flash = Math.max(0, v.flash - dt * 1.6);
    // whatever has hold of you comes round to the end of your arm, on the side it came from
    const holder = s.over ? null : s.touching;
    if (holder && (!v.held || v.held.idea !== holder)) v.held = { idea: holder, k: 0, side: Math.sign(holder.x - s.x) || 1 };
    if (v.held) {
      const live = v.held.idea === holder;
      v.held.k = unit(v.held.k + (live ? dt / 0.12 : -dt / 0.15));
      if (!live && !v.held.k) v.held = null;
      else { const edge = v.play.w / v.S / 2 - ARM - 42, off = s.x - 200; if (off * v.held.side > edge) v.held.side = -v.held.side; }
    }
    v.focus += (s.focus - v.focus) * Math.min(1, dt * 14);
    if (s.over === 'won') v.open = Math.min(1, v.open + dt * 1.7);
    if (s.pushing && !s.over && (v.dust = (v.dust || 0) + dt) > 0.14) { v.dust = 0; fx('push', s.x, s.y - 14); }
    for (const list of [v.fx, v.words]) for (const o of list) o.age += dt;
    v.fx = v.fx.filter((f) => f.age < 0.9);
    v.words = v.words.filter((w) => w.age < 1.1);
    if (v.bubble && (v.bubble.age += dt) > 2.6) v.bubble = null;
    if (v.grab && (v.grab.age += dt) > 0.6) v.grab = null;
    // the drawer runs out, takes the thing, and shuts hard
    if (v.flying && (v.flying.age += dt / 0.42) >= 1) { v.flying = null; v.jarShake = 0.35; }
    v.drawerFor = Math.max(0, v.drawerFor - dt);
    const want = v.drawerFor > 0 || v.flying ? 1 : 0;
    if (want) v.drawer = Math.min(1, v.drawer + dt / 0.13);
    else if (v.drawer > 0) { v.drawer = Math.max(0, v.drawer - dt / 0.08); if (!v.drawer) v.jarShake = Math.max(v.jarShake, 0.5); }
  };

  // Move a box by the shortest way that clears every block (walker, cat, bars), staying on screen.
  function clear(x, y, w, h) {
    const hit = (px, py) => v.blocks.find((b) => px - w / 2 < b.r && px + w / 2 > b.l && py - h / 2 < b.b && py + h / 2 > b.t);
    if (!hit(x, y)) return [x, y];
    let best = null, bd = Infinity;
    const xs = [x], ys = [y];
    for (const b of v.blocks) { xs.push(b.l - w / 2 - 2, b.r + w / 2 + 2); ys.push(b.t - h / 2 - 2, b.b + h / 2 + 2); }
    for (const px of xs) for (const py of ys) {
      if (px < v.play.x + w / 2 + 10 || px > v.play.x + v.play.w - w / 2 - 10 || py < v.play.y + h / 2 + 8 || py > v.play.y + v.play.h - h / 2 - 8 || hit(px, py)) continue;
      const d = Math.abs(px - x) + Math.abs(py - y);
      if (d < bd) { bd = d; best = [px, py]; }
    }
    return best || [x, y, true];
  }

  // A paper slip in screen pixels, wrapped, inside the canvas, never over a block. Returns { x, y, h }.
  // It can carry a small line above the words (head) and smaller words under them (sub).
  function slip(text, x, y, { size = 14, tone = 'paper', max = 230, alpha = 1, above = false, fixed = false, head = '', sub = '', polite = false } = {}) {
    c.save(); c.globalAlpha = alpha;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    max = Math.min(max, v.play.w - 44);
    const lines = []; let w = 0, h = 9;
    const small = `600 ${v.wide ? 16 : 14}px ${TEXT}`;
    for (const [words, font, lh] of [[head, small, size * 1.15], [text, `400 ${size}px ${SHOW}`, size * 1.28], [sub, small, size * 1.15]]) {
      if (!words) continue;
      c.font = font;
      const wrap = (room) => {
        const out = []; let line = '';
        for (const wd of String(words).split(' ')) {
          const next = line ? `${line} ${wd}` : wd;
          if (line && c.measureText(next).width > room) { out.push(line); line = wd; } else line = next;
        }
        return [...out, line];
      };
      let best = wrap(max);
      // even lines: no single word left alone on the last one
      for (let room = max - 14; best.length > 1 && room > max * 0.5; room -= 14) {
        const next = wrap(room);
        if (next.length > best.length || next.some((l) => c.measureText(l).width > room)) break;
        best = next;
      }
      for (const l of best) { w = Math.max(w, c.measureText(l).width + 18); lines.push({ l, font, y: h - 4 + lh / 2 }); h += lh; }
    }
    if (above) y -= h / 2;
    x = Math.max(v.play.x + w / 2 + 10, Math.min(v.play.x + v.play.w - w / 2 - 10, x));
    let full = false;
    if (!fixed) [x, y, full] = clear(x, y, w, h);
    if (polite && full) { c.restore(); return null; } // no room: better nothing than a muddle
    c.fillStyle = tone === 'red' ? C.red : tone === 'dark' ? C.key : C.light;
    c.strokeStyle = C.key; c.lineWidth = 2;
    c.beginPath(); c.rect(x - w / 2, y - h / 2, w, h); c.fill(); c.stroke();
    c.fillStyle = tone === 'paper' ? C.key : C.light;
    for (const o of lines) { c.font = o.font; c.fillText(o.l, x, y - h / 2 + o.y); }
    c.restore();
    v.blocks.push({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 }); // later text keeps off this one
    return { x, y, h };
  }

  // The walker, stretched towards whatever has just caught hold, then snapped back.
  function walker(s, x, y, rope, caught) {
    const g = v.grab, a = g ? g.age : 1;
    let k = 0, turn = 0;
    if (g) {
      k = a < 0.08 ? ease(a / 0.08) * 0.3 : Math.exp(-(a - 0.08) * 11) * Math.cos((a - 0.08) * 30) * 0.3;
      turn = Math.atan2(g.x - s.x, g.y - s.y);
      if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;
    }
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(1 - k * 0.45, 1 + k); c.rotate(-turn); c.translate(-x, -y);
    art.drawWalker(c, { x, y, t: v.gait, pushing: s.pushing, heldBy: rope, caught, focus: s.focus, mult: s.over ? 1 : s.mult });
    c.restore();
  }

  // A key to press, going down every so often.
  function keycap(x, y, key, size) {
    const down = v.t % 0.6 < 0.15 ? size * 0.1 : 0;
    c.save(); c.translate(x, y + down);
    c.fillStyle = C.key; c.fillRect(-size / 2 - 2, -size / 2 - 2, size + 4, size + 6 - down);
    c.fillStyle = C.gold; c.fillRect(-size / 2, -size / 2, size, size);
    c.fillStyle = C.key; c.font = `${size * 0.72}px ${SHOW}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(key, 0, size * 0.04);
    c.restore();
  }

  // Ink streaks on the road from three in a row, longer with every step after it.
  function speedLines(s) {
    const m = s.mult || 1;
    if (m < 3 || s.over || s.touching || calm.matches) return;
    const gap = 46 - m * 5, base = v.cam + v.rush;
    c.save();
    for (let n = Math.floor((base - 90) / gap); n * gap < base + FAR * 0.8; n++) {
      const r = Math.abs(Math.sin(n * 127.1) * 43758.5) % 1, side = n % 2 ? 1 : -1, x = 200 + side * (0.42 + r * 0.55) * s.half, y = n * gap - v.rush;
      const a = v.see(x, y), b = v.see(x, y + 18 + m * 9);
      art.drawStreak(c, { ax: a.x, ay: a.y, bx: b.x, by: b.y, w: 3.2 * a.z });
    }
    c.restore();
  }

  // The trail: stepping stones, each a point and a tick. art.js draws them, and the pop when one is trodden on.
  function stones(s, put) {
    for (const [n, p] of (s.steps || []).entries()) {
      if (p.got || p.y > v.cam + FAR * 0.92 || p.y < v.cam - 150 || (s.place === 'night' && Math.hypot(p.x - s.x, p.y - s.y) > 170)) continue;
      put(p.x, p.y, () => art.drawStep(c, { x: 0, y: 0, n }));
    }
    for (const p of v.trod) put(p.x, p.y, () => art.drawStep(c, { x: 0, y: 0, n: p.n, age: p.age }));
  }

  // Score, best and the streak stamp: top right of a wide picture, under the tag on a tall one.
  function scoreboard(s) {
    const { play, wide } = v, big = wide ? 44 : 28, small = wide ? 17 : 13, st = wide ? 62 : 44, m = s.mult || 1;
    const text = num(v.score + s.score - v.tally < 1 ? v.score + s.score : v.tally), best = v.beat ? 'New best' : v.best ? `Best ${num(v.best)}` : '';
    c.save(); c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = `600 ${small}px ${TEXT}`; const bw = best ? c.measureText(best).width : 0;
    c.font = `${big}px ${SHOW}`; const w = Math.max(c.measureText(text).width, bw, big * 1.3) + 22, h = big * 1.22 + (best ? small * 1.35 : 0) + 4;
    const low = wide && !document.getElementById('pads').hidden ? 44 : 0;
    const x = wide ? play.x + play.w - 14 - w : play.x + 16, y = play.y + (wide ? 14 + low : 44);
    // past your best the box turns gold, with a jump
    if (v.cheer > 0 && !calm.matches) { const k = 1 + 0.35 * v.cheer * v.cheer, ox = wide ? x + w : x; c.translate(ox, y); c.scale(k, k); c.translate(-ox, -y); }
    if (v.beat) { c.fillStyle = C.key; c.fillRect(x - 3, y - 3, w + 6, h + 6); }
    c.fillStyle = v.beat ? C.gold : C.key; c.fillRect(x, y, w, h);
    c.fillStyle = v.beat ? C.key : C.gold; c.fillText(text, x + w / 2, y + big * 0.66);
    if (best) { c.font = `600 ${small}px ${TEXT}`; c.fillStyle = v.beat ? C.key : C.light; c.fillText(best, x + w / 2, y + h - small * 0.85); }
    const cx = wide ? x - st / 2 - 12 : x + w + st / 2 + 10, cy = y + Math.max(h, st) / 2;
    if (s.mult) stamp(cx, cy, st, m, calm.matches ? 0 : v.thump);
    if (v.tear) torn(cx, cy, st);
    v.free = play.x + play.w - 10 - (cx + st / 2 + 8); // room left beside the stamp
    c.restore();
    v.blocks.push({ l: Math.min(x, cx - st / 2) - 4, r: Math.max(x + w, cx + st / 2) + 4, t: y - 4, b: y + Math.max(h, st) + 4 });
  }
  function stamp(x, y, size, m, k) {
    c.save(); c.translate(x, y); c.rotate(-0.1 - k * 0.12); c.scale(1 + k * k * 0.25, 1 + k * k * 0.25); // small enough to stay off the score
    c.fillStyle = C.key; c.fillRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6);
    c.fillStyle = m >= 5 ? C.gold : m > 1 ? C.red : C.light; c.fillRect(-size / 2, -size / 2, size, size);
    c.fillStyle = m > 1 && m < 5 ? C.light : C.key; c.font = `${size * 0.5}px ${SHOW}`; c.fillText(`x${m}`, 0, size * 0.03);
    c.restore();
  }
  // the old stamp, ripped down the middle and dropped
  function torn(x, y, size) {
    const k = v.tear.age / 0.75, drop = calm.matches ? 0 : k * k * 130;
    for (const side of [-1, 1]) {
      c.save(); c.globalAlpha = unit(2.2 - k * 2.2); c.translate(x + side * (6 + (calm.matches ? 0 : k * 34)), y + drop); c.rotate(side * k * (calm.matches ? 0 : 1));
      c.beginPath(); // a ragged edge down the middle
      c.moveTo(side * size, -size); c.lineTo(0, -size); for (let i = 1; i < 9; i++) c.lineTo(i % 2 ? 4 : -4, -size + i * size / 4); c.lineTo(side * size, size); c.closePath(); c.clip();
      stamp(0, 0, size, Math.max(2, v.tear.mult), 0);
      c.restore();
    }
  }
  function points() {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const p of v.pops) {
      const quiet = p.tone === 'quiet', k = unit(p.age / 0.45), jump = calm.matches ? 24 : ease(k) * (quiet ? 26 : p.tone === 'red' ? 48 : 78), z = quiet || calm.matches ? 1 : 1 + 0.5 * (1 - unit(p.age / 0.16));
      c.font = `${p.size}px ${SHOW}`;
      const half = (c.measureText(p.text).width / 2 + p.size * 0.15) * z + 10, { play } = v, x = Math.max(play.x + half, Math.min(play.x + play.w - half, p.x));
      c.save(); c.globalAlpha = unit(((quiet ? 0.8 : 1.15) - p.age) * 5); c.translate(x, p.y - jump - (quiet ? 14 : 20)); c.scale(z, z);
      c.strokeStyle = C.key; c.lineWidth = p.size * 0.3; c.strokeText(p.text, 0, 0);
      c.fillStyle = quiet ? C.light : p.tone === 'red' ? C.light : C.gold; c.fillText(p.text, 0, 0);
      c.restore();
    }
    c.restore();
  }

  // Light falling out of the open door, flat ink, straight edges.
  function doorLight(x, y, open) {
    if (open <= 0) return;
    const k = ease(open);
    c.save(); c.fillStyle = C.light; c.globalAlpha = 0.9;
    c.beginPath(); c.moveTo(x - 38 * k, y); c.lineTo(x + 38 * k, y); c.lineTo(x + 112 * k, y + 190 * k); c.lineTo(x - 112 * k, y + 190 * k); c.closePath(); c.fill();
    c.restore();
  }

  // Every picture starts from bare paper and a clean pen. If one ever stops half way, its clip, alpha
  // and colours must not leak into the next, or a flash piles up into a solid sheet.
  function fresh() {
    if (c.reset) c.reset();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = C.light; c.fillRect(0, 0, v.w, v.h);
  }

  v.draw = (s, { hud = true, labels = true } = {}) => {
    const { w, h, S, t, play } = v, night = s.place === 'night', b = s.boss;
    const W = play.w / S, H = play.h / S, camY = v.cam - H * (1 - v.horizon), light = Math.max(0, 1 - s.time / s.total);
    hz = art.horizonOf ? art.horizonOf(s.place) || 0 : art.drawFrame && s.place === 'lane' ? 0.4 : 0; v.half = s.half;
    const put = (x, y, paint) => { const p = v.see(x, y); c.save(); c.translate(p.x, p.y); c.scale(p.z, p.z); paint(); c.restore(); };
    fresh();
    c.save();
    c.beginPath(); c.rect(play.x, play.y, play.w, play.h); c.clip();
    c.translate(play.x, play.y);
    if (v.shake > 0 && !calm.matches) c.translate(Math.sin(t * 71) * v.shake * 0.5, Math.cos(t * 83) * v.shake * 0.5);
    c.scale(S, S);
    art.drawWorld(c, { w: W, h: H, camY, t, scale: dpr * S, place: s.place, progress: s.y / s.length, light, pathX: W / 2, pathHalf: s.half, mult: s.over === 'won' ? 5 : s.over ? 1 : s.mult });
    speedLines(s);
    // the door stands where the road ends, in sight from the first step, and grows all the way
    const gate = v.see(200, hz ? Math.min(s.length + 14, v.cam + FAR) : s.length + 14), far = unit((s.length - v.cam - FAR) / (s.length - FAR));
    if (hz) gate.z = far > 0 ? 0.42 - 0.1 * far : 0.42 + 0.58 * unit((gate.z - 0.26) / 0.74);
    const signTop = play.y + (gate.y - 212 * gate.z) * S, gateX = play.x + gate.x * S, pinY = play.y + 34;
    const pinned = hud && !hz && b.on && !s.over && signTop < play.y + 6;
    const door = () => {
      if (!hz && s.length > v.cam + H * v.horizon + 20) return;
      c.save(); c.translate(gate.x, gate.y); c.scale(gate.z, gate.z);
      art.drawDoor(c, { x: 0, y: 0, t, label: pinned ? '' : s.set.door, open: v.open });
      doorLight(0, 0, v.open);
      c.restore();
    };
    const me = v.see(s.x, s.y);
    if (night) art.drawLantern(c, { w: W, h: H, x: me.x, y: me.y, r: 130, t });
    door();

    stones(s, put);
    const tgt = target(s), sight = hz ? FAR - 6 : H * (v.horizon - 0.17);
    const shown = s.ideas.filter((i) => (i.state === 'waiting' || i.state === 'awake') && i.y < v.cam + sight && i.y > v.cam - H * 0.4).sort((p, q) => q.y - p.y);
    let puller = null;
    for (const i of shown) if (i.force > 12 && (!puller || i.force > puller.force)) puller = i;
    const hold = s.over ? null : b.on && b.wave ? v.see(b.x, b.y) : puller ? v.see(puller.x, puller.y) : null;
    const pawed = b.on && b.wave, h2 = !pawed && v.held, big = h2 ? 1 + 0.4 * ease(h2.k) : 1;
    // where the held idea is drawn: level with the hand, clear of the coat
    const from = h2 && v.see(h2.idea.x, h2.idea.y), k2 = h2 ? ease(h2.k) : 0;
    const hand = h2 && { x: from.x + (me.x + h2.side * ARM - from.x) * k2, y: from.y + (me.y - 4 - from.y) * k2, z: from.z + (1 - from.z) * k2 };
    if (hand) h2.at = { x: play.x + hand.x * S, y: play.y + hand.y * S, z: big };
    const rope = hand ? { x: hand.x, y: hand.y } : hold && { x: hold.x, y: hold.y };
    const caught = pawed || hand ? 1 : 0.2;
    const cat = () => b.on && put(b.x, b.y - 40, () => art.drawCat(c, { x: 0, y: 0, t, paw: b.wave ? 1 : b.tell, waving: b.wave > 0 || b.tell > 0, scale: CAT }));
    const idea = (i) => put(i.x, i.y, () => {
      if (i === tgt && s.jar.length < 3 && !s.over) {
        c.strokeStyle = night ? C.light : art.PAL.places[s.place].key; c.lineWidth = 2; c.setLineDash([7, 6]);
        c.beginPath(); c.arc(0, 0, i.r + 11, 0, 6.29); c.stroke(); c.setLineDash([]);
      }
      art.drawIdea(c, { x: 0, y: 0, t: t + i.phase, shape: i.shape, size: i.size, theme: i.theme, move: i.move, pull: i.pull, state: i.touching ? 'caught' : 'live', alpha: 0.25 + 0.75 * i.reveal });
    });
    // far to near
    for (const i of shown) if (i.y >= s.y && !(h2 && h2.idea === i)) idea(i);
    cat();
    for (const i of shown) if (i.y < s.y && !(h2 && h2.idea === i)) idea(i);
    for (const f of v.fx) put(f.x, f.y, () => art.drawFx(c, { kind: f.kind, x: 0, y: 0, age: f.age }));
    if (!(s.over === 'won' && v.open > 0.85)) walker(s, me.x, me.y + 15, rope, caught); // last, so nothing covers it
    if (hand) { // and the thing that has hold of you after it, in full
      const i = h2.idea; c.save(); c.translate(hand.x, hand.y); c.scale(hand.z * big, hand.z * big);
      art.drawIdea(c, { x: 0, y: 0, t: t + i.phase, shape: i.shape, size: Math.max(2, i.size), theme: i.theme, move: i.move, pull: i.pull, state: 'caught', alpha: 1 });
      c.restore();
      if (s.day < 3 && s.jar.length < 3 && s.touching === i && !v.key) keycap(hand.x + h2.side * 24, hand.y + 30, 'X', 26);
    }
    if (v.key && tgt) { // the first lesson: the key itself, on the thing it works on
      const p = hand && tgt === h2.idea ? hand : v.see(tgt.x, tgt.y); keycap(p.x + 6, p.y + 34, 'X', 38);
    }
    if (v.flash > 0) { c.globalAlpha = v.flash; c.fillStyle = v.flashColor; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    c.restore();

    if (labels) {
      const { x: wx, y: wy } = at(s.x, s.y), size = v.wide ? 18 : 15;
      v.blocks = [{ l: wx - 24 * S, r: wx + 24 * S, t: wy - 40 * S, b: wy + 34 * S }];
      if (v.play.w) v.blocks.push({ l: v.play.x, r: v.play.x + 200, t: v.play.y, b: v.play.y + 44 }); // the AI tag's corner
      if (hand) v.blocks.push({ l: h2.at.x - 38 * S, r: h2.at.x + 38 * S, t: h2.at.y - 36 * S, b: h2.at.y + 46 * S });
      if (b.on) { const { x: kx, y: ky, z } = at(b.x, b.y - 40), k = CAT / 0.72 * z; v.blocks.push({ l: kx - 62 * S * k, r: kx + 96 * S * k, t: ky - 128 * S * k, b: ky + 6 * S }); }
      if (!document.getElementById('pads').hidden) for (const l of [play.x, play.x + play.w - 112]) v.blocks.push({ l, r: l + 112, t: v.h - 122, b: v.h }); // under the thumbs
      if (pinned) slip(s.set.door, play.x + play.w / 2, pinY, { size: size + 4, max: 340, fixed: true });
      else v.blocks.push({ l: gateX - 92 * S * gate.z, r: gateX + 92 * S * gate.z, t: signTop, b: signTop + 80 * S * gate.z });
      const goal = v.goal && !s.over && !v.prompt && s.time < 2.5, banner = v.banner && v.banner.text && !s.over && s.time < 3.2, bet = v.betOn = !!(v.bet && v.betFor > 0 && !goal && !banner && !v.prompt && !s.over && (v.wide || play.h >= 620 || !v.pops.length));
      // a short phone has one row above the door: the opening line has it until the first park
      const short = !v.wide && play.h < 620, lesson = v.prompt && v.prompt.keys[0] !== 'K', opening = short && (goal || lesson || bet), foot = short && !opening, line = play.y + (v.wide ? play.h * 0.11 : short ? 84 : play.h * (goal ? 0.19 : 0.215));
      if (hud && !v.menu && !opening) scoreboard(s);
      // most important first: each text moves off the ones before it
      if (banner) slip(v.banner.text, play.x + play.w / 2, play.y + play.h * 0.12, { size, max: 340 });
      if (v.prompt && !s.over) prompt(v.prompt, v.wide ? 0 : !foot ? line : v.free < 130 ? play.y + play.h - 139 : play.y + 72, foot && v.free >= 130);
      if (goal && (!short || opening)) slip(v.goal, play.x + play.w / 2, line, { size: v.wide ? 32 : 24, max: v.wide ? 310 : 240 });
      else if (bet) slip(v.bet.text, play.x + play.w / 2, line, { size: v.wide ? 18 : 14, max: v.wide ? 400 : 430, head: v.bet.head });
      // only the two nearest ideas carry their names
      const near = shown.filter((i) => i.reveal > 0.5 && (i.touching || i.y > s.y - 20) && at(i.x, i.y).z > 0.4 && !(night && Math.hypot(i.x - s.x, i.y - s.y) > 190))
        .sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y)).slice(0, 2);
      const loud = v.pops.some((p) => p.tone === 'red'); // a close one has the road to itself, the next pitch waits for it
      if (!s.over) for (const i of near) {
        if (loud && !i.touching) continue;
        // the nearest one makes its pitch as soon as it is in reach, unless a lesson is being read
        const p = v.held && v.held.idea === i && v.held.at ? v.held.at : at(i.x, i.y), talks = i.touching || (i === near[0] && !v.prompt && !goal && !bet && Math.hypot(i.x - s.x, i.y - s.y) < 170);
        slip(i.name, p.x, p.y - (i.r + 10) * S * p.z - 12, { size, max: talks ? 260 : 230, tone: i.touching ? 'red' : 'paper', sub: talks ? i.pitch : '', polite: !i.touching });
      }
      if (b.on && v.bubble && !s.over) { const p = at(b.x, b.y - 40); slip(v.bubble.text, p.x, p.y - 122 * S * p.z * (CAT / 0.72), { size, max: 230, above: true }); }
      else if (b.holds && b.pitch && !s.over) { const p = at(b.x, b.y - 40); slip(b.name, p.x, p.y - 122 * S * p.z * (CAT / 0.72), { size, max: 260, tone: 'red', sub: b.pitch, above: true, polite: true }); }
      for (const q of v.words) slip(q.text, at(q.x, q.y).x, at(q.x, q.y).y, { size, tone: q.tone, max: 280, alpha: Math.min(1, (1.1 - q.age) * 6) });
    }
    if (labels) points();
    if (v.menu) return frameOnly(s.place);
    label(s, light, hud);
    if (hud && v.flying) {
      const f = v.flying, k = f.age, to = (v.slots || drawer())[f.slot];
      // up and over, then straight down into the drawer
      const px = f.x + (to.x - f.x) * ease(k), py = f.y + (to.y - f.y) * k * k - Math.sin(k * Math.PI) * 70, z = S * (f.z + (0.65 - f.z) * k);
      c.save(); c.translate(px, py); c.scale(z, z);
      art.drawIdea(c, { ...f.idea, name: null, x: 0, y: 0, t, state: 'live', alpha: 1 });
      c.restore();
    }
  };

  // where the drawer is, for a panel that does not say
  const drawer = () => [0, 1, 2].map((n) => (v.right ? { x: v.right.x + v.right.w * 0.38, y: v.right.y + v.right.w * (1.05 + n * 0.47) } : { x: v.top.x + v.top.w * (0.62 + n * 0.13), y: v.top.y + v.top.h * 0.32 }));

  // The frame and the panels around the picture.
  function label(s, light, hud) {
    const { w, h, play, left, right, top, t } = v, place = s.place;
    if (art.drawFrame) art.drawFrame(c, { w, h, play, left, right, top, place, t });
    else {
      c.fillStyle = C.key; c.beginPath(); c.rect(0, 0, w, h); c.rect(play.x, play.y, play.w, play.h); c.fill('evenodd');
      c.strokeStyle = C.light; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10); c.strokeRect(play.x, play.y, play.w, play.h);
    }
    const jar = [0, 1, 2].map((n) => (s.jar[n] && !(v.flying && v.flying.slot === n) ? { shape: s.jar[n].shape, theme: s.jar[n].theme, days: s.jar[n].left, state: 'cooling' } : null));
    const info = { place, day: v.day, days: v.days, light, secondsLeft: Math.max(0, s.total - s.time), focus: v.focus, score: v.score + s.score, jar, drawerOpen: ease(v.drawer), shake: v.jarShake, draining: !s.over && (!!s.touching || !!s.boss.holds), t, idle: !hud };
    for (const [side, r] of [['left', left], ['right', right], ['top', top]]) {
      if (!r) continue;
      const got = (art.drawPanel || plainPanel)(c, { side, ...r, ...info });
      if (got && got.slots) v.slots = got.slots;
    }
  }
  function plainPanel(g, { side, x, y, w, h, day, light, focus, score, jar, drawerOpen, t }) {
    g.fillStyle = C.red; g.fillRect(x, y, w, h);
    g.fillStyle = C.light; g.textAlign = 'center'; g.textBaseline = 'middle';
    const bar = (bx, by, bw, bh) => { g.fillStyle = C.key; g.fillRect(bx, by, bw, bh); g.fillStyle = C.light; g.fillRect(bx + 3, by + 3, (bw - 6) * unit(focus / 100), bh - 6); };
    const sun = (cx, cy, r) => { g.fillStyle = C.yellow; g.beginPath(); g.arc(cx, cy - r + 2 * r * (1 - light), r * 0.6, 0, 6.29); g.fill(); };
    if (side === 'left') { sun(x + w / 2, y + h * 0.35, w * 0.3); g.fillStyle = C.light; g.font = `${w * 0.18}px ${SHOW}`; g.fillText(`Day ${day}`, x + w / 2, y + h * 0.8); return null; }
    if (side === 'right') {
      bar(x + w * 0.12, y + h * 0.12, w * 0.76, 26);
      g.fillStyle = C.light; g.font = `${w * 0.14}px ${SHOW}`; g.fillText(String(score), x + w / 2, y + h * 0.24);
      const jh = h * 0.45, jy = y + h * 0.34 + drawerOpen * 20;
      art.drawJar(g, { x: x + w * 0.24, y: jy, w: w * 0.52, h: jh, slots: jar, t });
      return { slots: [0, 1, 2].map((n) => ({ x: x + w / 2, y: jy + jh * (n + 0.5) / 3 })) };
    }
    sun(x + 44, y + h / 2, h * 0.25); bar(x + 90, y + h * 0.5, w * 0.24, 20);
    g.fillStyle = C.light; g.textAlign = 'left'; g.font = `20px ${SHOW}`; g.fillText(`Day ${day}`, x + 90, y + h * 0.28);
    const jx = x + w * 0.54, jw = w * 0.33; art.drawJar(g, { x: jx, y: y + h * 0.25 + drawerOpen * 10, w: jw, h: h * 0.5, slots: jar, t });
    return { slots: [0, 1, 2].map((n) => ({ x: jx + jw * (n + 0.5) / 3, y: y + h / 2 })) };
  }

  // The cat, big and still. One paw moves: two waves, then a rest.
  v.drawMenu = () => {
    const { play, S, t } = v, W = play.w / S, H = play.h / S, beat = t % 4.2;
    const paw = beat < 2 ? (1 - Math.cos(beat * Math.PI * 2)) / 2 : 0, z = Math.min(H * 0.8 / 170, W * 0.8 / 190);
    fresh();
    c.save(); c.beginPath(); c.rect(play.x, play.y, play.w, play.h); c.clip(); c.translate(play.x, play.y); c.scale(S, S);
    art.drawWorld(c, { w: W, h: H, camY: 0, t, scale: dpr * S, place: 'lane', progress: 0, light: 1, pathX: W / 2, pathHalf: 112 });
    c.translate(W / 2 - 14 * z, H * 0.985); c.scale(z, z);
    art.drawCat(c, { x: 0, y: 0, t, paw, waving: false, scale: 1 });
    c.restore();
    frameOnly('lane');
  };
  function frameOnly(place) {
    const { w, h, play, left, top, t } = v;
    if (art.drawFrame) art.drawFrame(c, { w, h, play, left, right: null, top, place, t });
    else { c.fillStyle = C.red; c.beginPath(); c.rect(0, 0, w, h); c.rect(play.x, play.y, play.w, play.h); c.fill('evenodd'); }
  }

  // Teaching prompt: the keys and what they do. At the foot of a wide picture, above the road on a tall one.
  // Beside the score on a short phone, where there is no other room (aside).
  function prompt(p, up, aside) {
    c.save();
    const pads = !document.getElementById('pads').hidden, fit = aside ? Math.min(142, v.free - 28) : v.play.w - 60; let size = v.wide ? 24 : v.play.w < 420 && p.text.length > 16 ? 17 : 20;
    do c.font = `${size}px ${SHOW}`; while (c.measureText(p.text).width > fit && --size > 10);
    // the thumb buttons already show the key
    const keys = pads ? [] : p.keys, kw = keys.length ? 8 + keys.length * 37 : 0, w = c.measureText(p.text).width + kw + 28, { play } = v, x = aside ? play.x + play.w - 10 - w / 2 : play.x + play.w / 2, by = up || play.y + play.h - (pads && play.w < w + 212 ? 139 : 34);
    v.blocks.push({ l: x - w / 2, r: x + w / 2, t: by - 24, b: by + 24 });
    c.fillStyle = C.key; c.fillRect(x - w / 2, by - 24, w, 48);
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = C.light;
    c.fillText(p.text, x - w / 2 + kw + 14, by + 1);
    keys.forEach((key, n) => {
      const down = (v.t + n * 0.45) % 0.9 < 0.2 ? 3 : 0, kx = x - w / 2 + 28 + n * 37, ky = by + 1 + down; // the key goes down, as yours should
      c.fillStyle = C.yellow; c.fillRect(kx - 16, by - 16 + down, 32, 32 - down);
      c.fillStyle = C.key; c.textAlign = 'center';
      if (key.length === 1) return c.fillText(key, kx, ky);
      const q = key === 'left' ? -1 : 1;
      c.beginPath(); c.moveTo(kx + 9 * q, ky); c.lineTo(kx - 6 * q, ky - 9); c.lineTo(kx - 6 * q, ky + 9); c.closePath(); c.fill();
    });
    c.restore();
  }
  return v;
}
