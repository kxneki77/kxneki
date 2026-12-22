// kxneki art: each screen is one printed matchbox label.
//
// Hiroshige prints (public domain, The Met, see public/img/CREDITS.md) fill the top of each label, reduced to its
// inks. Everything that moves, and the frame, road, panels, cat, gate and ideas, is drawn here in code.
// House rules: coloured stock and three flat inks a place. Tone comes from dots and cut lines, never a gradient.
// Lines are heavier on the lower right. Colour plates slip a little against the key plate.
//
// Conventions (GAME.md "Drawing and sound contract"):
// - ctx is already scaled so 1 unit = 1 world unit. x, y are wherever you want the thing on that ctx.
// - t is seconds. drawWorld runs first each frame; it remembers place and light for the others.
// - camY is the distance up the path at the BOTTOM edge of the view: screenY = h - (worldY - camY).

const TAU = Math.PI * 2;
const HAS_DOM = typeof document !== 'undefined';
const RM = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const calm = () => (RM.matches ? 0.25 : 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;

export const PAL = {
  key: '#241715', light: '#f7e3b0', red: '#d43a26', yellow: '#f2b01e', teal: '#17695f', blue: '#22508a',
  pink: '#e8877a', green: '#5f8f2f', orange: '#e57420', grey: '#a79f92', greyDark: '#6b645c', gold: '#f7bd22',
  places: {
    //        paper: the coloured stock   tone: rays   mid/dark: scenery inks   path: the road   edge: accent ink
    lane:   { paper: '#f1dba3', tone: '#f1dba3', mid: '#e8a823', dark: '#1b2638', path: '#e8a823', edge: '#cf3b22', sky: '#f1dba3', sun: '#cf3b22', key: '#1b2638' },
    market: { paper: '#f7dfb0', tone: '#f7dfb0', mid: '#dd5540', dark: '#2a1522', path: '#dd5540', edge: '#2f8a7e', sky: '#f7dfb0', sun: '#dd5540', key: '#2a1522' },
    rain: { paper: '#e9ecd6', tone: '#e9ecd6', mid: '#ef8a78', dark: '#15233f', path: '#ef8a78', edge: '#2f69a6', sky: '#e9ecd6', sun: '#ef8a78', key: '#15233f' },
    night: { paper: '#a8bfd2', tone: '#a8bfd2', mid: '#f2c550', dark: '#13162f', path: '#f2c550', edge: '#3f4690', sky: '#a8bfd2', sun: '#f2c550', key: '#13162f' },
    stairs: { paper: '#f3e7c8', tone: '#f3e7c8', mid: '#e25a2c', dark: '#1f2a22', path: '#e25a2c', edge: '#2f6e4e', sky: '#f3e7c8', sun: '#e25a2c', key: '#1f2a22' },
  },
  themes: {
    money: ['#f2b01e', '#d43a26'], tools: ['#22508a', '#f2b01e'], fame: ['#d43a26', '#f2b01e'],
    comfort: ['#e8877a', '#17695f'], newness: ['#4f9440', '#f2b01e'], people: ['#e57420', '#22508a'],
  },
};
const PLACES = ['lane', 'market', 'rain', 'night', 'stairs'];
const THEMES = ['money', 'tools', 'fame', 'comfort', 'newness', 'people'];
const SHAPES = ['gem', 'box', 'bird', 'rocket', 'fruit', 'lantern', 'book', 'phone', 'kite', 'fish'];

// ---------- lettering ----------
export const FONT = 'Dela Kx';
const FF = `"${FONT}", "Arial Black", Impact, sans-serif`;
export const ready = (async () => {
  if (!HAS_DOM || typeof FontFace === 'undefined') return false;
  try {
    const f = new FontFace(FONT, `url(${new URL('../fonts/dela-kx.woff2', import.meta.url)})`);
    document.fonts.add(f);
    await f.load();
    clearCaches();
    return true;
  } catch { return false; }
})();

// ---------- print shop: paths, inks, sprites ----------
function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
}
function hash(i, j, k) {
  let q = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(k | 0, 1274126177);
  q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296;
}
// straight knife cuts
function cut(...p) { const o = new Path2D(); o.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) o.lineTo(p[i], p[i + 1]); o.closePath(); return o; }
// round shape cut by hand: slightly uneven, never a perfect circle
function blob(cx, cy, rx, ry = rx, seed = 1, j = 0.035, n = 11) {
  const r = rng(seed), o = new Path2D(), xs = [], ys = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 + (r() - 0.5) * 2 * j; xs.push(cx + Math.cos(a) * rx * k * 1.03); ys.push(cy + Math.sin(a) * ry * k * 1.03); }
  o.moveTo((xs[n - 1] + xs[0]) / 2, (ys[n - 1] + ys[0]) / 2);
  for (let i = 0; i < n; i++) { const m = (i + 1) % n; o.quadraticCurveTo(xs[i], ys[i], (xs[i] + xs[m]) / 2, (ys[i] + ys[m]) / 2); }
  o.closePath(); return o;
}
function svg(d) { return new Path2D(d); }
function join(...ps) { const o = new Path2D(); for (const p of ps) o.addPath(p); return o; }

function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
let speck = null, plate = null;
function speckle() {
  if (speck) return speck;
  speck = newCanvas(256, 256); const g = speck.getContext('2d'), r = rng(77);
  for (let i = 0; i < 520; i++) { g.globalAlpha = 0.25 + r() * 0.6; const s = 0.5 + r() * r() * 2.1; g.beginPath(); g.ellipse(r() * 256, r() * 256, s, s * (0.5 + r() * 0.5), r() * 3, 0, TAU); g.fill(); }
  g.globalAlpha = 0.35; g.lineWidth = 0.7;
  for (let i = 0; i < 9; i++) { const x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 26 - 13, y + r() * 26 - 13); g.stroke(); }
  return speck;
}
const MX = 1.7, MY = 1.2; // how far the colour plates slip against the key plate
// one pull of one ink: filled flat, off register, with worn specks where the paper shows
function ink(g, color, path, dx = MX, dy = MY, wear = 1) {
  const c = g.canvas, m = g.getTransform();
  if (!wear) { g.save(); g.translate(dx, dy); g.fillStyle = color; g.fill(path); g.restore(); return; }
  if (!plate) plate = newCanvas(1, 1);
  plate.width = c.width; plate.height = c.height;
  const q = plate.getContext('2d');
  q.setTransform(m); q.translate(dx, dy); q.fillStyle = color; q.fill(path);
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-out'; q.globalAlpha = wear;
  q.fillStyle = q.createPattern(speckle(), 'repeat'); q.fillRect(0, 0, c.width, c.height);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(plate, 0, 0); g.restore();
}
function line(g, color, path, lw) { g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(path); }
// dot mesh: the only shading a cheap press has. Dots grow from (x0,y0) to (x1,y1).
function mesh(g, color, path, x0, y0, x1, y1, R = 1.2, sp = 3.3) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy, T = g.getTransform(), W = g.canvas.width / T.a, H = g.canvas.height / T.a, r = Math.ceil((W + H) * 0.36 / sp) * sp, mx = W / 2 - T.e / T.a, my = H / 2 - T.f / T.a, X0 = -T.e / T.a, Y0 = -T.f / T.a;
  g.save(); g.clip(path); g.fillStyle = color; g.beginPath();
  for (let i = -r; i < r; i += sp) for (let j = -r; j < r; j += sp) {
    const x = mx + (i - j) * 0.7071, y = my + (i + j) * 0.7071, k = ((x - x0) * dx + (y - y0) * dy) / L; if (k <= 0.04 || x < X0 || y < Y0 || x > X0 + W || y > Y0 + H) continue;
    const q = R * Math.min(1, k); g.moveTo(x + q, y); g.arc(x, y, q, 0, TAU);
  }
  g.fill(); g.restore();
}
// flat printed cloud: stacked bars with round ends

let PANELS = null, laneKey = '';
let S = 2, CACHE = new Map();
function clearCaches() { laneKey = ''; if (PANELS) PANELS.clear(); CACHE.clear(); }
function build(w, h, ax, ay, scale, draw) {
  const c = newCanvas(w * scale, h * scale), g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, ax * scale, ay * scale); draw(g);
  return { c, w, h, ax, ay };
}
function put(ctx, s, x, y, sc = 1) { ctx.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, s.w * sc, s.h * sc); }
let INKS = 0;
function sprite(id, w, h, ax, ay, draw) { if (INKS) id = id + 'i' + INKS; let s = CACHE.get(id); if (!s) { s = build(w, h, ax, ay, S, draw); CACHE.set(id, s); } return s; }

let place = 0, light = 1;

// ---------- the world ----------
const TINTS = (() => {
  const day = [[1, 255, 255, 255], [0.6, 255, 240, 208], [0.3, 252, 200, 152], [0.12, 238, 156, 132], [0, 176, 118, 150]];
  const nite = [[1, 255, 255, 255], [0.5, 232, 220, 240], [0, 150, 140, 200]];
  const mk = (st) => Array.from({ length: 65 }, (_, i) => {
    const l = i / 64; let a = st[0], b = st[st.length - 1];
    for (let q = 0; q < st.length - 1; q++) if (l <= st[q][0] && l >= st[q + 1][0]) { a = st[q]; b = st[q + 1]; }
    const k = a[0] === b[0] ? 0 : (a[0] - l) / (a[0] - b[0]);
    return `rgb(${[1, 2, 3].map((n) => Math.round(lerp(a[n], b[n], k))).join(',')})`;
  });
  return [mk(day), mk(nite)];
})();
function setPlace(name) { let i = PLACES.indexOf(name); if (i < 0) i = 0; place = i; }

export function drawWorld(ctx, o) {
  const { w, h, camY = 0, t = 0, pathX = 200, pathHalf = 46 } = o;
  setPlace(o.place); light = clamp(o.light ?? 1, 0, 1);
  const want = clamp(o.scale || ctx.getTransform().a || ctx.canvas.width / w, 0.5, 6);
  if (Math.abs(want - S) > 0.002) { S = want; clearCaches(); }
  riseSun(o.mult || 1, t);
  laneWorld(ctx, w, h, camY, light, pathX, pathHalf, t);
}

// night: two flat rings of dark around the walker's light
export function drawLantern(ctx, { w, h, x, y, r = 120, t = 0 }) {
  ctx.save(); ctx.beginPath(); const y0 = Math.round(h * LBL[place].hz) + 3; ctx.rect(0, y0, w, h - y0); ctx.clip();
  const k = 1 + Math.sin(t * 5) * 0.012 * calm();
  for (let q = 0; q < 2; q++) {
    const R = r * k * (q ? 1.14 : 1); ctx.fillStyle = q ? 'rgba(19,22,47,.6)' : 'rgba(19,22,47,.34)'; ctx.beginPath(); ctx.rect(0, y0, w, h - y0);
    ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU, true);
    ctx.closePath(); ctx.fill('evenodd');
  }
  ctx.restore();
}

// ---------- the walker ----------
let wPhase = 0, wLast = 0, wLean = 0, wPush = 0;
export function drawWalker(ctx, { x, y, t = 0, pushing, heldBy, caught, focus = 100, scale = 1, mult = 1 }) {
  labelWalker(ctx, x, y, t, pushing, heldBy, focus, scale, caught, clamp((mult - 1) / 4, 0, 1));
}

// ---------- the ideas ----------
export function ideaRadius(size) { return size >= 3 ? 27 : size >= 2 ? 22 : 17; }
function raysSprite() { return sprite(1510, 140, 140, 70, 70, (g) => { const p = new Path2D(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, d = 0.13; p.addPath(cut(Math.cos(a) * 24, Math.sin(a) * 24, Math.cos(a - d) * 62, Math.sin(a - d) * 62, Math.cos(a + d) * (i % 2 ? 62 : 54), Math.sin(a + d) * 60)); } line(g, PAL.key, p, 4); ink(g, PAL.gold, p); }); }

export function drawIdea(ctx, { x, y, t = 0, shape, size = 2, theme, move, pull = 3, state = 'live', alpha = 1, name, scale = 1 }) {
  if (alpha > 0) labelIdea(ctx, x, y, t, shape, size, theme, move, pull, state === 'touch' || state === 'touching' ? 'caught' : state === 'parking' ? 'parked' : state, alpha, scale);
}
let mctx = null; function measurer() { return mctx || (mctx = newCanvas(4, 4).getContext('2d')); }

