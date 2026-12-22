// Turns the state of a day into a picture. Owns the camera, shake, labels and the bars; art.js draws the things.
import * as art from './art.js';
import { target } from './sim.js';

const C = art.PAL;
const SHOW = `"${art.FONT}", "Arial Black", Impact, sans-serif`;
const TEXT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const HORIZON = 0.68; // how far down the screen the walker stands
const FX = { caught: 'caught', free: 'hit', park: 'park', split: 'park', cold: 'cold', gold: 'gold', push: 'push', win: 'win', lose: 'lose' };

export function createView(canvas) {
  const c = canvas.getContext('2d');
  const v = { w: 0, h: 0, S: 1, cam: 0, t: 0, touch: false, stride: 0, banner: null, prompt: null };
  let dpr = 1;

  v.resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    v.w = Math.max(200, window.innerWidth); v.h = Math.max(200, window.innerHeight);
    canvas.width = Math.round(v.w * dpr); canvas.height = Math.round(v.h * dpr);
    v.S = Math.min(v.w / 400, v.h / 660);
  };
  v.resize();
  const sx = (x) => v.w / 2 + (x - 200) * v.S;
  const sy = (y) => v.h * HORIZON - (y - v.cam) * v.S;

  v.reset = (s) => Object.assign(v, { cam: s.y, fx: [], words: [], shake: 0, jarShake: 0, flash: 0, flashColor: '#fff', open: 0, stride: 0, bubble: null, prompt: null, flying: null, toast: null, blocks: [] });
  v.reset({ y: 0 });

  const fx = (kind, x, y) => { v.fx = v.fx.slice(-20); v.fx.push({ kind, x, y, age: 0 }); };
  const word = (x, y, text, tone, big) => { v.words = v.words.slice(-3); v.words.push({ x, y, text, tone, big, age: 0 }); };

  v.onEvent = (e, s) => {
    const i = e.idea;
    if (FX[e.type]) fx(FX[e.type], ...(e.type === 'win' ? [200, s.length] : i && e.type !== 'cold' && e.type !== 'gold' && e.type !== 'free' ? [i.x, i.y] : [s.x, s.y]));
    if (e.type === 'caught') { v.shake = 9; word(s.x, s.y + 70, 'Caught!', 'red', true); }
    if (e.type === 'park') { v.shake = 4; word(i.x, i.y + 20, 'Parked for 14 days'); v.flying = { x: sx(i.x), y: sy(i.y), slot: e.slot, idea: i, age: 0 }; }
    if (e.type === 'split') { v.shake = 5; word(i.x, i.y + 30, 'It became two!', 'red', true); }
    if (e.type === 'full') { v.jarShake = 1; word(s.x, s.y + 70, 'The jar is full', 'red', true); }
    if (e.type === 'nothing') word(s.x, s.y + 66, e.boss ? 'The cat won\'t fit' : 'Nothing close enough');
    if (e.type === 'cold') v.toast = { text: 'Cold +50', tone: 'paper', age: 0 };
    if (e.type === 'gold') { v.flash = 0.5; v.flashColor = C.gold; v.toast = { text: 'Gold +300', tone: 'dark', age: 0 }; }
    if (e.type === 'tell') fx('wave', s.boss.x, s.boss.y);
    if (e.type === 'wave') v.shake = 6;
    if (e.type === 'line') { v.bubble = { text: e.text, age: 0 }; fx('hit', s.boss.x, s.boss.y); }
    if (e.type === 'win') { v.flash = 0.7; v.flashColor = C.light; }
    if (e.type === 'lose') { v.shake = 14; v.flash = 0.4; v.flashColor = C.red; }
  };

  v.advance = (s, dt, slow) => {
    v.t += dt;
    v.cam += (s.y - v.cam) * Math.min(1, dt * 10);
    v.stride += s.over ? 0 : s.vy * dt * slow;
    v.shake = Math.max(0, v.shake - dt * 26);
    v.jarShake = Math.max(0, v.jarShake - dt * 2.5);
    v.flash = Math.max(0, v.flash - dt * 1.6);
    if (s.over === 'won') v.open = Math.min(1, v.open + dt * 2.4);
    if (s.pushing && !s.over && (v.dust = (v.dust || 0) + dt) > 0.14) { v.dust = 0; fx('push', s.x, s.y - 14); }
    for (const list of [v.fx, v.words]) for (const o of list) o.age += dt;
    v.fx = v.fx.filter((f) => f.age < 0.9);
    v.words = v.words.filter((w) => w.age < 1.5);
    if (v.bubble) v.bubble.age += dt;
    if (v.toast && (v.toast.age += dt) > 1.6) v.toast = null;
    if (v.flying && (v.flying.age += dt * 2.6) > 1) v.flying = null;
  };

  // Move a box by the shortest way that clears every block (walker, cat, bars), staying on screen.
  function clear(x, y, w, h) {
    const hit = (px, py) => v.blocks.find((b) => px - w / 2 < b.r && px + w / 2 > b.l && py - h / 2 < b.b && py + h / 2 > b.t);
    if (!hit(x, y)) return [x, y];
    let best = null, bd = Infinity;
    const xs = [x], ys = [y];
    for (const b of v.blocks) { xs.push(b.l - w / 2 - 2, b.r + w / 2 + 2); ys.push(b.t - h / 2 - 2, b.b + h / 2 + 2); }
    for (const px of xs) for (const py of ys) {
      if (px < w / 2 + 14 || px > v.w - w / 2 - 14 || py < h / 2 + 8 || py > v.h - h / 2 - 8 || hit(px, py)) continue;
      const d = Math.abs(px - x) + Math.abs(py - y);
      if (d < bd) { bd = d; best = [px, py]; }
    }
    return best || [x, y];
  }

  // A paper slip in screen pixels, wrapped, inside the canvas, never over a block. Returns { x, y, h }.
  function slip(text, x, y, { size = 14, font = SHOW, weight = 400, tone = 'paper', max = 230, alpha = 1, above = false, fixed = false } = {}) {
    c.save(); c.globalAlpha = alpha;
    c.font = `${weight} ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    max = Math.min(max, v.w - 44);
    const lines = []; let line = '';
    for (const wd of String(text).split(' ')) {
      const next = line ? `${line} ${wd}` : wd;
      if (line && c.measureText(next).width > max) { lines.push(line); line = wd; } else line = next;
    }
    lines.push(line);
    const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 18, lh = size * 1.28, h = lines.length * lh + 9;
    if (above) y -= h / 2;
    x = Math.max(w / 2 + 14, Math.min(v.w - w / 2 - 14, x));
    if (!fixed) [x, y] = clear(x, y, w, h);
    c.fillStyle = tone === 'red' ? C.red : tone === 'dark' ? C.key : C.light;
    c.strokeStyle = C.key; c.lineWidth = 2;
    c.beginPath(); c.rect(x - w / 2, y - h / 2, w, h); c.fill(); c.stroke();
    c.fillStyle = tone === 'paper' ? C.key : C.light;
    lines.forEach((l, i) => c.fillText(l, x, y - h / 2 + 5 + lh * (i + 0.5)));
    c.restore();
    v.blocks.push({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 }); // later text keeps off this one
    return { x, y, h };
  }

  v.draw = (s, { hud = true, labels = true } = {}) => {
    const { w, h, S, t } = v, night = s.place === 'night', b = s.boss;
    const W = w / S, H = h / S, camY = v.cam - H * (1 - HORIZON), light = Math.max(0, 1 - s.time / s.total);
    // world position -> canvas world units, y down
    const X = (x) => W / 2 + x - 200, Y = (y) => H - (y - camY);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.save();
    if (v.shake > 0) c.translate(Math.sin(t * 71) * v.shake * 0.5, Math.cos(t * 83) * v.shake * 0.5);
    c.scale(S, S);
    art.drawWorld(c, { w: W, h: H, camY, t, place: s.place, progress: s.y / s.length, light, pathX: W / 2, pathHalf: s.half });
    const nearEnd = s.length < camY + H * 0.86;
    // while the real sign is still above the screen, the door's name hangs at the top instead
    const [px, py, pw] = panel(), pinY = px + pw < w / 2 - 110 * S ? 44 : py + 70 + 26;
    const signTop = sy(s.length + 14) - 212 * S, pinned = b.on && !s.over && signTop < (hud ? pinY - 22 : 0);
    if (nearEnd) art.drawDoor(c, { x: X(200), y: Y(s.length + 14), t, label: pinned ? '' : s.set.door, open: v.open });
    if (night) art.drawLantern(c, { w: W, h: H, x: X(s.x), y: Y(s.y), r: 150, t });

    const tgt = target(s), top = camY + H * 0.84;
    const shown = s.ideas.filter((i) => (i.state === 'waiting' || i.state === 'awake') && i.y < top && i.y > camY - 40);
    if (b.on || nearEnd) {
      const seat = b.on ? b.x : 200 + s.half + 60;
      art.drawCat(c, { x: X(seat), y: Y(b.y - 40), t, paw: b.on ? (b.wave ? 1 : b.tell) : 0, waving: b.on && (b.wave > 0 || b.tell > 0), scale: 0.72 });
    }
    let puller = null;
    for (const i of shown) if (i.force > 12 && (!puller || i.force > puller.force)) puller = i;
    const rope = s.over ? null : b.on && b.wave ? { x: X(b.x), y: Y(b.y) } : puller ? { x: X(puller.x), y: Y(puller.y) } : null;
    for (const i of shown) {
      if (i === tgt && s.jar.length < 3 && !s.over) {
        c.strokeStyle = night ? C.light : C.key; c.lineWidth = 2.5; c.setLineDash([7, 6]); c.lineDashOffset = -t * 20;
        c.beginPath(); c.arc(X(i.x), Y(i.y), i.r + 13, 0, 6.29); c.stroke(); c.setLineDash([]);
      }
      art.drawIdea(c, { x: X(i.x), y: Y(i.y), t: t + i.phase, shape: i.shape, size: i.size, theme: i.theme, move: i.move, pull: i.pull, state: i.touching ? 'caught' : 'live', alpha: 0.25 + 0.75 * i.reveal });
    }
    if (!(s.over === 'won' && v.open > 0.7)) art.drawWalker(c, { x: X(s.x), y: Y(s.y - 15), t, pushing: s.pushing, heldBy: rope, focus: s.focus });
    for (const f of v.fx) art.drawFx(c, { kind: f.kind, x: X(f.x), y: Y(f.y), age: f.age });
    c.restore();
    if (v.flash > 0) { c.globalAlpha = v.flash; c.fillStyle = v.flashColor; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }

    if (labels) {
      const edge = h * 0.19 + 12;
      const wx = sx(s.x), wy = sy(s.y), catUp = b.on || nearEnd;
      v.blocks = [{ l: wx - 24 * S, r: wx + 24 * S, t: wy - 38 * S, b: wy + 34 * S }];
      if (hud) v.blocks.push({ l: px, r: px + pw, t: 0, b: py + 70 });
      if (catUp) { const kx = sx(b.on ? b.x : 200 + s.half + 60), ky = sy(b.y - 40); v.blocks.push({ l: kx - 62 * S, r: kx + 96 * S, t: ky - 128 * S, b: ky + 6 * S }); }
      if (pinned) {
        const p = slip(s.set.door, w / 2, pinY, { size: 20, max: 300, fixed: true });
        v.blocks.push({ l: p.x - 120, r: p.x + 120, t: p.y - p.h / 2, b: p.y + p.h / 2 });
      } else if (b.on) v.blocks.push({ l: sx(200) - 92 * S, r: sx(200) + 92 * S, t: signTop, b: signTop + 80 * S });
      // most important first: each text moves off the ones before it
      if (v.banner && !s.over && s.time < 4) {
        const { h: bh } = slip(v.banner.title, w / 2, edge + 14, { size: 19, tone: 'dark', max: 320 });
        if (v.banner.text) slip(v.banner.text, w / 2, edge + 14 - bh / 2 + bh + 24, { size: 15, font: TEXT, weight: 600, max: 330 });
      }
      if (v.prompt && !s.over) prompt(v.prompt, sx(s.x), sy(s.y));
      for (const i of shown) {
        const y = sy(i.y) - (i.r + 12) * S - 10;
        if (i.reveal < 0.5 || y < edge || (night && Math.hypot(i.x - s.x, i.y - s.y) > 210)) continue;
        const at = slip(i.name, sx(i.x), y, { size: 14, tone: i.touching ? 'red' : 'paper' });
        if (i === tgt && i.pitch && !s.over) slip(i.pitch, at.x, at.y - at.h / 2 - 1, { size: 13, font: TEXT, weight: 600, max: 190, above: true });
      }
      if (b.on && v.bubble && !s.over) slip(v.bubble.text, sx(b.x), sy(b.y - 40) - 122 * S, { size: 15, max: 180, above: true });
      for (const q of v.words) slip(q.text, sx(q.x), sy(q.y) - q.age * 34, { size: q.big ? 17 : 14, tone: q.tone, max: 280, alpha: Math.min(1, (1.5 - q.age) * 3) });
    }
    if (hud) bars(s);
    if (hud && v.toast) {
      // right under the jar, moving down if the door's name, the cat or the walker is there
      const [px, py, pw] = panel(), q = v.toast;
      slip(q.text, px + pw - 58, py + 88, { size: 15, tone: q.tone, alpha: Math.max(0, Math.min(1, (1.6 - q.age) * 4)) });
    }
    if (v.flying) {
      const f = v.flying, e = f.age * f.age, [jx, jy, jw] = jarBox();
      c.save(); c.scale(S, S);
      art.drawIdea(c, { ...f.idea, name: null, x: (f.x + (jx + jw * (f.slot + 0.5) / 3 - f.x) * e) / S, y: (f.y + (jy + 28 - f.y) * e) / S, t, state: 'live', alpha: 1 - e * 0.4, size: e > 0.5 ? 1 : f.idea.size });
      c.restore();
    }
  };

  // The cat on the title screen, on its own small canvas. Wide: with room for the rays when it opens its eyes.
  v.drawTitleCat = (el, dt) => {
    const cw = el.clientWidth, ch = el.clientHeight;
    if (!cw || !ch) return;
    v.t += dt;
    const g = el.getContext('2d'), big = cw > 220, pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
    // two waves, then a rest
    const beat = v.t % 3.4, paw = beat < 2 ? (1 - Math.cos(beat * Math.PI * 2)) / 2 : 0;
    const [uw, uh, left] = big ? [310, 252, 150] : [200, 190, 78];
    const k = Math.min(cw / uw, ch / uh);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.scale(k, k);
    art.drawCat(g, { x: left + (cw / k - uw) / 2, y: ch / k - 7, t: v.t, paw, waving: big && beat < 2, scale: 1 });
  };

  // Focus, the sun against your progress, and the jar. Left on wide screens, so the sun in the sky stays visible.
  const panel = () => { const wide = Math.min(v.w - 20, 470); return [v.w > 760 ? 18 : (v.w - wide) / 2, v.w > 760 ? 18 : 10, wide]; };
  const jarBox = () => { const [x, y, wide] = panel(); return [x + wide - 124, y + 7, 116]; };
  function bars(s) {
    const { t } = v, [x, y, wide] = panel(), bx = x + 64, bar = wide - 64 - 138;
    const box = (px, py, bw, bh, fill) => { c.fillStyle = fill; c.fillRect(px, py, bw, bh); };
    const dot = (px, r, fill) => { c.fillStyle = fill; c.strokeStyle = C.key; c.lineWidth = 2; c.beginPath(); c.arc(px, y + 49, r, 0, 6.29); c.fill(); c.stroke(); };
    c.fillStyle = C.light; c.strokeStyle = C.key; c.lineWidth = 3;
    c.beginPath(); c.rect(x, y, wide, 68); c.fill(); c.stroke();
    c.fillStyle = C.key; c.font = `13px ${SHOW}`; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText('Focus', x + 10, y + 21); c.fillText('Day', x + 10, y + 50);
    const f = Math.max(0, s.focus / 100), sun = Math.min(1, s.time / s.total), walked = s.y / s.length;
    box(bx - 2, y + 12, bar + 4, 18, C.key); box(bx, y + 14, bar, 14, '#cdb98a');
    box(bx, y + 14, bar * f, 14, s.focus < 30 && Math.sin(t * 14) > 0 ? C.yellow : C.red);
    box(bx, y + 46, bar, 6, C.key); box(bx, y + 47.5, bar * walked, 3, C.light);
    dot(bx + bar * sun, 9, sun > 0.8 ? C.red : C.yellow); dot(bx + bar * walked, 6, C.teal);
    const [jx, jy, jw] = jarBox();
    art.drawJar(c, { x: jx, y: jy, w: jw, h: 55, slots: [0, 1, 2].map((n) => (s.jar[n] ? { shape: s.jar[n].shape, theme: s.jar[n].theme, days: s.jar[n].left, state: 'cooling' } : null)), shake: v.jarShake, t });
  }

  // Teaching prompt under the walker: a key and what it does.
  function prompt(p, x, y) {
    let by = Math.min(y + 58, v.h - 32);
    const pulse = 1 + Math.sin(v.t * 9) * 0.07;
    c.save();
    c.font = `18px ${SHOW}`;
    const kw = p.key ? 44 : 0, w = c.measureText(p.text).width + kw + 28;
    x = Math.max(w / 2 + 12, Math.min(v.w - w / 2 - 12, x));
    [x, by] = clear(x, by, w, 48);
    v.blocks.push({ l: x - w / 2, r: x + w / 2, t: by - 24, b: by + 24 });
    c.fillStyle = C.key; c.strokeStyle = C.light; c.lineWidth = 2;
    c.beginPath(); c.rect(x - w / 2, by - 24, w, 48); c.fill(); c.stroke();
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = C.light;
    c.fillText(p.text, x - w / 2 + kw + 14, by + 1);
    if (p.key) {
      c.translate(x - w / 2 + 28, by); c.scale(pulse, pulse);
      c.fillStyle = C.yellow; c.fillRect(-16, -16, 32, 32);
      c.fillStyle = C.key; c.textAlign = 'center'; c.fillText(p.key, 0, 1);
    }
    c.restore();
  }
  return v;
}