// ---------- the cat ----------
// origin = middle of its base. About 170 units tall at scale 1.
const CAT = {
  body(g) {
    const tail = svg('M-44 -10Q-78 -10 -76 -42Q-74 -58 -62 -53Q-64 -30 -42 -30Z'), b = svg('M-30 -84Q-54 -52 -52 -14Q-52 0 -40 0L42 0Q54 0 53 -14Q56 -54 34 -84Z');
    bold(g, tail, 3.4); g.fillStyle = PAL.key; g.fill(tail); line(g, PAL.light, svg('M-73 -39L-62 -38M-73 -29L-62 -26M-66 -17L-58 -22'), 2.6);
    bold(g, b, 3.4); ink(g, PAL.light, b, 0, 0, 0);
    g.save(); g.clip(b); ink(g, PAL.red, svg('M60 -74Q24 -72 30 -44Q38 -22 62 -24Z')); ink(g, PAL.key, svg('M-60 -36Q-34 -42 -31 -20Q-32 0 -60 4Z'), 1, 0.5, 0.6); line(g, PAL.light, svg('M-50 -27L-40 -29M-50 -20L-37 -22M-50 -13L-38 -14'), 2.2); strokes(g, PAL.key, [[49, -50, 45, -30, 2], [44, -46, 40, -24, 2], [50, -22, 42, -10, 2], [-20, -10, -12, -14, 1], [14, -13, 22, -9, 1], [-36, -62, -30, -50, -1], [-41, -52, -36, -41, -1], [34, -66, 38, -52, 1], [28, -70, 31, -58, 1], [-8, -13, -6, -4, 1], [2, -14, 1, -4, 0], [10, -12, 8, -5, 0]], 1.5); g.restore();
    const f = join(svg('M-38 1Q-40 -15 -24 -15Q-8 -15 -9 1Z'), svg('M9 1Q8 -15 24 -15Q40 -15 38 1Z')); g.fillStyle = PAL.light; g.fill(f); line(g, PAL.key, f, 4); line(g, PAL.key, svg('M-28 0V-7M-20 0V-7M20 0V-7M28 0V-7'), 2.8);
    const p = svg('M-30 -44Q-29 -58 0 -58Q29 -58 30 -44L30 -30Q29 -17 0 -17Q-29 -17 -30 -30Z'); line(g, PAL.key, p, 5.4); ink(g, PAL.yellow, p); line(g, PAL.key, svg('M-25 -44Q-24 -53 0 -53Q24 -53 25 -44L25 -31Q24 -22 0 -22Q-24 -22 -25 -31Z'), 1.5); g.fillStyle = PAL.key; g.font = `15.5px ${FF}`; g.textAlign = 'center'; g.fillText('NEW', 1, -31.5);
    const h = svg('M-50 -56Q-44 -66 -34 -58Q-24 -51 -28 -42Q-35 -36 -47 -43Z'); g.fillStyle = PAL.light; g.fill(h); line(g, PAL.key, h, 4); line(g, PAL.key, svg('M-32 -53L-27 -51M-34 -46L-28 -45'), 2.4);
    const c = svg('M-34 -87Q0 -66 38 -87L39 -72Q0 -54 -36 -72Z'); line(g, PAL.key, c, 5); ink(g, PAL.teal, c); const bell = blob(0, -62, 8.5, 8.5, 5); line(g, PAL.key, bell, 5); ink(g, PAL.yellow, bell); line(g, PAL.key, svg('M-7 -62H7M0 -60V-55'), 2.4);
  },
  head(g, open) { // origin = neck
    const o = svg('M-49 -30Q-54 -62 -49 -92Q-35 -88 -23 -74Q0 -80 23 -74Q35 -88 49 -92Q54 -62 49 -30Q44 5 0 6Q-44 5 -49 -30Z');
    bold(g, o, 3.4); ink(g, PAL.light, o, 0, 0, 0); g.save(); g.clip(o);
    ink(g, PAL.red, svg('M6 -96L60 -98L60 -46Q36 -40 22 -54Q10 -64 6 -96Z')); ink(g, PAL.key, svg('M-60 -98L-24 -96Q-20 -72 -33 -60Q-46 -54 -60 -58Z'), 1, 0.5, 0.6); strokes(g, PAL.key, [[46, -34, 38, -14, 3, 1.8], [42, -30, 33, -9, 3, 1.5], [46, -48, 42, -38, 1], [-46, -26, -40, -10, -2], [-42, -20, -35, -6, -2], [-14, 1, -4, 4, 1], [6, 4, 16, 1, 1], [30, -74, 40, -62, 1], [24, -72, 33, -60, 1]], 1.5); strokes(g, PAL.light, [[-44, -84, -36, -70, 1], [-34, -72, -30, -62, 1], [-46, -70, -40, -61, 1]], 1.4); line(g, PAL.key, svg('M-7 -77L-6 -65M0 -78L0 -62M7 -77L6 -65'), 3.4); g.restore();
    ink(g, PAL.pink, join(cut(-44, -82, -29, -68, -42, -60), cut(44, -82, 29, -68, 42, -60)), 0, 0); line(g, PAL.key, o, 3.2);
    if (open) for (const q of [-1, 1]) { const e = blob(q * 21, -38, 13.5, 14.5, 4 + q); g.fillStyle = PAL.light; g.fill(e); line(g, PAL.key, e, 4.6); ink(g, PAL.yellow, blob(q * 21, -38, 11, 12, 3), 0.6, 0.4); g.fillStyle = PAL.key; g.fill(blob(q * 20, -38, 3.8, 10, 2)); g.fillStyle = PAL.light; g.fill(blob(q * 20 - 2, -43, 1.7, 2.2, 2)); } else { g.fillStyle = PAL.key; g.fill(svg('M-34 -32Q-21 -52 -8 -32Q-21 -42 -34 -32ZM34 -32Q21 -52 8 -32Q21 -42 34 -32Z')); line(g, PAL.key, svg('M-34 -32Q-21 -50 -8 -32M34 -32Q21 -50 8 -32'), 2.4); }
    ink(g, PAL.red, cut(-7, -25, 7, -25, 0, -17), 0.4, 0.4); line(g, PAL.key, cut(-7, -25, 7, -25, 0, -17), 2);
    if (open) { const mo = svg('M-15 -14Q0 -9 15 -14Q13 3 0 3Q-13 3 -15 -14Z'); g.fillStyle = PAL.red; g.fill(mo); line(g, PAL.key, mo, 3.6); g.fillStyle = PAL.light; g.fill(cut(-10, -12, -5, -11, -8, -6)); g.fill(cut(10, -12, 5, -11, 8, -6)); } else line(g, PAL.key, svg('M0 -17Q-2 -8 -14 -11M0 -17Q2 -8 14 -11'), 3.6);
    line(g, PAL.key, svg('M-34 -22L-62 -28M-34 -16L-62 -15M-33 -10L-58 -3M34 -22L62 -28M34 -16L62 -15M33 -10L58 -3'), 2.2); strokes(g, PAL.red, [[-40, -10, -35, -5, 0, 1.6], [-35, -11, -30, -5, 0, 1.6], [31, -5, 36, -11, 0, 1.6], [36, -5, 41, -10, 0, 1.6]]);
  },
  arm(g) { // shoulder at 0,0: a full round haunch, outlined all the way
    const a = svg('M-12 -66Q-13 -40 -18 -16Q-23 4 -14 15Q-2 26 12 18Q24 8 20 -14Q15 -40 13 -66Z'); bold(g, a, 3.4); g.fillStyle = PAL.light; g.fill(a);
    ink(g, PAL.red, svg('M-14 -40Q2 -45 16 -38L17 -18Q0 -25 -16 -19Z')); strokes(g, PAL.key, [[13, -60, 14, -46, 1], [9, -58, 10, -48, 1], [16, -12, 13, 9, 3, 1.9], [11, -10, 8, 8, 2], [-9, -58, -10, -48, -1]], 1.5);
  },
  paw(g) { const p = svg('M-15 8Q-26 -8 -21 -26Q-13 -39 0 -37Q14 -39 21 -26Q26 -8 14 8Q0 14 -15 8Z'); bold(g, p, 3.4); ink(g, PAL.light, p, 0, 0, 0); const q = join(blob(0, -9, 10, 7.6, 2), blob(-12, -23, 4.2, 5, 3), blob(0, -28, 4.2, 5, 4), blob(12, -23, 4.2, 5, 5)); ink(g, PAL.red, q, 0.7, 0.5); line(g, PAL.key, q, 1.6); },
  back(g) { const p = svg('M-15 8Q-28 -8 -23 -28Q-14 -41 0 -39Q15 -41 23 -28Q28 -8 14 8Q0 14 -15 8Z'); bold(g, p, 3.4); ink(g, PAL.light, p, 0, 0, 0); strokes(g, PAL.key, [[18, -26, 17, -8, 2], [12, -24, 12, -10, 2], [-17, -20, -14, -6, -2]], 1.5); line(g, PAL.key, svg('M-8 -36L-7 -22M8 -36L7 -22'), 4); },
};
function catPart(i, w, h, ax, ay, f) { return sprite(1520 + i, w, h, ax, ay, f); }
const headOpen = (g) => CAT.head(g, true), headShut = (g) => CAT.head(g, false);
const catBody = () => catPart(0, 164, 120, 92, 106, CAT.body), catHead = (o) => (o ? catPart(2, 144, 126, 72, 110, headOpen) : catPart(1, 144, 126, 72, 110, headShut)), catArm = () => catPart(3, 60, 110, 30, 80, CAT.arm), catPaw = () => catPart(4, 72, 72, 36, 50, CAT.paw), catBack = () => catPart(5, 72, 72, 36, 50, CAT.back);
const REST = 0.3; // how far out the arm leans when held high

// paw: 0 = held high, 1 = pulled fully down (the pull lands at 1). waving = true from the start of the swing.
export function drawCat(ctx, o) { onLabel(() => paintCat(ctx, o)); }
function paintCat(ctx, { x, y, t = 0, paw = 0, waving, scale = 1 }) {
  const m = calm(), p = clamp(paw, 0, 1), br = Math.sin(t * 2.2) * 0.012 * m;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  if (waving) { // the warning, seen before the pull lands: a thin printed ring behind the head
    ctx.strokeStyle = PAL.key; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, -98, lerp(74, 84, p), 0, TAU); ctx.stroke(); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -98, lerp(79, 92, p), 0, TAU); ctx.stroke();
  }
  ctx.save(); ctx.scale(1 + br, 1 - br); put(ctx, catBody(), 0, 0); ctx.restore();
  ctx.save(); ctx.translate(0, -80); ctx.rotate(waving ? 0.1 * p : Math.sin(t * 1.1) * 0.03 * m); put(ctx, catHead(!!waving), 0, 0); ctx.restore();
  // the arm drops from the shoulder while the paw folds over at the wrist: palm, edge, then the back of the paw
  ctx.save(); ctx.translate(50, -50); ctx.rotate(lerp(REST, 1.12, p)); put(ctx, catArm(), 0, 0);
  ctx.translate(0, -64); ctx.rotate(lerp(-0.2, -1.05, p)); const z = waving ? 1.14 : 1, f = 1 - p * 1.95;
  ctx.scale(z, z * (f >= 0 ? Math.max(f, 0.3) : Math.min(f, -0.3))); put(ctx, f >= 0 ? catPaw() : catBack(), 0, 0); ctx.restore();
  ctx.restore();
}

// ---------- the door ----------
// origin = middle of the threshold. 104 wide, about 150 tall plus the sign.
function wrap2(text, max) { const s = String(text || ''); if (s.length <= max || !s.includes(' ')) return [s]; const w = s.split(' '); let best = [s], bl = 99; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), l = Math.max(a.length, b.length); if (l < bl) { bl = l; best = [a, b]; } } return best; }
let doorLabel = null, doorSign = null, doorS = 0;
export function drawDoor(ctx, o) { onLabel(() => paintDoor(ctx, o)); }
function paintDoor(ctx, { x, y, t = 0, label = '', open = 0 }) {
  const o = open === true ? 1 : clamp(+open || 0, 0, 1);
  const grain = (g, col, x0, y0, x1, y1, n, seed, w = 1) => { const q = rng(seed); for (let i = 0; i < n; i++) { const x = x0 + (i + 0.2 + q() * 0.6) / n * (x1 - x0), a = y0 + q() * (y1 - y0) * 0.45, l = (y1 - y0) * (0.25 + q() * 0.4); lens(g, col, x, a, x + q() * 2 - 1, Math.min(y1, a + l), w * (0.6 + q() * 0.7), q() * 2 - 1); } };
  const back = sprite(1540, 176, 190, 88, 176, (g) => { // a temple gate: two posts, a heavy lintel, a stone sill
    const inn = cut(-42, 0, -42, -118, 42, -118, 42, 0); g.fillStyle = PAL.light; g.fill(inn);
    const posts = join(cut(-62, 2, -58, -128, -42, -128, -41, 2), cut(41, 2, 42, -128, 58, -128, 62, 2)), sill = cut(-72, 9, -69, -2, 70, -2, 74, 9), beam = cut(-66, -116, -66, -130, 67, -130, 66, -116), strut = join(cut(-57, -114, -56, -146, -44, -145, -43, -114), cut(43, -114, 44, -145, 56, -146, 57, -114), cut(-8, -128, -7, -142, 7, -142, 8, -128)), top = svg('M-82 -140Q-86 -152 -80 -160Q0 -146 81 -160Q87 -151 82 -140Q0 -130 -82 -140Z');
    g.fillStyle = PAL.key; for (const q of [posts, sill, strut, beam, top]) g.fill(q); line(g, PAL.key, join(posts, sill), 3); ink(g, PAL.red, join(cut(-58, 0, -55, -115, -47, -115, -47, 0), cut(46, 0, 46, -115, 53, -115, 55, 0)), 0, 0, 0.8); ink(g, PAL.red, svg('M-78 -146Q-80 -152 -77 -155Q0 -142 77 -155Q80 -151 77 -147Q0 -135 -78 -146Z'), 0, 0, 0.8);
    grain(g, PAL.key, -58, -112, -46, -6, 5, 3, 1.1); grain(g, PAL.key, 46, -112, 55, -6, 5, 4, 1.1); strokes(g, PAL.light, [[-60, -125, -10, -125, 0, 1.3], [8, -121, 60, -122, 0, 1.3], [-62, 2, -8, 3, 0, 1.4], [6, 4, 60, 3, 0, 1.4]]); strokes(g, PAL.key, [[-60, -149, -20, -144, 0, 1.4], [12, -143, 58, -148, 0, 1.4]]);
  });
  const leaf = sprite(1541, 100, 130, 8, 122, (g) => { // thick planks, iron straps, one ring
    const d = cut(0, 0, 0, -117, 84, -117, 84, 0); g.fillStyle = PAL.key; g.fill(d); for (let i = 0; i < 4; i++) { const x = 2 + i * 20.4, q = cut(x, -2, x + 0.4, -115, x + 18, -115, x + 18.4, -2); ink(g, PAL.gold, q, 0, 0, 0.6); g.save(); g.clip(q); grain(g, PAL.key, x + 1, -114, x + 17, -4, 6, i + 20, 1.1); g.restore(); }
    const kn = blob(31, -66, 4.2, 6.4, 3); line(g, PAL.key, kn, 1.3); lens(g, PAL.key, 31, -71, 31, -61, 1.2);
    for (const y of [-100, -26]) { g.fillStyle = PAL.key; g.fill(svg(`M0 ${y - 7}L66 ${y - 6}Q74 ${y - 9} 80 ${y}Q74 ${y + 9} 66 ${y + 6}L0 ${y + 7}Z`)); g.fillStyle = PAL.light; for (let i = 0; i < 4; i++) g.fill(blob(9 + i * 17, y, 2.3, 2.3, i)); }
    g.strokeStyle = PAL.key; g.lineWidth = 8; g.beginPath(); g.arc(69, -56, 8, 0, TAU); g.stroke(); g.strokeStyle = PAL.light; g.lineWidth = 2.6; g.beginPath(); g.arc(69, -56, 8, 0, TAU); g.stroke(); g.fillStyle = PAL.key; g.fill(blob(69, -65, 5, 5, 2));
  });
  put(ctx, sprite(1542, 210, 196, 105, 180, (g) => { g.fillStyle = PAL.light; g.fill(svg('M-77 12L-71 -127L-91 -134Q-97 -155 -88 -171Q0 -156 90 -171Q98 -155 92 -134L73 -127L82 12Z')); }), x, y); // clear stock behind it, so it stands out from the print and from the great sun
  put(ctx, back, x, y);
  if (o < 0.98) { ctx.save(); ctx.translate(x - 41, y - 1); ctx.transform(1 - o * 0.88, o * 0.1, 0, 1, 0, 0); put(ctx, leaf, 0, 0); ctx.restore(); }
  if (label + INKS !== doorLabel || doorS !== S || !doorSign) {
    doorLabel = label + INKS; doorS = S; const ls = wrap2(label.toUpperCase(), 10), mg = measurer(); let fs = 24; const fit = () => { mg.font = `${fs}px ${FF}`; return Math.max(...ls.map((l) => mg.measureText(l).width)); };
    while (fs > 11 && fit() > 158) fs--; const W = Math.max(96, fit() + 22), H = ls.length * fs * 1.12 + 14;
    doorSign = build(W + 16, H + 16, W / 2 + 8, H + 8, S, (g) => { const a = cut(-W / 2, -H + 1, W / 2 - 2, -H, W / 2, -1, -W / 2 + 2, 0); g.fillStyle = PAL.key; g.fill(a); line(g, PAL.light, cut(-W / 2 + 4, -H + 5, W / 2 - 5, -H + 4, W / 2 - 4, -5, -W / 2 + 5, -4), 1.4); g.fillStyle = PAL.light; g.font = `${fs}px ${FF}`; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, 0, -H + 7 + fs * 0.9 + i * fs * 1.12)); });
  }
  if (label) put(ctx, doorSign, x, y - 158);
}

// ---------- the jar ----------
// slots: up to 3 of null or { shape, theme, days (14 -> 0), state: 'cooling' | 'cold' | 'gold' }
const NUMS = Array.from({ length: 15 }, (_, i) => String(i));
export function drawJar(ctx, { x, y, w, h, slots, shake = 0, t = 0 }) {
  const wide = w >= h, lid = wide ? h * 0.2 : h * 0.12, key = 9e6 + Math.round(w) * 4096 + Math.round(h);
  const jar = sprite(key, w + 12, h + 12, 6, 6, (g) => {
    const b = new Path2D(), r = Math.min(w, h) * 0.16; b.roundRect(0, lid * 0.8, w, h - lid * 0.8, r); line(g, PAL.light, b, 9); line(g, PAL.key, b, 5); g.fillStyle = '#d5dcc0'; g.fill(b);
    g.save(); g.clip(b); g.fillStyle = PAL.light; g.fillRect(0, lid, w * 0.035 + 2, h); if (wide) { g.fillStyle = PAL.key; g.fillRect(w / 3 - 0.9, lid * 1.7, 1.8, h); g.fillRect((w * 2) / 3 - 0.9, lid * 1.7, 1.8, h); } g.restore(); line(g, PAL.key, b, 2.6);
    const c = cut(w * 0.05, 0, w * 0.95, 0, w * 0.97, lid, w * 0.03, lid); line(g, PAL.key, c, 5); ink(g, PAL.red, c, 1, 0.6); const q = new Path2D(); for (let i = 1; i < 12; i++) { q.moveTo(w * (0.03 + i * 0.078), 2); q.lineTo(w * (0.03 + i * 0.078), lid - 2); } line(g, PAL.key, q, 1.4);
  });
  const s = +shake || 0, ox = s ? Math.sin(t * 60) * 4 * Math.min(1, s) * calm() : 0;
  ctx.save(); ctx.translate(x + ox, y); if (s) { ctx.translate(w / 2, h); ctx.rotate(Math.sin(t * 47) * 0.05 * Math.min(1, s) * calm()); ctx.translate(-w / 2, -h); }
  put(ctx, jar, 0, 0);
  const top = lid * 1.1, cw = wide ? w / 3 : w, ch = wide ? h - top : (h - top) / 3, fs = Math.max(11, Math.round(Math.min(ch * 0.36, cw * 0.36)));
  if (fs !== jarFs) { jarFs = fs; jarFont = `${fs}px ${FF}`; }
  for (let i = 0; i < 3; i++) {
    const cx = wide ? cw * (i + 0.5) : cw * 0.5, cy = wide ? top + ch / 2 : top + ch * (i + 0.5), q = slots && slots[i];
    if (!q) { ctx.fillStyle = 'rgba(36,23,21,.22)'; ctx.beginPath(); ctx.arc(cx, cy, Math.min(cw, ch) * 0.13, 0, TAU); ctx.fill(); continue; }
    const md = q.state === 'cold' ? 1 : q.state === 'gold' ? 2 : 0;
    const sc = Math.min(cw, ch) / 78, ix = wide ? cx : cx - cw * 0.18, iy = wide ? cy - ch * 0.12 : cy;
    if (md === 2) put(ctx, raysSprite(), ix, iy, sc * 0.8);
    ctx.globalAlpha = 1; put(ctx, objectSprite(q.shape, q.theme, LBL[place], md), ix, iy + Math.sin(t * 2 + i) * 0.8 * calm(), sc);
    if (md === 0) { const d = clamp(Math.ceil(q.days ?? q.left ?? 14), 0, 14), nx = wide ? cx : cx + cw * 0.27, ny = wide ? h - fs * 0.32 : cy + fs * 0.36; ctx.font = jarFont; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.light; ctx.lineWidth = fs * 0.34; ctx.strokeText(NUMS[d], nx, ny); ctx.fillStyle = PAL.key; ctx.fillText(NUMS[d], nx, ny); }
  }
  ctx.restore();
}
let jarFs = 0, jarFont = '';

// ---------- hits ----------
// kind: caught, park, cold, gold, wave, push, win, lose, hit. age in seconds, gone after about 0.6
function splat(id, col) { return sprite(id, 120, 120, 60, 60, (g) => { const r = rng(id), p = [], n = 15; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, q = i % 2 ? 20 + r() * 6 : 32 + r() * 20; p.push(Math.cos(a) * q, Math.sin(a) * q); } const a = cut(...p), d = new Path2D(); for (let i = 0; i < 9; i++) { const q = r() * TAU, e = 44 + r() * 11; d.addPath(blob(Math.cos(q) * e, Math.sin(q) * e, 2 + r() * 3, 2 + r() * 2, i)); } line(g, PAL.key, a, 3.4); ink(g, col, join(a, d)); }); }
// one carved speed line on the road, thin at both ends and heavier towards us. a = near end, b = far end, w = width at the near end
export function drawStreak(ctx, { ax, ay, bx, by, w = 3 }) {
  const L = lbl(place), x = lerp(ax, bx, 0.3), y = lerp(ay, by, 0.3), l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * w / 2, ny = (bx - ax) / l * w / 2;
  ctx.fillStyle = L.key; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(x + nx, y + ny); ctx.lineTo(bx, by); ctx.lineTo(x - nx, y - ny); ctx.fill();
}

// ---------- small steps: flat stones laid along the road ----------
export function drawStep(ctx, o) { onLabel(() => paintStep(ctx, o)); }
function paintStep(ctx, { x, y, n = 0, age }) {
  const flip = n % 2 ? -1 : 1, pop = age !== undefined && age !== null; if (pop && age >= 0.2) return;
  const stone = sprite(1580 + (n % 3 + 3) % 3, 40, 24, 20, 12, (g) => { const v = (n % 3 + 3) % 3, o = blob(0, 0, 9.6, 4.6, v * 7 + 3, 0.07, 9); g.save(); g.translate(0.9, 1.9); g.fillStyle = PAL.key; g.fill(o); line(g, PAL.key, o, 2.4); g.restore(); line(g, PAL.key, o, 1.6); g.fillStyle = place === 4 ? PAL.gold : PAL.light; g.fill(o); strokes(g, PAL.key, [[-6, 1.4, 1, 2.6, 1, 0.8], [2.5, -1.9, 6.6, -0.5, 0.6, 0.7]]); });
  ctx.save(); ctx.translate(x, y);
  if (!pop) { ctx.scale(flip, 1); put(ctx, stone, 0, 0); } else {
    const k = age / 0.2, e = 1 - (1 - k) * (1 - k), m = RM.matches ? 0 : 1;
    if (k < 0.6) put(ctx, stone, 0, 0, 1 + 0.25 * m * e);
    if (m) { const q = 13 + e * 13, l = 7 * (1 - k); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, u = Math.cos(a), v = Math.sin(a) * 0.5; lens(ctx, PAL.key, u * q, v * q, u * (q + l + 3), v * (q + l + 3), 2.2 * (1 - k) + 0.6); lens(ctx, PAL.light, u * q, v * q, u * (q + l), v * (q + l), 1.4 * (1 - k) + 0.2); } }
  }
  ctx.restore();
}

export function drawFx(ctx, o) { onLabel(() => paintFx(ctx, o)); }
function paintFx(ctx, { kind, x, y, age = 0 }) {
  const D = kind === 'win' || kind === 'gold' ? 0.9 : 0.55, k = age / D; if (k < 0 || k >= 1) return;
  const e = 1 - (1 - k) * (1 - k) * (1 - k), m = RM.matches ? 0.6 : 1, pa = ctx.globalAlpha; ctx.globalAlpha = pa * (k > 0.6 ? (1 - k) / 0.4 : 1);
  if (kind === 'gold' || kind === 'win') { ctx.save(); ctx.translate(x, y); ctx.rotate(e * 0.6 * m); put(ctx, raysSprite(), 0, 0, (0.4 + e * (kind === 'win' ? 1.5 : 0.9)) * m); ctx.restore(); } else if (kind === 'wave' || kind === 'push') {
    ctx.strokeStyle = kind === 'wave' ? PAL.red : PAL.key; ctx.lineWidth = 5 * (1 - k) + 1; ctx.beginPath(); for (let i = 0; i < 3; i++) { const r = (kind === 'wave' ? 24 + e * 70 : 14 + e * 26) * m + i * 11; ctx.moveTo(x + Math.cos(0.5) * r, y + Math.sin(0.5) * r); ctx.arc(x, y, r, 0.5, Math.PI - 0.5); } ctx.stroke();
  } else { const c = kind === 'caught' || kind === 'lose' ? 0 : kind === 'cold' ? 1 : kind === 'park' ? 2 : 3; put(ctx, splat(1560 + c, c === 0 ? PAL.red : c === 1 ? PAL.grey : c === 2 ? PAL.teal : PAL.yellow), x, y, (0.35 + e * 0.55) * m); }
  ctx.globalAlpha = pa;
}

function wholeCat(g, open) { CAT.body(g); g.save(); g.translate(0, -80); CAT.head(g, open); g.restore(); g.save(); g.translate(50, -50); g.rotate(REST); CAT.arm(g); g.translate(0, -64); g.rotate(-0.2); CAT.paw(g); g.restore(); }

// ====================================================================================================
// The label: every screen is one printed matchbox label. Three flat inks on coloured stock, one big subject.
// Prints by Utagawa Hiroshige from The Met's public-domain collection, see public/img/CREDITS.md.
// ====================================================================================================
const LBL = [ // one ink set, one print and one kind of ground per place
  { paper: '#f1dba3', red: '#cf3b22', gold: '#e8a823', key: '#1b2638', road: '#e8a823', field: '#f1dba3', sun: '#cf3b22', img: 'lane', hz: 0.4, focus: 0.66, fy: 1, ground: 'grass' },
  { paper: '#f7dfb0', red: '#2f8a7e', gold: '#dd5540', key: '#2a1522', road: '#dd5540', field: '#f7dfb0', sun: '#dd5540', img: 'market', hz: 0.4, focus: 0.5, fy: 0.2, ground: 'stalls' },
  { paper: '#e9ecd6', red: '#2f69a6', gold: '#ef8a78', key: '#15233f', road: '#ef8a78', field: '#e9ecd6', sun: '#ef8a78', img: 'rain', hz: 0.4, focus: 0.5, fy: 0.62, ground: 'reeds' },
  { paper: '#a8bfd2', red: '#3f4690', gold: '#f2c550', key: '#13162f', road: '#f2c550', field: '#a8bfd2', sun: '#f2c550', img: 'night', hz: 0.4, focus: 0.5, fy: 0.08, ground: 'stones' },
  { paper: '#f3e7c8', red: '#2f6e4e', gold: '#e25a2c', key: '#1f2a22', road: '#f3e7c8', field: '#5b9470', sun: '#e25a2c', img: 'stairs', hz: 0.4, focus: 0.5, fy: 0.16, ground: 'leaves' },
];
function onLabel(fn, i = place) { // swap the house colours for the label's own inks while fn draws
  const L = LBL[i]; if (!L || INKS) return fn(); const was = {}, now = { key: L.key, light: L.paper, red: L.red, yellow: L.gold, gold: L.gold, orange: L.gold, teal: L.red, pink: L.red, blue: L.key };
  for (const k in now) { was[k] = PAL[k]; PAL[k] = now[k]; } INKS = i + 1; try { fn(); } finally { INKS = 0; Object.assign(PAL, was); }
}
const lbl = (p) => LBL[typeof p === 'number' ? p : PLACES.indexOf(p)] || LBL[0];
const IMGS = new Map();
function print(name) { // starts loading on first use; null until it is there and unpacked
  let q = IMGS.get(name);
  if (!q && HAS_DOM) {
    q = { img: new Image(), ok: false }; IMGS.set(name, q); q.img.src = new URL(`../img/${name}.png`, import.meta.url);
    q.done = q.img.decode().then(() => { q.ok = true; PANELS.clear(); }, () => { setTimeout(() => { IMGS.delete(name); print(name); }, 3000); }); // a dropped connection gets another go
  }
  return q && q.ok ? q.img : null;
}
export const printsReady = () => Promise.all(LBL.map((l) => { print(l.img); return IMGS.get(l.img).done; }));
if (HAS_DOM) { print(LBL[0].img); IMGS.get(LBL[0].img).done.then(printsReady); } // the title's print first, then the other four, so no place opens on a blank sky
PANELS = new Map();
function panelArt(id, w, h, sc, draw) { const k = id + '|' + w + '|' + h + '|' + sc; let s = PANELS.get(k); if (!s) { if (PANELS.size > 40) PANELS.clear(); s = build(w, h, 0, 0, sc, draw); PANELS.set(k, s); } return s; }
function dprOf(c) { return clamp(c.getTransform().a, 0.5, 4); }
// a plate with the corners bitten in, like the border of a Hiroshige print
function notched(x, y, w, h, r) { const o = new Path2D(); o.moveTo(x + r, y); o.lineTo(x + w - r, y); o.arc(x + w, y, r, Math.PI, Math.PI / 2, true); o.lineTo(x + w, y + h - r); o.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true); o.lineTo(x + r, y + h); o.arc(x, y + h, r, 0, -Math.PI / 2, true); o.lineTo(x, y + r); o.arc(x, y, r, Math.PI / 2, 0, true); o.closePath(); return o; }
function letters(g, text, x, y, fs, col, under, slip = 0.045) { g.font = `${fs}px ${FF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; if (under) { g.fillStyle = under; g.fillText(text, x + fs * slip, y + fs * slip); } g.fillStyle = col; g.fillText(text, x, y); }

// ---------- the world: the print fills the top, the road runs up into it ----------
export const horizonOf = (p) => { const i = typeof p === 'number' ? p : PLACES.indexOf(p); return LBL[i] ? LBL[i].hz : 0; };
const FAR = 240; // the horizon is this far ahead of the walker
let lane = null;
// a cut stroke: thin at both ends, w at its thickest, bent by b
function lens(g, col, x0, y0, x1, y1, w, b = 0) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l; g.fillStyle = col; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx * (b * 2 + w), my + ny * (b * 2 + w), x1, y1); g.quadraticCurveTo(mx + nx * (b * 2 - w), my + ny * (b * 2 - w), x0, y0); g.fill(); }
function strokes(g, col, list, w = 1.6) { for (const [a, b, c, d, e = 0, q = w] of list) lens(g, col, a, b, c, d, q, e); }
// heavy on the lower right, light on the upper left, like a cut block
function bold(g, p, w = 4) { line(g, PAL.key, p, w); g.save(); g.translate(1.5, 1.9); line(g, PAL.key, p, w); g.fillStyle = PAL.key; g.fill(p); g.restore(); }
function blades(g, L, q, n, spread, tall, thin) { for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) / (n / 2), x = k * spread * 0.6 + q() * 2, y = 3.5 - k * k * 3, l = (1 - k * k * 0.5) * (tall * 0.62 + q() * tall * 0.38), d = k * spread + q() * 5 - 2, o = new Path2D(); o.moveTo(x, y); o.quadraticCurveTo(x + d * 0.1 - thin, y - l * 0.55, x + d, y - l); o.quadraticCurveTo(x + d * 0.35 + thin, y - l * 0.5, x, y); g.fillStyle = i % 4 === 2 ? L.red : L.key; g.fill(o); } }
const GROUND = { // side: things on the verge, plain: marks out in the field, each [width, height, draw]
  grass: { every: 25, skip: 0.36, side: [1, 2, 3].map((i) => [56, 40, (g, L) => blades(g, L, rng(i + 31), 9, 13, 28, 2.6)]), plain: [1, 2, 3].map((i) => [70, 20, (g, L) => { const q = rng(i + 60); for (let n = 0; n < 11; n++) { const x = -26 + n * 5 + q() * 3, e = 1 - Math.abs(n - 5) / 7; lens(g, L.key, x, 2 + q() * 2, x + q() * 4 - 1, 2 - (5 + q() * 8) * e, 0.9); } }]) },
  stalls: { every: 62, skip: 0.22, turn: 1, out: [34, 4, 40, 14, 24], side: [
    [56, 104, (g, L) => { const f = svg('M-9 -92Q2 -96 14 -91L15 -34Q4 -31 -8 -36Z'); g.fillStyle = L.key; g.fill(cut(-13, 3, -14, -99, -10, -99, -9, 3)); line(g, L.key, f, 3.4); ink(g, L.red, f, 0.8, 0.6, 0.7); strokes(g, L.paper, [[-6, -84, 11, -84, 1, 2.6], [2, -88, 2, -66, 0, 2.4], [-5, -72, 10, -70, -1, 2.4], [-4, -58, 9, -58, 1, 2.4], [2, -60, 1, -42, 1, 2.4]]); strokes(g, L.key, [[13, -88, 13, -38, 2, 1.8]]); }],
    [56, 44, (g, L) => { for (const [x, y] of [[-11, -20], [1, -23], [12, -19], [-5, -15], [7, -14]]) { g.fillStyle = L.key; g.fill(blob(x + 0.8, y + 0.8, 8, 8, x + 20)); ink(g, L.gold, blob(x, y, 6.4, 6.4, x + 20), 0, 0, 0.5); lens(g, L.paper, x - 3.6, y + 1, x - 1, y - 4, 1.2, 1); } const b = cut(-22, -13, 23, -14, 18, 5, -17, 5); g.fillStyle = L.key; g.fill(b); strokes(g, L.paper, [[-18, -8, 19, -9, 0, 1.5], [-16, -3, 17, -4, 0, 1.5], [-11, -12, -9, 4, 0, 1.2], [1, -12, 1, 4, 0, 1.2], [12, -12, 11, 4, 0, 1.2]]); }],
    [70, 74, (g, L) => { const f = svg('M-27 -60Q0 -56 28 -61L27 -33L15 -36L14 -28L1 -33L0 -26L-13 -33L-14 -27L-26 -33Z'); g.fillStyle = L.key; g.fill(join(cut(-31, 3, -31, -66, -27, -66, -27, 3), cut(27, 3, 28, -66, 32, -66, 31, 3), cut(-34, -61, 35, -62, 35, -66, -34, -65))); line(g, L.key, f, 3.2); ink(g, L.gold, f, 0.8, 0.6, 0.7); g.fillStyle = L.paper; g.fill(blob(0, -46, 7.5, 7.5, 4)); strokes(g, L.key, [[-13.5, -56, -13.5, -32, 0, 1.4], [14.5, -57, 14.5, -31, 0, 1.4], [-23, -55, -22, -38, 0, 1.2]]); }],
    [60, 60, (g, L) => { const o = join(cut(-23, 4, -22, -18, 3, -18, 3, 4), cut(4, 4, 5, -15, 25, -15, 24, 4), cut(-13, -19, -12, -38, 14, -38, 13, -19)); line(g, L.key, o, 5.5); ink(g, L.paper, o, 0.6, 0.5, 0.5); strokes(g, L.key, [[-21, -11, 2, -11, 0, 1.6], [-21, -4, 2, -4, 0, 1.6], [6, -8, 23, -8, 0, 1.6], [6, -1, 23, -1, 0, 1.4], [-11, -31, 12, -31, 0, 1.6], [-11, -25, 12, -25, 0, 1.4], [-10, -17, -10, 3, 0, 1.4], [6, -37, 6, -20, 0, 1.4]]); }],
    [48, 60, (g, L) => { const o = svg('M-13 3Q-22 -14 -11 -30L-7 -38L8 -38L12 -30Q22 -14 14 3Z'); line(g, L.key, o, 3.6); ink(g, L.red, o, 0.8, 0.6, 0.7); g.fillStyle = L.key; g.fill(cut(-10, -37, -9, -44, 10, -44, 10, -37)); strokes(g, L.paper, [[-11, -8, -8, -26, 1, 2], [-3, -20, 9, -20, 0, 2.2], [3, -26, 3, -8, 0, 2.2], [-3, -11, 9, -11, 0, 2.2]]); strokes(g, L.key, [[13, -24, 11, -2, -2, 1.8]]); }]], plain: [] },
  reeds: { every: 30, skip: 0.42, side: [1, 2, 3].map((i) => [70, 74, (g, L) => { const q = rng(i + 90); blades(g, L, q, 8, 15, 56, 2.2); for (let n = 0; n < 2; n++) { const x = -5 + n * 12, y = -44 - q() * 14; lens(g, L.key, x * 0.4, 2, x, y, 0.9, 1); lens(g, L.key, x - 0.5, y + 13, x + 1, y - 5, 2.7); } }]), plain: [1, 2].map((i) => [70, 20, (g, L) => { const q = rng(i + 80); strokes(g, L.red, [[-28, 0, 4, 1, 1, 1.6], [-8, 5, 26, 5, 1, 1.4], [6, -4, 24, -4, 1, 1]]); lens(g, L.key, -14 + q() * 6, 3, 10, 3, 0.9, 1); }]) },
  stones: { every: 74, skip: 0.3, turn: 1, side: [
    [60, 84, (g, L) => { const top = svg('M-22 -56Q-8 -62 -3 -72L4 -72Q9 -62 23 -56L18 -49L-17 -49Z'), body = join(cut(-12, -50, 13, -50, 11, -32, -10, -32), cut(-17, -33, 18, -33, 14, -25, -13, -25), cut(-6, -26, 7, -26, 8, -4, -7, -4), cut(-15, -5, 16, -5, 19, 4, -18, 4)); g.fillStyle = L.key; g.fill(top); g.fill(body); g.fillStyle = L.gold; g.fill(cut(-7, -47, 8, -47, 7, -35, -6, -35)); strokes(g, L.paper, [[-17, -54, -3, -67, -1, 1.5], [-4, -23, -5, -7, 0, 1.4], [-12, -2, 6, -2, 0, 1.2], [-13, -30, 2, -30, 0, 1.2]]); strokes(g, L.key, [[0.5, -48, 0.5, -34, 0, 1.4]]); }],
    [60, 50, (g, L) => blades(g, L, rng(7), 8, 15, 36, 2.4)]], plain: [1, 2].map((i) => [70, 20, (g, L) => { strokes(g, L.key, [[-24, 0, 2, 1, 1, 1], [-4, 5, 20, 4, 1, 1]]); }]) },
  leaves: { every: 24, skip: 0.4, side: [1, 2, 3].map((i) => [50, 44, (g, L) => { const q = rng(i + 14); for (let n = 0; n < 2; n++) mapleLeaf(g, L, n ? 9 : -6, n ? -4 : -10, n ? 8 : 12, q() * 6, n); }]), plain: [1, 2].map((i) => [60, 34, (g, L) => { mapleLeaf(g, L, 0, -4, 8, i * 2, i % 2); strokes(g, L.key, [[-24, 6, -6, 7, 1, 1.1], [6, 9, 22, 8, 1, 1.1]]); }]) },
};
function mapleLeaf(g, L, x, y, r, a, dark) { const o = new Path2D(), n = 7; for (let i = 0; i < n; i++) { const b = a + (i - 3) * 0.72, l = r * (1.25 - Math.abs(i - 3) * 0.17), p = (q, e) => [x + Math.cos(q) * e, y + Math.sin(q) * e]; if (!i) o.moveTo(...p(b - 0.36, r * 0.34)); o.quadraticCurveTo(...p(b - 0.2, l * 0.7), ...p(b, l)); o.quadraticCurveTo(...p(b + 0.2, l * 0.7), ...p(b + 0.36, r * 0.34)); } o.closePath(); g.save(); g.translate(1, 1.3); g.fillStyle = L.key; g.fill(o); line(g, L.key, o, 1.6); g.restore(); g.fillStyle = dark ? L.key : L.gold; g.fill(o); for (let i = 1; i < 6; i++) { const b = a + (i - 3) * 0.72; lens(g, dark ? L.gold : L.key, x, y, x + Math.cos(b) * r * 0.8, y + Math.sin(b) * r * 0.8, 0.8); } lens(g, L.key, x, y, x - Math.cos(a) * r, y - Math.sin(a) * r, 1); }
const MARKS = { // what the road is made of, drawn flat at 0,0, half = half its width here
  grass(g, L, q) { const l = 7 + q * 16; lens(g, q > 0.8 ? L.red : L.key, -l, 0, l, 0.6, 1.1); }, stones(g, L, q) { const l = 6 + q * 14; lens(g, L.key, -l, 0, l, 0.6, 1.1); },
  stalls(g, L, q) { g.strokeStyle = q > 0.7 ? L.paper : L.key; g.lineWidth = 1.7; g.beginPath(); g.ellipse(0, 0, 13, 5.4, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); },
  reeds(g, L, q) { g.strokeStyle = q > 0.45 ? L.paper : L.key; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, 0, 9 + q * 13, 2.6 + q * 3, 0, 0, TAU); g.stroke(); if (q > 0.6) { g.beginPath(); g.ellipse(0, 0, 5 + q * 4, 1.4 + q, 0, 0, TAU); g.stroke(); } },
};
// Five in a row: the label's sun stands up behind the door, bigger than anything else in the sky. A slip and it is gone.
let sunUp = 0, sunLast = 0;
function riseSun(mult, t) {
  const want = mult >= 5 ? 1 : mult >= 4 ? 0.46 : mult >= 3 ? 0.26 : 0, dt = clamp(t - sunLast, 0, 0.05); sunLast = t;
  if (RM.matches) sunUp = want; else if (want < sunUp) sunUp = Math.max(want, sunUp - dt * 7); else sunUp += (want - sunUp) * Math.min(1, dt * 7);
}
function greatSun(L, w, hz) {
  const R = Math.min(w * 0.25, hz * 0.56), D = R * 1.3;
  return { R, c: build(D * 2, D * 2, D, D, S, (g) => {
    const disc = (r, col, seed) => { g.fillStyle = col; g.fill(blob(0, 0, r, r, seed, 0.004, 40)); };
    disc(R * 1.13, L.key, 1); disc(R * 1.1, L.paper, 1); disc(R + 1.4, L.key, 2); disc(R, L.sun, 3);
    // cloud bars cut out of the disc, long and tapered
    for (const [x0, x1, y, k] of [[-1.2, 0.15, -0.36, 2.6], [-0.5, 1.2, -0.14, 3.4], [-1.25, -0.2, 0.16, 3]]) lens(g, L.paper, x0 * R, y * R, x1 * R, y * R + 0.6, k * R / 50);
  }) };
}
function buildLane(w, h, px, half, L) {
  const hz = Math.round(h * L.hz), wy = h * (w > h ? 0.77 : 0.68), img = print(L.img), run = wy - hz;
  // half the width of the road at a height on screen: exact at the walker, narrowing to the horizon
  const wide = (y) => { const k = (wy - y) / run; return half * (k > 0 ? 1 - 0.74 * Math.min(k, 1) : 1 - 0.74 * k * (1 + k * 0.35)); };
  const bend = (y) => { const k = clamp((wy - y) / run, 0, 1); return Math.sin(k * Math.PI) * k * half * 0.13; };
  const edge = (s) => { const p = []; for (let y = hz - 1; y <= h + 6; y += 5) p.push(px + bend(y) + s * wide(y) + Math.sin(y * 0.21) * 0.7 + Math.sin(y * 0.077 + s) * 1.1, y); return p; };
  const a = edge(-1), b = edge(1), road = [...a]; for (let i = b.length - 2; i >= 0; i -= 2) road.push(b[i], b[i + 1]);
  const roadPath = cut(...road);
  const e = rng(77), rp = [-4, hz + 3.5]; for (let x = -4; x <= w + 6; x += 3 + e() * 5) rp.push(x, hz - 2.5 - e() * 2.6 - Math.max(0, Math.sin(x * 0.045 + 1)) * 3.4); rp.push(w + 6, hz + 3); for (let x = w; x > 0; x -= 24) rp.push(x, hz + 1.6 + e() * 1.8); const ridge = cut(...rp);
  const base = build(w, h, 0, 0, S, (g) => { // everything that does not move
    g.fillStyle = L.field; g.fillRect(0, 0, w, h); const all = new Path2D(); all.rect(0, hz, w, h); if (L.field !== L.paper) mesh(g, L.paper, all, 0, hz + 60, 0, hz, 1.5, 4);
    g.save(); g.translate(1.6, 1); g.fillStyle = L.road; g.fill(roadPath); g.restore(); g.save(); g.clip(roadPath); const q = rng(8); for (let i = 0; i < 90; i++) { const x = q() * w, y = hz + q() * (h - hz); g.fillStyle = L.key; g.globalAlpha = 0.5; g.fillRect(x, y, 0.7 + q(), 0.7 + q() * 0.6); } g.globalAlpha = 1; g.restore(); line(g, L.key, roadPath, 2.3); // wood wear
    g.fillStyle = L.paper; g.fillRect(0, 0, w, hz);
    if (img) { const k = Math.max(w / img.width, hz / img.height), iw = img.width * k, ih = img.height * k; g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, img.width, img.height - 7, clamp(w / 2 - iw * L.focus, w - iw, 0), (hz - ih) * L.fy, iw, ih); g.restore(); }
    g.fillStyle = L.key; g.fill(ridge);
  });
  const G = GROUND[L.ground], mk = (l) => l.map(([a, b, f]) => build(a, b, a / 2, b - 7, S, (g) => f(g, L)));
  lane = { L, G, hz, wy, run, wide, bend, base, sun: greatSun(L, w, hz), ridge: build(w, 16, 0, 12 - hz, S, (g) => { g.fillStyle = L.key; g.fill(ridge); }), side: mk(G.side), plain: mk(G.plain), marks: MARKS[L.ground] ? Array.from({ length: 6 }, (_, i) => build(60, 20, 30, 10, S, (g) => MARKS[L.ground](g, L, (i + 0.5) / 6))) : null };
}
function laneWorld(ctx, w, h, camY, light, px, half, t) {
  const L = LBL[place], key = place + '|' + w + '|' + h + '|' + px + '|' + half + '|' + S + '|' + !!print(L.img);
  if (key !== laneKey || !lane) { laneKey = key; buildLane(w, h, px, half, L); }
  const { G, hz, wy, run, wide, bend } = lane, W0 = camY + h - wy, Y = (d) => (d <= 0 ? wy - d : wy - run * d / (run + d * (1 - run / FAR))), Z = (y) => (y >= wy ? 1 : 1 - 0.74 * (wy - y) / run);
  put(ctx, lane.base, 0, 0);
  if (sunUp > 0.01) { // it climbs from behind the hill, straight behind the door
    const { c: art, R } = lane.sun, y = lerp(hz + R * 1.12, hz - R * 0.72, sunUp);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, hz); ctx.clip(); put(ctx, art, px, y); ctx.restore(); put(ctx, lane.ridge, 0, 0);
  }
  const lo = W0 - (h - wy) - 40, hi = W0 + FAR - 9;
  if (L.ground === 'leaves') { // stone steps
    for (let i = Math.floor(hi / 20); i * 20 > lo; i--) { const y = Y(i * 20 - W0), z = Z(y), x = px + bend(y), e = wide(y); ctx.fillStyle = L.key; ctx.beginPath(); ctx.moveTo(x - e, y); ctx.lineTo(x + e, y - 0.4); ctx.lineTo(x + e, y + 3.4 * z); ctx.quadraticCurveTo(x, y + 2.2 * z, x - e, y + 2.6 * z); ctx.fill(); }
  } else for (let i = Math.floor(hi / 13); i * 13 > lo; i--) { const q = hash(i, 5, 2); if (q < 0.25) continue; const y = Y(i * 13 - W0), z = Z(y); put(ctx, lane.marks[(q * 83 | 0) % 6], px + bend(y) + (hash(i, 9, 1) * 2 - 1) * (wide(y) - 20 * z), y, z); }
  const D = G.every; for (let i = Math.floor(hi / D); i * D > lo; i--) for (let s = -1; s < 2; s += 2) {
    const q = hash(i, s, 4), d = i * D - W0 + q * D * 0.5, y = Y(d); if (y > h + 90 || y < hz + 4) continue; const z = Z(y), x = px + bend(y);
    if (lane.plain.length) { const e = hash(i, s, 11); if (e > 0.45) put(ctx, lane.plain[(e * 89 | 0) % lane.plain.length], x + s * (wide(y) + (26 + e * 60) * z), y, z * (0.8 + e * 0.4)); }
    const c = lane.side.length, n = G.turn ? (((i + (s > 0 ? c >> 1 : 0)) % c) + c) % c : (q * 97 | 0) % c; if (q > G.skip) put(ctx, lane.side[n], x + s * (wide(y) + (7 + (G.out ? G.out[n] : 0) + (q - 0.3) * 16) * z), y, z * (G.turn ? 0.62 + q * 0.6 : 0.72 + q * 0.4));
  }
  if (L.ground === 'reeds') { // the shower, cut in long strokes
    const f = Math.floor(t * 14 * calm()); ctx.strokeStyle = L.key; ctx.lineWidth = 0.9; ctx.beginPath(); for (let i = 0; i < 34; i++) { const x = hash(i, f, 1) * (w + 40) - 10, y = hash(i, f, 2) * h * 1.1 - 20, l = 26 + hash(i, 3, 3) * 44; ctx.moveTo(x, y); ctx.lineTo(x - l * 0.14, y + l); } ctx.stroke();
  }
  if (light < 0.98) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = TINTS[place === 3 ? 1 : 0][Math.round(light * 64)]; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
}

// ---------- frame and panels, in screen pixels ----------
export function drawFrame(c, { w, h, play, left, right, top, place: pl }) {
  const L = lbl(pl), sc = dprOf(c), id = `frame${PLACES.indexOf(pl)}${play.x},${play.y},${play.w},${play.h}`;
  const s = panelArt(id, w, h, sc, (g) => {
    const m = Math.max(3, Math.min(w, h) * 0.0065), side = left || right, r = Math.max(8, Math.min(w, h) * 0.02), gap = side ? m * 0.9 : m * 0.6;
    const hole = side ? notched(play.x + gap, play.y, play.w - gap * 2, play.h, r) : notched(play.x, play.y + gap, play.w, play.h - gap, r), o = new Path2D(); o.rect(0, 0, w, h); o.addPath(hole);
    g.fillStyle = L.key; g.fill(o, 'evenodd'); line(g, L.key, hole, m * 1.6); line(g, L.paper, notched(m, m, w - m * 2, h - m * 2, m * 3), m * 0.5);
    if (left) ink(g, L.red, notched(left.x, left.y, left.w - gap, left.h, r), 0, 0, 0.8); if (right) ink(g, L.red, notched(right.x + gap, right.y, right.w - gap, right.h, r), 0, 0, 0.8); if (top) ink(g, L.red, notched(top.x, top.y, top.w, top.h - gap, r), 0, 0, 0.8);
  });
  put(c, s, 0, 0);
}
// the clock: a red sun going down behind the sea
function sunWindow(c, L, x, y, w, h, light, sc) {
  const back = panelArt('sunback' + L.img, w, h, sc, (g) => { const o = notched(0, 0, w, h, Math.min(9, h * 0.12)); g.fillStyle = L.paper; g.fill(o); mesh(g, L.sun === L.gold ? L.red : L.gold, o, 0, h * 0.95, 0, h * 0.05, 1.9, 4.6); });
  const sea = panelArt('sea' + L.img, w, h, sc, (g) => {
    const o = notched(0, 0, w, h, Math.min(9, h * 0.12)); g.clip(o); const y0 = h * 0.72, R = Math.max(8, w * 0.095); g.fillStyle = L.key; g.fillRect(0, y0, w, h);
    for (let row = 0, q = y0; q < h + R; row++, q += R * 0.52) for (let a = (row % 2) * R - R; a < w + R; a += R * 2) { for (let n = 0; n < 3; n++) { g.beginPath(); g.arc(a, q + R * 0.3, R * (1 - n * 0.31), Math.PI, 0); g.fillStyle = n === 1 ? L.paper : L.key; g.fill(); if (!n) { g.strokeStyle = L.paper; g.lineWidth = Math.max(1, R * 0.09); g.stroke(); } } }
    line(g, L.paper, o, Math.max(3, w * 0.035));
  });
  put(c, back, x, y); const R = Math.min(w * 0.34, h * 0.27), sy = y + lerp(h * 0.72 + R * 0.96, R + h * 0.08, light);
  c.save(); c.beginPath(); c.rect(x, y, w, h * 0.75); c.clip(); c.fillStyle = L.sun; c.beginPath(); c.arc(x + w / 2, sy, R, 0, TAU); c.fill(); c.restore();
  put(c, sea, x, y);
}
// focus is a match: it burns down as you lose it
// alarm = how much bigger the flame gets while focus drains, 0 = calm. It flips 2.5 times a second, under the 3 a second safety limit.
const alarmInk = (L) => (L === LBL[0] ? L.red : L.gold);
function match(c, L, x, y, len, thick, k, t, upright, alarm = 0) {
  const hot = alarm > 0 && (RM.matches || (t * 2.5) % 1 < 0.5), body = hot ? alarmInk(L) : L.paper;
  if (hot) { c.fillStyle = L.key; c.fillRect(x - thick * 0.75, y - thick * 2.55, len + thick * 1.7, thick * 4.1); c.fillStyle = L.paper; c.fillRect(x - thick * 0.5, y - thick * 2.3, len + thick * 1.2, thick * 3.6); }
  c.save(); c.translate(x, y); if (upright) c.rotate(-Math.PI / 2); k = clamp(k, 0, 1); const at = thick * 1.5 + (len - thick * 1.5) * k;
  c.fillStyle = L.key; c.beginPath(); c.moveTo(at - 2, -thick * 0.3); c.lineTo(len * 0.985, -thick * 0.16); c.lineTo(len, thick * 0.2); c.lineTo(at - 2, thick * 0.32); c.fill();
  if (hot) { c.fillStyle = L.key; c.fillRect(-thick * 0.2, -thick * 0.72, at, thick * 1.44); }
  c.fillStyle = body; c.beginPath(); c.moveTo(0, -thick * 0.5); c.lineTo(at, -thick * 0.44); c.lineTo(at, thick * 0.46); c.lineTo(0, thick * 0.5); c.fill();
  c.fillStyle = L.key; c.fillRect(0, thick * 0.2, at, Math.max(1, thick * 0.12));
  const f = 1 + Math.sin(t * 11) * 0.08 * calm(), q = thick * (1.12 - (k < 0.3 && !alarm ? Math.abs(Math.sin(t * 9)) * 0.5 * calm() : 0)) * f * (1 + alarm); c.translate(at, 0); if (upright) c.rotate(Math.PI / 2);
  c.fillStyle = L.key; c.beginPath(); c.moveTo(-q * 0.95, 0); c.quadraticCurveTo(-q * 1.1, q * 0.9, 0, q * 1.0); c.quadraticCurveTo(q * 1.1, q * 0.9, q * 0.95, 0); c.quadraticCurveTo(q * 0.7, -q * 1.1, q * 0.1, -q * 2.35); c.quadraticCurveTo(-q * 0.1, -q * 1.2, -q * 0.95, 0); c.fill();
  c.fillStyle = alarm ? alarmInk(L) : L.gold; c.beginPath(); c.moveTo(-q * 0.66, 0.1 * q); c.quadraticCurveTo(-q * 0.7, q * 0.7, 0, q * 0.76); c.quadraticCurveTo(q * 0.72, q * 0.7, q * 0.64, 0); c.quadraticCurveTo(q * 0.4, -q * 0.8, q * 0.1, -q * 1.6); c.quadraticCurveTo(-q * 0.1, -q * 0.8, -q * 0.66, 0.1 * q); c.fill();
  c.fillStyle = L.paper; c.beginPath(); c.ellipse(0, q * 0.3, q * 0.28, q * 0.36, 0, 0, TAU); c.fill(); c.restore();
}
const DAYS = Array.from({ length: 200 }, (_, i) => String(i));
const LEFT = Array.from({ length: 15 }, (_, i) => i + ' d');
function slotArt(c, L, q, x, y, w, h, t, sc) { // one compartment of the drawer
  if (!q) return;
  const n = clamp(Math.ceil(q.days ?? 14), 0, 14), side = Math.min(w * 0.5, h * 0.9), row = w > h * 1.2, ix = row ? x + w * 0.31 : x + w * 0.5, iy = row ? y + h * 0.51 : y + h * 0.32;
  drawObject(c, q.shape, q.theme, ix, iy, (row ? side * 0.92 : Math.min(w * 0.9, h * 0.6)) / 72, L, q.state);
  // days left to cool: the number with its unit, over a bar that runs down
  const cx = row ? x + w * 0.77 : x + w * 0.5, fs = row ? h * (n > 9 ? 0.36 : 0.44) : h * 0.235, m = Math.max(3, h * 0.05), bx = x + w * 0.07, bw = w * 0.86, by = y + h - m * (row ? 1.9 : 2.3);
  c.font = panelFont(fs); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = L.key;
  if (row) { c.fillText(DAYS[n], cx, y + h * 0.59); c.font = panelFont(h * 0.17); c.fillText(n === 1 ? 'day' : 'days', cx, y + h * 0.79); } else c.fillText(LEFT[n], cx, by - m * 0.8);
  c.fillRect(bx, by + m * 0.35, bw, Math.max(1, m * 0.3)); c.fillRect(bx, by, bw * clamp((q.days ?? 14) / 14, 0, 1), m);
}
const FONTS = new Map(); function panelFont(fs) { fs = Math.round(fs); let f = FONTS.get(fs); if (!f) FONTS.set(fs, (f = `${fs}px ${FF}`)); return f; }
const SLOTS = { slots: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }] };
export function drawPanel(c, { side, x, y, w, h, place: pl = 'lane', day = 1, light = 1, secondsLeft = 0, focus = 100, draining = false, jar, drawerOpen = 1, t = 0 }) {
  const L = lbl(pl), sc = dprOf(c), secs = DAYS[clamp(Math.ceil(secondsLeft), 0, 199)], D = DAYS[clamp(day | 0, 0, 199)], open = clamp(+drawerOpen || 0, 0, 1);
  if (side === 'left') {
    const u = w / 100, art = panelArt('dayL' + D + pl, w, h, sc, (g) => { letters(g, 'DAY', w / 2, 30 * u, 23 * u, L.paper); let f = 104 * u; g.font = `${f}px ${FF}`; f = Math.min(f, f * 80 * u / g.measureText(D).width); letters(g, D, w / 2 - 2 * u, 34 * u + 52 * u + f * 0.32, f, L.paper, L.key, 0.06); });
    put(c, art, x, y); const wy = y + 136 * u, wh = Math.min(h - 136 * u - 52 * u, 170 * u); sunWindow(c, L, x + 10 * u, wy, w - 20 * u, wh, light, sc);
    c.font = panelFont(34 * u); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = L.paper; c.fillText(secs, x + w / 2, wy + wh + 33 * u); c.font = panelFont(9 * u); c.fillText('till sunset', x + w / 2, wy + wh + 44 * u);
  } else if (side === 'right') {
    const u = w / 100, bx = x + 9 * u, bw = 82 * u, sleeve = 74 * u, by = y + 12 * u, slot = 47 * u, tray = slot * 3 + 7 * u, ty = by + sleeve - 10 * u - (1 - open) * 8 * u;
    const trayArt = panelArt('tray' + pl, bw, tray + 4 * u, sc, (g) => { const o = cut(3 * u, 0, bw - 3 * u, 0, bw - 3.6 * u, tray + 2 * u, 3.6 * u, tray + 3 * u); g.fillStyle = L.key; g.fill(o); for (let i = 0; i < 3; i++) { const q = cut(6 * u, 8 * u + i * slot, bw - 6 * u, 8 * u + i * slot, bw - 6.6 * u, 5 * u + (i + 1) * slot, 6.6 * u, 5 * u + (i + 1) * slot); ink(g, L.paper, q, 0, 0, 0.8); mesh(g, L.gold, q, 0, 14 * u + i * slot, 0, (i + 1) * slot + 8 * u, 1.7, 4.4); } });
    c.save(); c.beginPath(); c.rect(x, by + sleeve * 0.5, w, h); c.clip(); put(c, trayArt, bx, ty); for (let i = 0; i < 3; i++) slotArt(c, L, jar && jar[i], bx + 6 * u, ty + 8 * u + i * slot, bw - 12 * u, slot - 3 * u, t, sc); c.restore(); for (let i = 0; i < 3; i++) { SLOTS.slots[i].x = bx + 6 * u + (bw - 12 * u) * 0.31; SLOTS.slots[i].y = ty + 8 * u + (i + 0.47) * slot; }
    const box = panelArt('sleeve' + pl, w, sleeve + 6 * u, sc, (g) => { const o = cut(5 * u, 0, w - 5 * u, 1 * u, w - 6 * u, sleeve, 6 * u, sleeve - 1 * u); g.fillStyle = L.key; g.fill(o); const i = notched(9 * u, 4 * u, w - 18 * u, sleeve - 8 * u, 5 * u); ink(g, L.gold, i, 0, 0, 0.8); letters(g, 'PARK IT', w / 2, 23 * u, 15 * u, L.key); g.fillStyle = L.red; g.beginPath(); g.arc(w / 2, 48 * u, 18 * u, 0, TAU); g.fill(); g.save(); g.beginPath(); g.rect(9 * u, 26 * u, w - 18 * u, sleeve - 30 * u); g.clip(); g.translate(w / 2 - 1 * u, sleeve + 13 * u); g.scale(0.34 * u, 0.34 * u); onLabel(() => wholeCat(g, false), LBL.indexOf(L)); g.restore(); });
    put(c, box, x, by);
    const end = y + h, fy = ty + tray + 6 * u; if (end - fy > 50 * u) { c.fillStyle = L.paper; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; if (end - fy > 68 * u) { c.font = panelFont(12 * u); c.fillText('Focus', x + w / 2, end - 50 * u); } match(c, L, x + 10 * u, end - 20 * u, 78 * u, 8 * u, focus / 100, t, false, draining ? 0.3 : 0); }
  } else { // the phone strip
    const a = h * 0.92, g0 = h * 0.08, bw = w - a * 1.62 - g0 * 4, art = panelArt('dayT' + D + pl, a, h, sc, (g) => { letters(g, 'DAY', a * 0.42, h * 0.25, h * 0.17, L.paper); letters(g, D, a * 0.41, h * 0.88, D.length > 1 ? h * 0.48 : h * 0.72, L.paper, L.key, 0.06); });
    put(c, art, x, y); sunWindow(c, L, x + a * 0.84, y + g0, a * 0.7, h * 0.84, light, sc);
    const bx = x + a * 1.62 + g0, bh = h * 0.56, sw = bw / 3; const trayT = panelArt('trayT' + pl, bw, bh, sc, (g) => { g.fillStyle = L.key; g.fill(cut(0, 0, bw, 1, bw - 1, bh, 1, bh - 1)); for (let i = 0; i < 3; i++) ink(g, L.paper, cut(3 + i * sw, 3.5, (i + 1) * sw - 2, 3, (i + 1) * sw - 2, bh - 3, 3 + i * sw, bh - 3.5), 0, 0, 0.8); });
    put(c, trayT, bx, y + g0); for (let i = 0; i < 3; i++) slotArt(c, L, jar && jar[i], bx + i * sw, y + g0 + 1, sw, bh - 4, t, sc); for (let i = 0; i < 3; i++) { SLOTS.slots[i].x = bx + (i + 0.5) * sw; SLOTS.slots[i].y = y + g0 + bh * 0.4; }
    match(c, L, bx + 2, y + h * 0.87, bw - 6, h * 0.08, focus / 100, t, false, draining ? 0.12 : 0);
  }
  return side === 'left' ? undefined : SLOTS;
}

// ---------- the ten objects, cut from the place's own inks. No outline round them: solid blocks and carved lines ----------
const THEME_INK = { money: ['gold', 'red'], tools: ['key', 'gold'], fame: ['red', 'gold'], comfort: ['red', 'key'], newness: ['gold', 'key'], people: ['red', 'paper'] };
const P2 = new Map(); function pd(d) { let p = P2.get(d); if (!p) P2.set(d, (p = new Path2D(d))); return p; }
const OBJ = { // f(fill, path), l(colour, path, width). a, b = theme inks, K key, W paper
  gem(f, l, a, b, K, W) { f(K, 'M-15 -24L15 -25L30 -8L1 29L-30 -7Z'); f(a, 'M-13 -21L-25 -8L-9 -8Z M-10 -5L-25 -5L-3 21Z'); f(W, 'M-10 -21L0 -21L-6 -9Z M-6 -5L6 -5L0 22Z'); f(b, 'M3 -21L12 -21L7 -9Z'); f(a, 'M15 -21L26 -9L10 -8Z M9 -5L25 -6L4 20Z'); },
  box(f, l, a, b, K, W) { f(K, 'M0 -13L29 -20L29 13L1 29L-29 15L-28 -18Z'); f(a, 'M-26 -13L-2 -3L-1 25L-27 13Z'); f(b === K ? W : b, 'M-26 -17L-1 -7L26 -17L2 -25Z'); f(W, 'M-17 -10L-11 -7L-11 20L-17 18Z M-15 -21L-9 -23L16 -13L10 -11Z'); f(W, 'M12 -7L18 -10L18 16L12 19Z'); f(b === W ? a : b, 'M-3 -18Q-22 -36 -20 -21Q-17 -14 -3 -16Q14 -35 17 -23Q17 -15 -1 -15Z'); l(K, 'M-3 -17Q-14 -25 -17 -22M-2 -17Q10 -28 13 -23', 1.8); },
  bird(f, l, a, b, K, W) { f(K, 'M-31 3Q-16 -3 -8 -8Q-15 -26 -30 -32Q-6 -31 5 -12Q14 -12 19 -7L30 -4L20 0Q17 8 8 9Q3 20 -14 31Q-5 17 -5 9Q-14 9 -31 14L-18 5Z'); f(a, 'M19 -7Q12 -12 9 -8Q9 -1 18 1Q21 -2 19 -7Z'); f(W, 'M8 8Q0 9 -7 6Q4 2 12 2Z'); l(W, 'M-22 -28Q-7 -22 1 -11M-15 -21Q-6 -16 -3 -10M-9 26Q-1 17 1 11', 1.8); l(b === K ? W : b, 'M-5 -3Q2 -6 7 -4', 2.4); f(W, 'M14 -7.5a1.7 1.7 0 1 0 .1 0Z'); },
  rocket(f, l, a, b, K, W) { f(b === K ? 'gold' : b, 'M-15 12L-31 31L-24 28L-22 33L-9 19Z'); f(K, 'M30 -31Q8 -31 -8 -12L-24 -11L-31 4L-17 3L-13 12L-3 17L-4 31L11 23L12 8Q31 -8 30 -31Z'); f(a === K ? W : a, 'M27 -28Q9 -27 -5 -10Q-11 -3 -13 5L-8 10Q7 0 17 -14Q24 -21 27 -28Z'); f(W, 'M8 -13a6 6 0 1 0 .1 0Z'); f(K, 'M8 -10a3 3 0 1 0 .1 0Z'); l(W, 'M-22 -7L-26 1M8 21L0 26', 2); },
  fruit(f, l, a, b, K, W) { l(K, 'M-13 5Q-9 -14 8 -27Q12 -8 15 4', 3.4); f(K, 'M7 -28Q22 -37 31 -20Q17 -12 7 -28Z'); l(W, 'M12 -27Q20 -27 26 -21', 1.6); f(K, 'M-14 1a15 15 0 1 0 .1 0Z M15 0a14 14 0 1 0 .1 0Z'); f(a === K ? 'red' : a, 'M-16 1a13.4 13.4 0 1 0 .1 0Z M13 0a12.4 12.4 0 1 0 .1 0Z'); f(W, 'M-22 7Q-25 13 -21 19Q-20 11 -22 7Z M7 6Q4 11 7 16Q9 10 7 6Z'); },
  lantern(f, l, a, b, K, W) { l(K, 'M0 -34V-26', 2.6); f(K, 'M-11 -28L11 -28L11 -20Q25 -14 24 0Q25 14 11 20L11 26L-11 26L-11 20Q-25 14 -24 0Q-25 -14 -11 -20Z'); f(a === K ? 'red' : a, 'M-11 -17Q-22 -11 -21 0Q-22 11 -11 17L4 17Q13 9 12 0Q13 -9 4 -17Z'); f(W, 'M6 -17Q15 -9 14.6 0Q15 9 6 17L11 17Q21 11 21 0Q21 -11 11 -17Z'); l(K, 'M-19 -10H19M-22 -3H22M-22 4H22M-19 11H19', 1.6); f(W, 'M-5 -9a9 9 0 1 0 .1 0Z'); f(b === W ? K : b, 'M-5 -5.5a5.4 5.4 0 1 0 .1 0Z'); l(K, 'M-3 27V33M0 27V35M3 27V33', 1.8); },
  book(f, l, a, b, K, W) { f(K, 'M0 -15Q-15 -26 -33 -19L-33 20Q-15 14 0 25Q15 14 33 20L33 -19Q15 -26 0 -15Z'); f(a === K ? 'red' : a, 'M-33 -13L-33 20Q-15 14 0 25Q15 14 33 20L33 -13L30 -13L30 14Q14 10 0 19Q-14 10 -30 14L-30 -13Z'); f(W, 'M-2 -11Q-14 -21 -28 -16L-28 11Q-14 8 -2 15Z M2 -11Q14 -21 28 -16L28 11Q14 8 2 15Z'); l(K, 'M-24 -10Q-14 -13 -6 -7M-24 -4Q-14 -7 -6 -1M-24 2Q-14 -1 -6 5M7 5Q14 -1 24 2', 1.9); f(b === W ? K : b, 'M7 -8Q14 -14 24 -11L24 -3Q14 -6 7 -1Z'); },
  phone(f, l, a, b, K, W) { f(K, 'M-31 -7Q-34 -27 0 -27Q34 -27 31 -7L17 -5L14 -13L10 -13L10 -9Q14 3 25 10L25 26L-25 26L-25 10Q-14 3 -10 -9L-10 -13L-14 -13L-17 -5Z'); f(a === K ? W : a, 'M-28 -10Q-28 -24 0 -24Q20 -24 25 -18Q0 -21 -16 -15L-19 -9Z M-22 12Q-12 6 -7 -6L4 -6Q-6 6 -8 23L-22 23Z'); f(W, 'M2 -1a11 11 0 1 0 .1 0Z'); f(K, 'M2 1.6a2 2 0 1 0 .1 0Z M9 5a2 2 0 1 0 .1 0Z M9 12a2 2 0 1 0 .1 0Z M2 16a2 2 0 1 0 .1 0Z M-5 12a2 2 0 1 0 .1 0Z M-5 5a2 2 0 1 0 .1 0Z'); f(b === W ? 'red' : b, 'M2 7a3.2 3.2 0 1 0 .1 0Z'); },
  kite(f, l, a, b, K, W) { l(K, 'M-5 15Q-16 22 -8 27Q0 31 -10 36', 2.2); f(b === W ? K : b, 'M-15 19L-7 23L-15 27Z M-1 22L-8 24L-2 29Z M-14 30L-6 32L-13 37Z'); f(K, 'M9 -35L31 -10L-6 18L-21 -16Z'); f(a === K ? 'red' : a, 'M8 -31L4 -14L-17 -15Z'); f(W, 'M12 -30L27 -11L8 -13Z'); f(b === W ? 'gold' : b === K ? 'red' : b, 'M7 -10L26 -9L-3 13Z'); f(W, 'M3 -11L-5 11L-17 -13Z'); f(K, 'M-9 -9a2.6 2.6 0 1 0 .1 0Z'); },
  fish(f, l, a, b, K, W) { f(K, 'M-30 9Q-29 -13 -8 -22L-3 -34L7 -23Q21 -17 21 -1Q30 1 34 -8Q36 8 26 11Q32 18 26 27Q18 18 14 12Q6 19 -4 18L-12 27L-14 18Q-25 18 -30 9Z'); f(a === K ? W : a, 'M-19 -9Q-9 -20 5 -19Q17 -13 17 0Q14 11 5 14Q12 2 4 -8Q-6 -14 -19 -9Z'); f(W, 'M-27 8Q-22 -6 -9 -9Q3 -7 6 3Q6 11 0 14Q-18 19 -27 8Z'); f(b === W ? 'gold' : b, 'M-8 -9Q-1 -7 3 0Q-3 3 -9 -1Z'); l(K, 'M-13 -9Q-6 2 -12 15M0 -16Q5 -14 5 -9M7 -17Q13 -13 12 -7M9 5Q13 4 15 0', 1.9); f(K, 'M-20 0a2.7 2.7 0 1 0 .1 0Z'); l(K, 'M-27 9Q-22 11 -19 9', 1.7); },
};
const CARVE = { // [ink, strokes]: cut into the finished block, as on the swallow
  gem: [['paper', [[17, -20, 13, -10, 0, 1], [23, -3, 9, 16, 1, 1.1], [19, -3, 8, 11, 1, 0.8]]], ['key', [[-20, -3, -7, 14, -1, 1.1], [-16, -4, -7, 8, -1, 0.9], [-12, -18, -18, -10, 0, 0.8]]]],
  box: [['paper', [[22, -13, 22, 11, 0, 1], [25.5, -14, 25.5, 6, 0, 0.8], [5, -4, 5, 20, 0, 1]]], ['key', [[-23, -9, -23, 9, 0, 1.1], [-20.5, -8, -20.5, 3, 0, 0.8], [-7, -3, -7, 18, 0, 1.1], [-4.5, 2, -4.5, 20, 0, 0.8]]]],
  bird: [], rocket: [['key', [[17, -23, 4, -14, -1, 1.1], [20, -21, 15, -13, 0, 0.9], [-6, -4, -10, 4, -1, 1.1], [-2, -6, -7, 5, -1, 0.9]]], ['paper', [[27, -18, 14, -2, 2, 1.1], [23, -9, 12, 3, 1, 0.9], [7, 12, 6, 20, 0, 1]]]],
  fruit: [['key', [[-5, 5, -9, 25, 4, 1.4], [-8, 8, -11, 24, 3, 1], [25, 5, 21, 23, 4, 1.4], [22, 8, 19, 22, 3, 1]]], ['paper', [[15, -24, 18, -29, 0, 0.9], [20, -22, 24, -26, 0, 0.9]]]],
  lantern: [['paper', [[-8, -24, 8, -24, 0, 1.1], [-8, 23, 8, 23, 0, 1.1]]], ['key', [[-17, -7, -17, 7, -2, 1.2], [-14, -9, -14, 0, -1, 0.8], [18, -7, 18, 7, 1, 1]]]],
  book: [['key', [[-28, 17, -4, 21, 1, 0.9], [4, 21, 28, 17, 1, 0.9], [-3.5, -8, -3.5, 14, 0, 1.4], [3.5, -8, 3.5, 14, 0, 1]]], ['paper', [[-31.5, -10, -31.5, 12, 0, 0.7]]]],
  phone: [['key', [[-22, -21, -6, -23.5, -1, 1], [-19, 13, -10, 1, 1, 1.1], [-19, 19, -14, 11, 0, 0.9]]], ['paper', [[16, 9, 22, 23, 1, 1.1], [14, 16, 17, 24, 0, 0.9], [12, -20, 27, -14, 1, 1.1]]]],
  kite: [['key', [[6, -28, 2, -17, 0, 1.1], [1, -24, -2, -17, 0, 0.9], [-7, -19, -9, -16, 0, 0.8], [22, -7, 3, 7, 1, 1.1], [16, -8, 3, 2, 1, 0.9], [22, -18, 14, -15, 0, 1]]], ['paper', []]],
  fish: [['key', [[13, -9, 15, 0, 1, 1.2], [10, 1, 9, 9, 1, 1], [-17, 11, -5, 13, 1, 1], [-2, 4, 1, 9, 0, 0.9], [-20, -5, -13, -8, 0, 0.8]]], ['paper', [[25, 5, 31, -3, 1, 1.1], [21, 12, 27, 23, 1, 1.1], [18, 10, 24, 20, 1, 0.8], [-6, -23, -4, -30, 0, 1], [0, -23, 3, -22, 0, 0.8]]]],
};
function objectSprite(shape, theme, L, mode) {
  const si = Math.max(0, SHAPES.indexOf(shape)), ti = Math.max(0, THEMES.indexOf(theme)), li = LBL.indexOf(L);
  return sprite(5000 + li * 1000 + si * 30 + ti * 4 + mode, 84, 88, 42, 43, (g) => {
    const names = THEME_INK[THEMES[ti]], col = (n) => (mode === 1 ? { paper: L.paper, key: L.key, red: '#a99b84', gold: '#c4b594' }[n] : mode === 2 ? { paper: L.paper, key: L.key, red: L.red, gold: L.gold }[n === 'key' ? 'key' : n === 'red' ? 'gold' : n] : L[n]) || n;
    const parts = []; OBJ[SHAPES[si]]((c, d) => parts.push([c, pd(d), 0]), (c, d, w) => parts.push([c, pd(d), w]), ...names, 'key', 'paper');
    for (const [c, p, w] of parts) { g.lineJoin = 'round'; g.lineCap = 'round'; g.save(); g.translate(1.5, 1.9); g.strokeStyle = g.fillStyle = L.key; if (w) { if (c === 'key') { g.lineWidth = w; g.stroke(p); } } else if (c === 'key') g.fill(p); g.restore(); } // the shadow side is cut heavier
    for (const [c, p, w] of parts) { if (w) line(g, col(c), p, w); else if (c === 'key' || c === 'paper') { g.fillStyle = col(c); g.fill(p); } else ink(g, col(c), p, 0.9, 0.7, 0.7); }
    for (const [c, l] of CARVE[SHAPES[si]] || []) strokes(g, L[c], l, 1);
  });
}
function drawObject(c, shape, theme, x, y, k, L, state) { put(c, objectSprite(shape, theme, L, state === 'cold' ? 1 : state === 'gold' ? 2 : 0), x, y, k); }

// ---------- the walker, seen from behind on the road ----------
const W2 = { hat: 1700, back: 1701 };
function hatSprite(L) { return sprite(W2.hat + LBL.indexOf(L) * 10, 64, 44, 32, 30, (g) => {
  const o = svg('M-28 6Q-14 -9 -3 -23Q0 -26 3 -23Q14 -10 28 5Q15 13 0 13Q-16 13 -28 6Z'); g.fillStyle = L.key; g.fill(o); const i = svg('M-24 5Q-11 -8 -2 -20Q0 -22 2 -20Q8 -12 14 -5Q6 7 -4 10Q-15 10 -24 5Z'); g.fillStyle = L.paper; g.fill(i); g.fillStyle = L.paper; g.fill(svg('M15 -3Q20 2 24 5Q14 10 2 10Q11 5 15 -3Z')); mesh(g, L.key, svg('M15 -3Q20 2 24 5Q14 10 2 10Q11 5 15 -3Z'), 0, 0, 16, 6, 1.3, 2.6);
  line(g, L.key, svg('M-1 -19Q-7 -6 -16 6M0 -19Q-1 -4 -6 9M1 -19Q6 -4 6 8'), 1.2); line(g, L.key, svg('M-13 -4Q-2 1 9 -3M-19 2Q-3 8 12 3'), 0.9); }); }
function backSprite(L) { return sprite(W2.back + LBL.indexOf(L) * 10, 60, 60, 30, 36, (g) => {
  const coat = svg('M-10 -26Q0 -30 10 -26Q15 -17 14 -5L19 14Q9 19 0 17Q-9 20 -18 14L-14 -5Q-15 -17 -10 -26Z'); g.fillStyle = L.key; g.fill(coat); const red = svg('M-8 -24Q0 -27 8 -24Q12 -16 11 -4L15 12Q8 15 1 14Q-7 17 -15 12L-11 -4Q-12 -16 -8 -24Z'); ink(g, L.red, red, 0.8, 0.5, 0.5);
  line(g, L.key, svg('M-6 2L-10 13M1 2L1 13M7 2L10 12'), 1.6); g.fillStyle = L.key; g.fill(cut(-13, -3, 13, -4, 13, 1, -13, 2));
  const b = svg('M-13 -13Q-14 -25 -2 -26Q12 -27 14 -14Q14 -4 0 -3Q-12 -3 -13 -13Z'); g.fillStyle = L.key; g.fill(b); g.fillStyle = L.paper; for (const [x, y] of [[-8, -19], [-1, -22], [7, -20], [-9, -11], [-2, -14], [5, -12], [10, -14], [1, -7], [-5, -7]]) { g.beginPath(); g.arc(x, y, 1.45, 0, TAU); g.fill(); } line(g, L.paper, svg('M-11 -24Q-5 -21 0 -25Q6 -21 12 -23'), 1.7); }); }
function leg(ctx, L, side, ph, run = 0) { // forward foot is higher on the page, the lifted foot shows its sole
  const f = Math.cos(ph), up = Math.max(0, -Math.sin(ph)), x0 = side * 5.5, x1 = side * (6.5 + up * (1.5 + run * 3)), y1 = 22 - f * (3.6 + run * 5) - up * (5 + run * 5), kx = side * (8 + up * (2 + run * 4)), ky = 9 - up * (4 + run * 1) - f * (1.5 + run * 2);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = L.key; ctx.lineWidth = 8.4; ctx.beginPath(); ctx.moveTo(x0, -1); ctx.lineTo(kx, ky); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = L.paper; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(lerp(kx, x1, 0.25), lerp(ky, y1, 0.25)); ctx.lineTo(x1, y1 - 2); ctx.stroke();
  ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(x1 + side * 0.8, y1 + 2.5 - up * 0.5, 5.2, 3.2 + up * 2.6, side * 0.15, 0, TAU); ctx.fill(); if (up > 0.35) { ctx.fillStyle = L.gold; ctx.beginPath(); ctx.ellipse(x1 + side * 0.8, y1 + 2.2, 3, 3.2 * up, side * 0.15, 0, TAU); ctx.fill(); }
}
let wRun = 0, wHeld = 0, wSide = 1;
function arm(ctx, L, x0, y0, x1, y1) { // sleeve, then a fist
  ctx.lineCap = 'round'; ctx.strokeStyle = L.key; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = L.red; ctx.lineWidth = 6.4; ctx.stroke();
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, hx = x1 + (x1 - x0) / l * 4, hy = y1 + (y1 - y0) / l * 4; ctx.fillStyle = L.key; ctx.beginPath(); ctx.arc(hx, hy, 4.4, 0, TAU); ctx.fill(); ctx.fillStyle = L.paper; ctx.beginPath(); ctx.arc(hx, hy, 2.9, 0, TAU); ctx.fill();
}
function face(ctx, L, q, e, yell) {
  ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(q * 5 * e, -27, 8.4, 8.4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = L.paper; ctx.beginPath(); ctx.moveTo(q * 6 * e, -33); ctx.quadraticCurveTo(q * 13 * e, -32, q * 12.6 * e, -27); ctx.lineTo(q * 15 * e, -24.6); ctx.lineTo(q * 12 * e, -23.4); ctx.quadraticCurveTo(q * 11 * e, -19.6, q * 6.4 * e, -20.4); ctx.fill();
  ctx.fillStyle = L.key; ctx.fillRect(q * 10 * e - 0.9, -28.4, 1.9, 2.4); if (yell) { ctx.beginPath(); ctx.ellipse(q * 9.6, -22.4, 1.9, 1.5, 0, 0, TAU); ctx.fill(); }
}
// held: a tug of war. Heels in, body thrown back from the idea, one arm straight down the line. q = the idea's side.
function tug(ctx, L, x, y, t, heldBy, scale, q, h, pushing) {
  const m = calm(), j = Math.sin(t * (pushing ? 34 : 23)) * (pushing ? 1.1 : 0.6) * m, a = -q * (0.3 + 0.1 * h + (pushing ? 0.06 : 0)), hx = -q * 4 + j, hy = 3;
  const at = (u, v) => [hx + Math.cos(a) * u - Math.sin(a) * v, hy + Math.sin(a) * u + Math.cos(a) * v];
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  // two skids behind the heels, a little earth pushed up in front of them
  lens(ctx, L.key, q * 15, 27, -q * 20, 29, 2.6, 1); lens(ctx, L.key, q * 6, 32, -q * 30, 34, 2.6, 1);
  strokes(ctx, L.key, [[q * 24, 25, q * 29, 18, 0, 1.6], [q * 26, 28, q * 34, 25, 0, 1.6], [q * 17, 33, q * 25, 32, 0, 1.4]]);
  for (const [fx, fy, k] of [[17, 22, 4], [8, 27, -4]]) {
    ctx.lineCap = 'round'; ctx.strokeStyle = L.key; ctx.lineWidth = 8.4; ctx.beginPath(); ctx.moveTo(hx + q * k, 8); ctx.lineTo(q * fx, fy); ctx.stroke(); ctx.strokeStyle = L.paper; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(lerp(hx + q * k, q * fx, 0.55), lerp(8, fy, 0.55)); ctx.lineTo(q * (fx - 1), fy - 1); ctx.stroke();
    ctx.save(); ctx.translate(q * fx, fy); ctx.rotate(-q * 0.75); ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(q * 3.4, 1, 7, 3.7, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  // the far hand braces on the staff
  const f0 = at(-q * 10, -18), f1 = [f0[0] - q * 11, f0[1] + 9]; ctx.strokeStyle = L.key; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f1[0] + q * 2, f1[1] - 17); ctx.lineTo(f1[0] - q * 9, 28); ctx.stroke(); arm(ctx, L, ...f0, ...f1);
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(a); put(ctx, backSprite(L), 0, 0); ctx.restore();
  // the line is tight, so it is straight
  const n0 = at(q * 9, -19), tx = (heldBy.x - x) / scale, ty = (heldBy.y - y) / scale, dl = Math.hypot(tx - n0[0], ty - n0[1]) || 1, ux = (tx - n0[0]) / dl, uy = (ty - n0[1]) / dl, r = Math.min(24, dl * 0.6), e = dl - Math.min(32, dl * 0.42);
  if (e > r) { ctx.strokeStyle = L.key; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(n0[0] + ux * r, n0[1] + uy * r); ctx.lineTo(n0[0] + ux * e, n0[1] + uy * e); ctx.stroke(); }
  arm(ctx, L, ...n0, n0[0] + ux * r, n0[1] + uy * r);
  ctx.translate(hx, hy - 3); ctx.rotate(a); face(ctx, L, q, 1, true); ctx.translate(-q * 7, -35); ctx.rotate(-q * 0.42); put(ctx, hatSprite(L), 0, 0);
  ctx.restore();
}
function labelWalker(ctx, x, y, t, pushing, heldBy, focus, scale, caught, fast = 0) {
  const L = lbl(place), dt = clamp(t - wLast, 0, 0.05), held = heldBy && typeof heldBy === 'object'; wLast = t;
  wPush += ((pushing ? 1 : 0) - wPush) * Math.min(1, dt * 12); wRun += ((held && wHeld > 0.35 ? 0 : fast) - wRun) * Math.min(1, dt * 8); wPhase += dt * lerp(7.4 + wRun * 2.6, 13.5, wPush); wHeld += ((held ? clamp(+(caught ?? 1), 0, 1) : 0) - wHeld) * clamp(dt * 16, 0.2, 1); // t runs slow in the lessons, being grabbed must not
  let pull = 0; if (held) { const d = heldBy.x - x; pull = clamp(d / (70 * scale), -1, 1); if (Math.abs(d) > 8 * scale) wSide = Math.sign(d); }
  wLean += (pull - wLean) * Math.min(1, dt * 9);
  if (held && wHeld > 0.35) { tug(ctx, L, x, y, t, heldBy, scale, wSide, wHeld, pushing); return; }
  const s = Math.sin(wPhase), look = wLean, p = wPush, m = calm(), n = wRun, u = n * (1 - p), hop = Math.abs(Math.cos(wPhase)), fly = hop * hop * u * 7; // fly: both feet off the road
  if (held) { // a first tug from afar: a thin line that starts clear of the hat
    const ox = x, oy = y - 16 * scale, dx = heldBy.x - ox, dy = heldBy.y - oy, d = Math.hypot(dx, dy) || 1, a = 52 * scale / d; if (a < 0.6) lens(ctx, L.key, ox + dx * a, oy + dy * a, ox + dx * 0.78, oy + dy * 0.78, 1.3);
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = L.key; ctx.beginPath(); for (let i = 0; i < 4; i++) { const q = 15 - i * 3 - fly * 0.4; ctx.rect(-q + 3, 24 + i * 2.1 + u * 3, q * 2, 1.1); } ctx.fill(); // shadow as cut lines
  if (p > 0.3) strokes(ctx, L.key, [[-24, 24, -40, 31, 0, 1.6 * p], [-20, 31, -33, 38, 0, 1.4 * p]]);
  ctx.translate(0, -fly);
  const kick = s > 0 ? 1 : -1, back = u > 0.3 && Math.abs(s) > 0.15; // running, the foot that is up comes towards us, over the coat
  for (const q of [-1, 1]) if (!(back && q === kick)) leg(ctx, L, q, wPhase + (q > 0 ? Math.PI : 0), u);
  // pushing: the whole body goes into the road, staff planted ahead, coat streaming behind
  // running: chest down, elbows out, staff carried level, coat and hat cords blown back towards us
  ctx.translate(s * (1.1 + u * 1.6) + p * 3, -2 - hop * 2.4 * (1 - u) + p * 3 + u * 2); ctx.rotate(look * (0.17 - u * 0.1) + s * (0.03 + u * 0.06) + p * 0.3 + u * 0.2 + (focus < 30 ? Math.sin(t * 31) * 0.03 * m : 0)); ctx.scale(1 + u * 0.04, 1 - p * 0.08 - u * 0.1);
  const hand = [lerp(19, 17, p), lerp(-20 - s * 3, -33, p)], foot = [lerp(23 + s * 1.5, 42, p), lerp(25 - Math.max(0, s) * 6, 13 + s * 2, p)], ry = -9 + s * 5;
  ctx.strokeStyle = L.key; ctx.lineWidth = 2.6 + p * 0.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(lerp(hand[0], 37, u), lerp(hand[1], ry - 13, u)); ctx.lineTo(lerp(foot[0], -31, u), lerp(foot[1], ry + 9, u)); ctx.stroke();
  const tail = (x0, y0, x1, y1, d, k, w) => { const X = lerp(x0, x1, k), Y = lerp(y0, y1, k), o = new Path2D(); o.moveTo(x0 + 3, y0 - d); o.quadraticCurveTo((x0 + X) / 2, y0 - d + 3 + w, X, Y); o.quadraticCurveTo((x0 + X) / 2 + 5, (y0 + Y) / 2 + 7, x0 + 9, y0 + d); o.closePath(); line(ctx, L.key, o, 4); ctx.fillStyle = L.red; ctx.fill(o); lens(ctx, L.key, x0, y0, lerp(x0, X, 0.8), lerp(y0, Y, 0.8), 1.4, 2); };
  if (p > 0.25) { const w = Math.sin(t * 17) * 3 * m; tail(-9, 4, -40, 17 + w, 9, p, w); tail(-6, 11, -31, 31 - w, 9, p, w); }
  if (u > 0.12) { const w = Math.sin(t * 16) * 3 * m; tail(-9, 2, -45, 10 + w, 8, u, w); tail(-7, 9, -37, 25 - w, 9, u, w); }
  for (let q = -1; q < 2; q += 2) {
    const hy = -4 - q * s * 3.6, g = q > 0 ? p : 0;
    if (u > 0.3) { const ex = q * lerp(17, 24, u), ey = lerp(hy - 5, -9 + q * s * 3, u), fx = q * lerp(17, 17, u), fy = lerp(hy - 4, ry + (q > 0 ? -6 : 4) - q * s * 2, u); arm(ctx, L, q * 10, -19, ex, ey); arm(ctx, L, ex, ey, fx, fy); } else arm(ctx, L, q * 10, -19, lerp(q * 17, 20, g), lerp(hy - 5, -18, g));
  }
  put(ctx, backSprite(L), 0, 3);
  if (Math.abs(look) > 0.18) face(ctx, L, Math.sign(look), Math.min(1, (Math.abs(look) - 0.18) * 2)); else { ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(0, -27, 7.6, 7.6, 0, 0, TAU); ctx.fill(); }
  if (back) { // sole up
    const k = Math.abs(s) * u, X = kick * 9 - 2, Y = lerp(24, 9, k); ctx.lineCap = 'round'; ctx.strokeStyle = L.key; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(kick * 8, 19); ctx.lineTo(X, Y + 5); ctx.stroke(); ctx.strokeStyle = L.paper; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(X, Y, 6.6, 8.6, kick * 0.2, 0, TAU); ctx.fill(); ctx.fillStyle = L.gold; ctx.beginPath(); ctx.ellipse(X, Y, 4, 6, kick * 0.2, 0, TAU); ctx.fill(); strokes(ctx, L.key, [[X - 3.6, Y - 1, X + 3.6, Y - 1.4, 0, 1]]);
  }
  if (n > 0.12) for (const q of [0, 1]) { // hat cords: two thin ribbons in the same wind
    const w = Math.sin(t * 13 + q * 1.9) * 4 * m, l = n * (q ? 34 : 44), x0 = -10, y0 = -29 + q * 3, X = x0 - l, Y = y0 + (q ? 13 : 3) * n + w, o = new Path2D(); o.moveTo(x0, y0 - 2); o.bezierCurveTo(x0 - l * 0.35, y0 - 7 - w, x0 - l * 0.6, y0 + 8 + w, X, Y); o.bezierCurveTo(x0 - l * 0.6, y0 + 11.5 + w, x0 - l * 0.35, y0 - 2 - w, x0, y0 + 2); o.closePath(); line(ctx, L.key, o, 3); ctx.fillStyle = L.paper; ctx.fill(o);
  }
  ctx.translate(look * 4 + p * 3, -35 - s * 0.5 + p * 4 + u * 2); ctx.rotate(look * 0.16 + p * 0.1 - s * u * 0.08); put(ctx, hatSprite(L), 0, 0); ctx.restore();
}
function labelIdea(ctx, x, y, t, shape, size, theme, move, pull, state, alpha, scale) {
  const L = lbl(place), cold = state === 'cold', gold = state === 'gold', parked = state === 'parked', touch = state === 'caught', m = calm(); let k = (ideaRadius(size) / 27) * scale, rot = 0, sx = 1, sy = 1, dy = 0;
  if (parked) { k *= 0.3 + 0.7 * alpha; rot = (1 - alpha) * 4 * m; alpha = 1; } else if (!cold && !gold) { // each move has its own weight; a still idea is still
    if (move === 'zigzag') rot = Math.sin(t * 4.2) * 0.2 * m; else if (move === 'chase') { dy = -Math.abs(Math.sin(t * 5)) * 5 * m; sy = 1 - Math.max(0, 0.25 - Math.abs(Math.sin(t * 5))) * 0.5; sx = 2 - sy; } else if (move === 'orbit') rot = Math.sin(t * 2.6) * 0.14 * m;
    if (touch) { sx = 1.14 + Math.sin(t * 24) * 0.06 * m; sy = 0.92; }
  }
  const pa = ctx.globalAlpha; ctx.globalAlpha = pa * alpha; ctx.save(); ctx.translate(x, y + dy); if (gold) put(ctx, raysSprite(), 0, 0, k); ctx.rotate(rot); ctx.scale(sx * k, sy * k); put(ctx, objectSprite(shape, theme, L, cold ? 1 : gold ? 2 : 0), 0, 0);
  if (move === 'split' && !cold && !gold && !parked) { ctx.strokeStyle = L.paper; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-3, -34); ctx.lineTo(4, -15); ctx.lineTo(-4, 1); ctx.lineTo(4, 15); ctx.lineTo(-2, 34); ctx.stroke(); }
  ctx.restore(); ctx.globalAlpha = pa;
}
