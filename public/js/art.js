// kxneki art: vintage Japanese matchbox labels, printed in code. Original drawings, no copied label.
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
    lane:   { paper: '#eeb13a', tone: '#f4c25c', mid: '#cf8f22', dark: '#1d5c52', path: '#f8dc97', edge: '#d43a26', sky: '#f8dc97', sun: '#d43a26', key: '#241715' },
    market: { paper: '#e58a70', tone: '#ec9c81', mid: '#c4634c', dark: '#1f4f6b', path: '#f9d9a4', edge: '#1f4f6b', sky: '#f6c04a', sun: '#c9301f', key: '#241715' },
    rain:   { paper: '#86b3a6', tone: '#96c0b2', mid: '#5f9187', dark: '#1f3f66', path: '#d9e2c2', edge: '#1f3f66', sky: '#c3d5bd', sun: '#d43a26', key: '#16233a' },
    night:  { paper: '#27345c', tone: '#2f3d69', mid: '#1b2546', dark: '#7f6a3c', path: '#8c8568', edge: '#c9922b', sky: '#1b2546', sun: '#ecc35c', key: '#0f1428' },
    stairs: { paper: '#a9b24a', tone: '#b7bf5c', mid: '#848e30', dark: '#6b2a33', path: '#efe2a6', edge: '#6b2a33', sky: '#efe2a6', sun: '#d43a26', key: '#2a1517' },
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
function star(cx, cy, R, r, n, rot = -Math.PI / 2) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, q = i % 2 ? r : R; p.push(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } return cut(...p); }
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
const MX = 1.3, MY = 1; // how far the colour plates slip against the key plate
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
// die-cut edge in light paper, then the fat key block
function silhouette(g, path, key = PAL.key, lw = 5, halo = 5) {
  if (halo) { line(g, PAL.light, path, lw + halo * 2); }
  line(g, key, path, lw); g.fillStyle = PAL.light; g.fill(path);
}

let S = 2, CACHE = new Map(), LABELS = new Map(), TAGS = new Map();
function clearCaches() { CACHE.clear(); LABELS.clear(); TAGS.clear(); worldKey = -1; }
function build(w, h, ax, ay, scale, draw) {
  const c = newCanvas(w * scale, h * scale), g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, ax * scale, ay * scale); draw(g);
  return { c, w, h, ax, ay };
}
function put(ctx, s, x, y, sc = 1) { ctx.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, s.w * sc, s.h * sc); }
function sprite(id, w, h, ax, ay, draw) { let s = CACHE.get(id); if (!s) { s = build(w, h, ax, ay, S, draw); CACHE.set(id, s); } return s; }

let place = 0, light = 1, P = PAL.places.lane;

// ---------- the world ----------
let worldKey = -1, ground = null, sky = null, hills = null, frame = null, road = null, roadHalf = -1, HZ = 120;
const TINTS = (() => {
  const day = [[1, 255, 255, 255], [0.6, 255, 238, 200], [0.3, 250, 184, 128], [0.12, 226, 128, 104], [0, 150, 92, 122]];
  const nite = [[1, 255, 255, 255], [0.5, 232, 220, 240], [0, 150, 140, 200]];
  const mk = (st) => Array.from({ length: 65 }, (_, i) => {
    const l = i / 64; let a = st[0], b = st[st.length - 1];
    for (let q = 0; q < st.length - 1; q++) if (l <= st[q][0] && l >= st[q + 1][0]) { a = st[q]; b = st[q + 1]; }
    const k = a[0] === b[0] ? 0 : (a[0] - l) / (a[0] - b[0]);
    return `rgb(${[1, 2, 3].map((n) => Math.round(lerp(a[n], b[n], k))).join(',')})`;
  });
  return [mk(day), mk(nite)];
})();
const TILE = 240;

function buildWorld(w, h, px) {
  HZ = clamp(h * 0.19, 84, 150);
  const seed = place + 3;
  ground = build(w, h, 0, 0, S, (g) => {
    g.fillStyle = P.paper; g.fillRect(0, 0, w, h);
    const rays = new Path2D(), R = Math.hypot(w, h) * 1.2, n = 26; // tonal rays, paper on paper
    for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; rays.moveTo(px, HZ - 20); rays.lineTo(px + Math.cos(a) * R, HZ - 20 + Math.sin(a) * R); rays.lineTo(px + Math.cos(b) * R, HZ - 20 + Math.sin(b) * R); rays.closePath(); }
    ink(g, P.tone, rays, 0, 0, 1);
    const r = rng(seed); g.globalAlpha = 0.16; // fibres in cheap stock
    for (let i = 0; i < w * h / 900; i++) { g.fillStyle = r() < 0.5 ? P.mid : P.path; g.fillRect(r() * w, r() * h, 0.6 + r() * 3, 0.6); }
    g.globalAlpha = 1;
  });
  sky = build(w, HZ, 0, 0, S, (g) => {
    g.fillStyle = P.sky; g.fillRect(0, 0, w, HZ);
    const bars = new Path2D(), r = rng(seed);
    if (place === 3) for (let i = 0; i < w / 14; i++) bars.addPath(star(r() * w, r() * HZ * 0.8, 1.2 + r() * 2.4, 0.7, 4));
    else for (let i = 0; i < 6; i++) { const y = 10 + i * HZ / 7, x = r() * w * 0.7, l = 60 + r() * w * 0.4; bars.addPath(cut(x, y, x + l, y - 1, x + l + 6, y + 2.5, x + l - 3, y + 5, x - 6, y + 4)); }
    ink(g, place === 3 ? P.dark : P.tone, bars, 0, 0, 1);
  });
  hills = build(w, HZ + 10, 0, 0, S, (g) => {
    const top = (x, a, f, o) => HZ - 8 - a * (0.55 + 0.45 * Math.sin(x * f + o)) ;
    const range = (a, f, o, base) => { const p = [-9, base]; for (let x = -9; x <= w + 12; x += 9) p.push(x, place === 4 || place === 2 ? HZ - 6 - a * Math.abs(((x * f * 0.32 + o) % 1 + 1) % 1 - 0.5) * 2 : top(x, a, f, o)); p.push(w + 12, base); return cut(...p); };
    if (place === 1) { // roofs
      const p = new Path2D(), r = rng(9); for (let x = -20; x < w + 20;) { const q = 44 + r() * 34, y = HZ - 16 - r() * 22; p.addPath(cut(x - 5, y, x + q * 0.2, y - 14, x + q * 0.8, y - 14, x + q + 5, y, x + q, y + 2, x + q, HZ + 4, x, HZ + 4, x, y + 2)); x += q + 3; }
      line(g, P.key, p, 3); ink(g, P.dark, p);
    } else {
      const back = range(HZ * 0.42, 0.021, seed, HZ + 4), front = range(HZ * 0.22, 0.034, seed * 2.2, HZ + 4);
      ink(g, P.mid, back, 0, 0); line(g, P.key, front, 3.5); ink(g, place === 3 ? '#141b36' : P.dark, front);
    }
    g.fillStyle = P.key; g.fillRect(0, HZ - 1, w, 4.5); g.fillStyle = P.edge; g.fillRect(0, HZ + 3.5, w, 3);
  });
  const B = 9;
  frame = build(w, h, 0, 0, S, (g) => {
    const o = new Path2D(); o.rect(0, 0, w, h); o.rect(B, B, w - B * 2, h - B * 2);
    const save = g.fillStyle; g.fillStyle = P.edge; g.fill(o, 'evenodd'); g.fillStyle = save;
    g.strokeStyle = P.key; g.lineWidth = 2.6; g.strokeRect(B, B, w - B * 2, h - B * 2);
    g.strokeStyle = P.path; g.lineWidth = 1.6; g.strokeRect(B * 0.45, B * 0.45, w - B * 0.9, h - B * 0.9);
    for (const [x, y] of [[B, B], [w - B, B], [B, h - B], [w - B, h - B]]) { const c = star(x, y, 13, 10, 8); g.fillStyle = P.key; g.fill(c); const d = blob(x, y, 7.5, 7.5, 4); g.fillStyle = P.path; g.fill(d); g.fillStyle = P.edge; g.fill(blob(x, y, 3.6, 3.6, 5)); }
  });
}
function buildRoad(half) {
  const W = half * 2 + 40, m = W / 2;
  road = build(W, TILE + 2, m, 0, S, (g) => {
    const wob = (y, o) => Math.sin((y / TILE) * TAU * 2 + o) * 1.6 + Math.sin((y / TILE) * TAU * 5 + o * 2) * 0.9;
    const strip = (a, b, o1, o2) => { const p = []; for (let y = -12; y <= TILE + 14; y += 6) p.push(a + wob(y, o1), y); for (let y = TILE + 14; y >= -12; y -= 6) p.push(b + wob(y, o2), y); return cut(...p); };
    g.fillStyle = P.edge; g.fill(strip(-half - 9, half + 9, 1, 2)); g.fillStyle = P.key; g.fill(strip(-half - 4.5, half + 4.5, 1, 2));
    g.fillStyle = P.path; g.fill(strip(-half, half, 1, 2));
    g.save(); g.clip(strip(-half, half, 1, 2)); const r = rng(place + 21);
    const marks = new Path2D();
    if (place === 4) { for (let y = 0; y < TILE + 24; y += 24) { g.fillStyle = P.paper; g.fillRect(-half, y + 3, half * 2, 6); g.fillStyle = P.key; g.fillRect(-half, y, half * 2, 3); } } else if (place === 1) {
      for (let y = 0; y < TILE + 30; y += 30) { const o = ((y / 30) % 2) * 15; g.fillStyle = P.tone; g.fillRect(-half, y, half * 2, 2.4); for (let x = -half - 15 + o; x < half; x += 30) g.fillRect(x, y, 2.4, 30); }
    } else for (let i = 0; i < 22; i++) { const x = (r() * 2 - 1) * half * 0.9, y = 10 + r() * (TILE - 20), s = 2 + r() * 5; marks.addPath(place === 2 ? blob(x, y, s * 2, s * 0.8, i) : cut(x - s, y, x, y - s * 0.5, x + s, y + 0.5, x, y + s * 0.4)); }
    g.fillStyle = place === 3 ? P.mid : P.tone; g.fill(marks); g.restore();
  });
  roadHalf = half;
}

// scenery stays in two quiet inks so the ideas own the loud ones
const SCENE = {
  pine(g) { const a = cut(0, -62, 15, -38, 8, -39, 21, -18, 11, -20, 24, 0, -24, 0, -12, -20, -20, -18, -8, -39, -15, -38); g.fillStyle = P.key; g.fillRect(-4, -2, 8, 12); ink(g, P.dark, a); line(g, P.key, a, 2.4); line(g, P.mid, svg('M-3 -44L-8 -30M4 -26L9 -12M-6 -20L-12 -6'), 2.6); },
  tuft(g) { const a = cut(-15, 0, -17, -13, -8, -5, -5, -21, 1, -5, 8, -17, 9, -4, 17, -10, 14, 0); ink(g, P.mid, a); line(g, P.key, svg('M-15 0L14 0'), 2); },
  stone(g) { const a = cut(-10, 0, -9, -26, -3, -31, 6, -30, 10, -24, 11, 0); ink(g, P.path, a); line(g, P.key, a, 2.8); line(g, P.mid, svg('M-3 -23L4 -23M0 -23L0 -9M-4 -15L4 -15'), 2.4); },
  house(g) { const r = cut(-38, -26, -20, -52, 20, -52, 38, -26, 31, -27, 31, -23, -31, -23, -31, -27); const b = cut(-28, -26, 28, -26, 28, 0, -28, 0); ink(g, P.path, b); line(g, P.key, b, 2.6); ink(g, P.dark, r); line(g, P.key, r, 2.6); line(g, P.key, svg('M-14 -20V0M0 -20V0M14 -20V0M-26 -11H26'), 1.8); line(g, P.mid, svg('M-16 -49L-26 -29M-4 -49L-8 -29M8 -49L10 -29M19 -49L27 -29'), 1.8); },
  stall(g) { const b = cut(-32, -24, 32, -24, 32, 0, -32, 0); ink(g, P.mid, b); line(g, P.key, b, 2.6); const a = cut(-40, -36, -30, -58, 30, -58, 40, -36, 32, -30, 24, -36, 16, -30, 8, -36, 0, -30, -8, -36, -16, -30, -24, -36, -32, -30); ink(g, P.path, a); g.save(); g.clip(a); ink(g, P.dark, join(cut(-30, -60, -18, -60, -24, -28, -40, -28), cut(-6, -60, 6, -60, 8, -28, -8, -28), cut(18, -60, 30, -60, 40, -28, 24, -28)), 0, 0); g.restore(); line(g, P.key, a, 2.6); line(g, P.key, svg('M-30 -34V-24M30 -34V-24'), 3); g.fillStyle = P.path; for (let i = 0; i < 5; i++) g.fill(blob(-22 + i * 11, -26, 5, 5, i)); for (let i = 0; i < 5; i++) line(g, P.key, blob(-22 + i * 11, -26, 5, 5, i), 1.8); },
  crate(g) { const a = cut(-15, 0, -16, -20, 15, -21, 16, 0); ink(g, P.path, a); line(g, P.key, a, 2.6); line(g, P.mid, svg('M-13 -14L13 -14M-13 -7L13 -7'), 2.4); },
  brolly(g) { const a = svg('M-32 -26Q-20 -50 0 -52Q20 -50 32 -26Q24 -31 16 -26Q8 -31 0 -26Q-8 -31 -16 -26Q-24 -31 -32 -26Z'); line(g, P.key, svg('M0 -30L0 2Q0 8 6 6'), 3); ink(g, P.dark, a); line(g, P.key, a, 2.6); line(g, P.tone, svg('M0 -50L0 -28M-5 -49Q-14 -40 -16 -29M5 -49Q14 -40 16 -29'), 2); },
  willow(g) { line(g, P.key, svg('M2 6Q-4 -20 4 -46'), 7); const r = rng(5); const a = new Path2D(); for (let i = 0; i < 11; i++) { const x = -30 + i * 6; a.moveTo(4, -52 + Math.abs(i - 5)); a.quadraticCurveTo(x, -62, x, -14 - r() * 18); } line(g, P.dark, a, 3.6); },
  reed(g) { line(g, P.dark, svg('M-9 0Q-11 -20 -16 -30M-2 0Q-2 -22 0 -40M6 0Q8 -16 15 -26'), 3); ink(g, P.mid, join(blob(-16, -33, 3.4, 8, 1), blob(0, -44, 3.6, 9, 2), blob(16, -29, 3.4, 8, 3))); },
  toro(g) { const a = join(cut(-15, 0, -11, -7, 11, -7, 15, 0), cut(-5, -7, -4, -26, 4, -26, 5, -7), cut(-11, -26, 11, -26, 10, -41, -10, -41), cut(-19, -40, -8, -51, 8, -51, 19, -40), blob(0, -54, 4, 4, 3)); line(g, P.key, a, 4); ink(g, P.mid, a); g.fillStyle = place === 3 ? PAL.yellow : P.path; g.fill(cut(-5, -29, 5, -29, 5, -38, -5, -38)); },
  gate(g) { const a = join(cut(-26, 0, -23, -50, -16, -50, -18, 0), cut(26, 0, 23, -50, 16, -50, 18, 0), cut(-30, -40, 30, -40, 30, -34, -30, -34), cut(-38, -58, -30, -54, 30, -54, 38, -58, 34, -47, -34, -47)); line(g, P.key, a, 3.6); ink(g, P.dark, a); },
};
const SETS = [['pine', 'tuft', 'stone', 'house', 'tuft', 'pine'], ['stall', 'crate', 'stall', 'house', 'stall', 'crate'], ['willow', 'reed', 'brolly', 'reed', 'willow', 'stone'], ['pine', 'toro', 'tuft', 'pine', 'house', 'toro'], ['pine', 'toro', 'tuft', 'gate', 'pine', 'stone']];
const SCENE_IDS = Object.keys(SCENE);

function setPlace(name) { let i = PLACES.indexOf(name); if (i < 0) i = 0; place = i; P = PAL.places[PLACES[i]]; }

export function drawWorld(ctx, o) {
  const { w, h, camY = 0, t = 0, pathX = 200, pathHalf = 46 } = o;
  setPlace(o.place); light = clamp(o.light ?? 1, 0, 1);
  const want = clamp(Math.ceil((ctx.canvas.width / w) * 2) / 2, 1, 3);
  if (want !== S) { S = want; clearCaches(); }
  const key = place + Math.round(w * 2) * 8 + Math.round(h * 2) * 65536 + pathX * 1e10;
  if (key !== worldKey) { worldKey = key; buildWorld(w, h, pathX); roadHalf = -1; }
  if (roadHalf !== pathHalf) buildRoad(pathHalf);
  put(ctx, ground, 0, 0);
  let off = (camY % TILE + TILE) % TILE; // how far the tile has slid down
  for (let y = h + off - TILE; y > HZ - TILE; y -= TILE) put(ctx, road, pathX, y);
  const STEP = 86, set = SETS[place], first = Math.floor(camY / STEP) - 1, last = Math.ceil((camY + h) / STEP);
  for (let i = last; i >= first; i--) for (let side = -1; side <= 1; side += 2) {
    const room = side < 0 ? pathX : w - pathX, gap = place === 1 ? 52 : 40;
    for (let col = 0, x = pathHalf + gap; x < room + 30; col++, x += 78) {
      const r = hash(i, side * 7 + col * 13, place), r2 = hash(i, side * 5 + col, place + 9);
      if (r2 < (place === 1 && col === 0 ? 0.12 : 0.42)) continue;
      const kind = set[(r * set.length) | 0], y = h - (i * STEP + r2 * 50 - camY);
      if (y < HZ - 4) continue;
      put(ctx, sprite(1000 + place * 32 + SCENE_IDS.indexOf(kind), 92, 84, 46, 70, SCENE[kind]), pathX + side * (x + r2 * 26), y);
    }
  }
  put(ctx, sky, 0, 0);
  const sunR = Math.min(34, HZ * 0.27), sy = lerp(HZ + sunR * 0.8, sunR + 16, light);
  put(ctx, sprite(1400 + place, 90, 90, 45, 45, (g) => { const d = blob(0, 0, 32, 32, 8, 0.02, 14); line(g, P.key, d, 3); ink(g, P.sun, d); if (place === 3) { ink(g, P.sky, blob(12, -6, 25, 25, 9, 0.02, 14), 0, 0, 0); } }), pathX + (w * 0.27) * (place === 3 ? -1 : 1), sy, sunR / 32);
  put(ctx, hills, 0, 0);
  if (light < 0.98) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = TINTS[place === 3 ? 1 : 0][Math.round(light * 64)]; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
  if (place === 2) {
    ctx.strokeStyle = P.key; ctx.lineWidth = 1.1; ctx.beginPath(); const n = Math.min(90, (w * h) / 5200), sp = 420 * calm();
    for (let i = 0; i < n; i++) { const l = 26 + hash(i, 3, 1) * 40, y = ((hash(i, 1, 1) * (h + 90) + t * sp * (0.8 + hash(i, 5, 2) * 0.4)) % (h + 90)) - 70, x = hash(i, 2, 1) * (w + 60) - y * 0.16; ctx.moveTo(x, y); ctx.lineTo(x - l * 0.16, y + l); }
    ctx.stroke();
  }
  put(ctx, frame, 0, 0);
}
// extra, for `night`: everything outside the lantern goes dark. Call after drawWorld and before the ideas, so ideas still show.
export function drawLantern(ctx, { w, h, x, y, r = 120, t = 0 }) {
  const k = 1 + Math.sin(t * 5) * 0.012 * calm();
  for (let q = 0; q < 2; q++) {
    const R = r * k * (q ? 1.14 : 1); ctx.fillStyle = q ? 'rgba(12,16,34,.72)' : 'rgba(12,16,34,.38)'; ctx.beginPath(); ctx.rect(0, 0, w, h);
    for (let i = 0; i <= 48; i++) { const a = -(i / 48) * TAU, z = R * (i % 2 ? 0.965 : 1.02); if (i) ctx.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); else ctx.moveTo(x + Math.cos(a) * z, y + Math.sin(a) * z); }
    ctx.closePath(); ctx.fill('evenodd');
  }
}

// ---------- the walker ----------
let wPhase = 0, wLast = 0, wLean = 0, wPush = 0;
function legSprite() { return sprite(1500, 20, 24, 10, 5, (g) => { const a = cut(-4, -3, 4, -3, 4, 9, 6, 14, -5, 14, -4, 9); silhouette(g, a, PAL.key, 3, 2); ink(g, PAL.key, a, 0, 0, 0); }); }
function walkerSprite() {
  return sprite(1501, 64, 64, 32, 50, (g) => {
    const coat = cut(-11, -22, 11, -22, 15, 0, -15, 0), hat = cut(-21, -20, -15, -26, -2, -39, 3, -39, 16, -26, 21, -19, 0, -16), pack = blob(0, -12, 8.5, 8, 3);
    const all = join(coat, hat); silhouette(g, all, PAL.key, 4.4, 3.4);
    ink(g, PAL.red, coat, 1, 0.6); line(g, PAL.key, coat, 2);
    ink(g, PAL.light, pack, 0.5, 0.4, 0); line(g, PAL.key, pack, 2.2); line(g, PAL.teal, svg('M-7 -13L7 -11M0 -19L0 -5'), 2.4);
    ink(g, PAL.yellow, hat, 1, 0.8); line(g, PAL.key, hat, 2.4); line(g, PAL.key, svg('M0 -37L-9 -20M1 -37L9 -20'), 1.4);
  });
}
export function drawWalker(ctx, { x, y, t = 0, pushing, heldBy, focus = 100 }) {
  const dt = clamp(t - wLast, 0, 0.05); wLast = t;
  wPush += ((pushing ? 1 : 0) - wPush) * Math.min(1, dt * 12);
  wPhase += dt * lerp(9, 17, wPush);
  let pull = 0, hx = 0, hy = 0, held = false;
  if (heldBy && typeof heldBy === 'object' && 'x' in heldBy) { hx = heldBy.x; hy = heldBy.y; held = true; pull = clamp((hx - x) / 90, -1, 1); } else if (typeof heldBy === 'number') pull = clamp(heldBy, -1, 1);
  wLean += (pull * 0.42 - wLean) * Math.min(1, dt * 10);
  const s = Math.sin(wPhase), amp = lerp(3.2, 5.6, wPush), leg = legSprite();
  if (held && isFinite(hy)) { ctx.strokeStyle = PAL.key; ctx.lineWidth = 2.4; ctx.setLineDash(DASH); ctx.lineDashOffset = -t * 40; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.quadraticCurveTo((x + hx) / 2, Math.max(y, hy) + 6, hx, hy); ctx.stroke(); ctx.setLineDash(NODASH); }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(36,23,21,.28)'; ctx.beginPath(); ctx.ellipse(2, 12, 15, 4.5, 0, 0, TAU); ctx.fill();
  if (wPush > 0.2) { ctx.strokeStyle = PAL.key; ctx.lineWidth = 2.6; ctx.beginPath(); for (let i = -1; i <= 1; i++) { const l = 9 + ((wPhase * 3 + i * 5) % 9 + 9) % 9; ctx.moveTo(i * 9, 19); ctx.lineTo(i * 9, 19 + l * wPush); } ctx.stroke(); }
  put(ctx, leg, -5, s * amp); put(ctx, leg, 5, -s * amp);
  const shiver = focus < 30 ? Math.sin(t * 34) * 0.05 * calm() : 0;
  ctx.rotate(wLean + shiver + s * 0.035); ctx.scale(1 + wPush * 0.07, 1 - wPush * 0.1 + Math.abs(s) * 0.05); put(ctx, walkerSprite(), 0, 0);
  ctx.restore();
}
const DASH = [5, 5], NODASH = [];

// ---------- the ideas ----------
const R0 = 26;
export function ideaRadius(size) { return size >= 3 ? 27 : size >= 2 ? 22 : 17; }
const IDEA = {
  gem(g, a, b) { const o = cut(-25, -8, -14, -22, 14, -22, 25, -8, 0, 25); silhouette(g, o); ink(g, a, o); ink(g, PAL.light, cut(-14, -21, 0, -21, -8, -8, -23, -8), 0.6, 0.6); ink(g, b, cut(9, -8, 24, -8, 1, 23), 0.6, 0.6); line(g, PAL.key, svg('M-25 -8L25 -8M-14 -22L-8 -8L0 24L9 -8L14 -22M-8 -8L0 -22L9 -8'), 2.4); },
  box(g, a, b) { const o = join(cut(-22, -7, 22, -8, 21, 23, -21, 22), cut(-25, -16, 25, -17, 25, -6, -25, -6)); silhouette(g, o); ink(g, a, o); ink(g, b, cut(-5, -16, 5, -16, 5, 22, -5, 22), 0.6, 0.4); line(g, PAL.key, svg('M-25 -6L25 -6M-5 -16V22M5 -16V22'), 2.4); const bow = svg('M0 -16Q-18 -31 -16 -20Q-14 -15 0 -16Q18 -31 16 -20Q14 -15 0 -16Z'); line(g, PAL.key, bow, 5); ink(g, b, bow, 0.4, 0.4); },
  bird(g, a, b) { const o = svg('M-27 -9L-15 -14Q-12 -25 0 -22Q9 -20 10 -8L27 -14L20 2Q18 20 0 20Q-16 19 -17 -4Z'); line(g, PAL.key, svg('M-4 18L-6 26M6 18L7 26'), 3); silhouette(g, o); ink(g, a, o); ink(g, PAL.light, svg('M-15 0Q-14 17 0 18Q8 18 12 13Q-2 12 -5 -2Z'), 0.5, 0.5); ink(g, PAL.yellow, cut(-28, -9, -15, -14, -16, -5), 0, 0, 0); const wng = svg('M-3 -4Q12 -10 19 0Q14 12 2 9Q-4 4 -3 -4Z'); ink(g, b, wng); line(g, PAL.key, wng, 2.4); line(g, PAL.key, svg('M-15 -14L-16 -5'), 2.2); g.fillStyle = PAL.key; g.fill(blob(-7, -13, 2.8, 2.8, 2)); },
  rocket(g, a, b) { const f = cut(-7, 14, 7, 14, 4, 21, 1, 28, -1, 21, -5, 25); silhouette(g, f, PAL.key, 4, 3); ink(g, PAL.yellow, f, 0, 0); const o = join(svg('M0 -29Q13 -16 11 12L-11 12Q-13 -16 0 -29Z'), cut(-10, -1, -22, 13, -21, 20, -9, 12), cut(10, -1, 22, 13, 21, 20, 9, 12)); silhouette(g, o); ink(g, a, o); ink(g, PAL.light, svg('M-10 -4Q-11 4 -10 11L10 11Q11 4 10 -4Z'), 0.4, 0.4); line(g, PAL.key, svg('M-11 -5L11 -5M-11 11L11 11M-10 -1V11M10 -1V11'), 2.2); const p = blob(0, 3, 5.4, 5.4, 3); ink(g, b, p, 0.4, 0.4); line(g, PAL.key, p, 2.4); },
  fruit(g, a, b) { const o = svg('M0 -11Q-10 -19 -20 -10Q-28 4 -16 18Q-8 26 0 22Q8 26 16 18Q28 4 20 -10Q10 -19 0 -11Z'); silhouette(g, o); ink(g, a, o); line(g, PAL.light, svg('M-15 -5Q-19 4 -13 12'), 4); line(g, PAL.key, svg('M0 -10Q0 -20 5 -26'), 4.4); const l = svg('M4 -17Q14 -31 26 -23Q18 -12 4 -17Z'); silhouette(g, l, PAL.key, 4, 3); ink(g, b === PAL.red ? PAL.teal : b, l); },
  lantern(g, a, b) { const o = svg('M-10 -19L10 -19Q24 -12 23 1Q23 13 10 20L-10 20Q-23 13 -23 1Q-24 -12 -10 -19Z'), c1 = cut(-11, -26, 11, -26, 11, -18, -11, -18), c2 = cut(-10, 19, 10, 19, 9, 26, -9, 26); silhouette(g, join(o, c1, c2)); ink(g, a, o); ink(g, PAL.key, join(c1, c2), 0, 0, 0); line(g, PAL.key, svg('M-20 -9Q0 -5 20 -9M-23 1Q0 5 23 1M-19 11Q0 15 19 11'), 2.2); ink(g, b, blob(0, 1, 8, 8, 6), 0.5, 0.5); line(g, PAL.key, blob(0, 1, 8, 8, 6), 2.2); },
  book(g, a, b) { const o = cut(-21, -22, 17, -25, 22, -20, 22, 18, 17, 23, -21, 23); silhouette(g, o); ink(g, PAL.light, o, 0, 0, 0); const c = cut(-21, -22, 16, -25, 16, 17, -21, 21); ink(g, a, c); line(g, PAL.key, c, 2.6); line(g, PAL.key, svg('M18 -20V19M-12 -22V20'), 2); ink(g, b, cut(-5, -15, 10, -16, 10, -2, -5, -1), 0.5, 0.5); line(g, PAL.key, cut(-5, -15, 10, -16, 10, -2, -5, -1), 2.2); line(g, PAL.light, svg('M-4 7L10 6'), 3); },
  phone(g, a, b) { const base = svg('M-12 -8L12 -8Q15 6 23 12L23 21L-23 21L-23 12Q-15 6 -12 -8Z'), rec = svg('M-27 -8Q-27 -23 0 -23Q27 -23 27 -8L15 -6L13 -13L-13 -13L-15 -6Z'); silhouette(g, join(base, rec)); ink(g, a, base); ink(g, a, rec); line(g, PAL.key, base, 2.4); line(g, PAL.key, rec, 2.4); const d = blob(0, 7, 10, 10, 4); ink(g, PAL.light, d, 0, 0, 0); line(g, PAL.key, d, 2.4); g.fillStyle = PAL.key; for (let i = 0; i < 7; i++) g.fill(blob(Math.cos(i * 0.9) * 6.3, 7 + Math.sin(i * 0.9) * 6.3, 1.5, 1.5, i)); ink(g, b, blob(0, 7, 3, 3, 3), 0, 0, 0); },
  kite(g, a, b) { const tail = svg('M0 16Q9 20 4 26Q0 30 8 32'); line(g, PAL.light, tail, 10); line(g, PAL.key, tail, 3); const o = cut(0, -29, 21, -8, 0, 18, -21, -8); silhouette(g, o); ink(g, a, o); ink(g, b, join(cut(0, -28, 20, -8, 0, -8), cut(0, -8, 0, 17, -20, -8)), 0.6, 0.6); line(g, PAL.key, svg('M0 -29V18M-21 -8H21'), 2.6); const bow = cut(-4, 22, 4, 26, 11, 21, 12, 29, 4, 26, -3, 31); ink(g, b, bow, 0, 0, 0); line(g, PAL.key, bow, 2); },
  fish(g, a, b) { const o = join(svg('M-27 1Q-18 -18 2 -17Q14 -15 19 0Q14 17 0 18Q-18 18 -27 1Z'), cut(14, 0, 29, -16, 25, 1, 29, 17)), fin = cut(-8, -15, 4, -25, 10, -14); silhouette(g, join(o, fin)); ink(g, a, o); ink(g, b, join(fin, cut(17, 0, 28, -14, 24, 1, 28, 15)), 0.5, 0.5); line(g, PAL.key, svg('M-11 -14Q-4 1 -11 16M-3 -8Q4 -4 -1 1Q5 5 -2 10M7 -9Q13 -4 8 1Q13 6 7 10'), 2.4); const e = blob(-17, -3, 4, 4, 3); ink(g, PAL.light, e, 0, 0, 0); line(g, PAL.key, e, 2); g.fillStyle = PAL.key; g.fill(blob(-17.5, -3, 1.6, 1.6, 2)); },
};
const MARK = [
  (g) => { line(g, PAL.key, blob(0, 0, 5, 5, 2), 2); g.fillStyle = PAL.key; g.fillRect(-1.9, -1.9, 3.8, 3.8); },
  (g) => { line(g, PAL.key, svg('M-4 -4L4 4M4 -4L-4 4'), 3.2); },
  (g) => { g.fillStyle = PAL.key; g.fill(star(0, 0, 6.8, 2.9, 5)); },
  (g) => { g.fillStyle = PAL.key; g.fill(svg('M0 6Q-9 -1 -5 -5Q-2 -7 0 -3Q2 -7 5 -5Q9 -1 0 6Z')); },
  (g) => { g.fillStyle = PAL.key; g.fill(cut(-2.4, -6.5, 2.4, -6.5, 1.3, 2, -1.3, 2)); g.fill(blob(0, 5, 1.9, 1.9, 2)); },
  (g) => { g.fillStyle = PAL.key; g.fill(blob(-3, -2.6, 2.4, 2.4, 1)); g.fill(blob(3, -2.6, 2.4, 2.4, 2)); g.fill(svg('M-6.4 5Q-3 -1 0 4Q3 -1 6.4 5Z')); },
];
function ideaSprite(si, ti, mode) { // mode 0 fresh, 1 cold, 2 gold
  return sprite(2000 + si * 100 + ti * 4 + mode, 80, 84, 40, 40, (g) => {
    const th = PAL.themes[THEMES[ti]], a = mode === 1 ? PAL.grey : mode === 2 ? PAL.gold : th[0], b = mode === 1 ? PAL.greyDark : mode === 2 ? PAL.red : th[1];
    IDEA[SHAPES[si]](g, a, b);
    if (mode === 0) { g.save(); g.translate(20, 19); const s = blob(0, 0, 10, 10, ti + 2, 0.03); silhouette(g, s, PAL.key, 3, 0); MARK[ti](g); g.restore(); }
  });
}
function raysSprite() { return sprite(1510, 140, 140, 70, 70, (g) => { const p = new Path2D(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, d = 0.13; p.addPath(cut(Math.cos(a) * 24, Math.sin(a) * 24, Math.cos(a - d) * 62, Math.sin(a - d) * 62, Math.cos(a + d) * (i % 2 ? 62 : 54), Math.sin(a + d) * 60)); } line(g, PAL.key, p, 4); ink(g, PAL.gold, p); }); }

export function drawIdea(ctx, { x, y, t = 0, shape, size = 2, theme, move, pull = 3, state = 'live', alpha = 1, name }) {
  let si = SHAPES.indexOf(shape), ti = THEMES.indexOf(theme); if (si < 0) si = 0; if (ti < 0) ti = 4;
  if (!(alpha > 0)) return;
  const cold = state === 'cold', gold = state === 'gold', parked = state === 'parked' || state === 'parking', touch = state === 'caught' || state === 'touch' || state === 'touching';
  const m = calm(), ph = t * 2.6 + si * 1.7 + size;
  let k = ideaRadius(size) / R0, sx = 1, sy = 1, rot = 0, dy = 0;
  if (cold) { rot = 0.12; } else if (gold) { const p = 1 + Math.sin(t * 7) * 0.06 * m; sx = sy = p; } else if (parked) { k *= 0.3 + 0.7 * alpha; rot = (1 - alpha) * 5 * m; alpha = 1; } else {
    dy = Math.sin(ph) * 2.6 * m; const q = Math.sin(ph * 2) * 0.035 * m; sx = 1 + q; sy = 1 - q;
    if (move === 'zigzag') rot = Math.sin(ph * 1.6) * 0.24 * m; else if (move === 'chase') rot = Math.sin(ph * 2.4) * 0.12 * m; else if (move === 'orbit') rot = Math.sin(ph) * 0.16 * m; else if (move === 'wait') rot = Math.sin(ph * 0.6) * 0.05 * m;
    if (touch) { const z = Math.sin(t * 26) * 0.13 * m; sx = 1.12 + z; sy = 1.02 - z; }
  }
  const pa = ctx.globalAlpha; ctx.globalAlpha = pa * alpha;
  ctx.save(); ctx.translate(x, y + dy);
  if (gold) { ctx.rotate(t * 0.7 * m); put(ctx, raysSprite(), 0, 0, k); ctx.rotate(-t * 0.7 * m); } else if (!cold && !parked) { // the harder it pulls, the more marks rush inward
    const n = 2 + pull, r = R0 * k; ctx.strokeStyle = place === 3 ? PAL.light : PAL.key; ctx.lineWidth = 1.5 + pull * 0.3; ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + si, f = 1 - ((t * (0.5 + pull * 0.16) + i * 0.37) % 1), q = r * (1.45 + f * 0.6), c = Math.cos(a), s = Math.sin(a), l = r * 0.3 * f + 2; ctx.moveTo(c * q, s * q); ctx.lineTo(c * (q + l), s * (q + l)); }
    ctx.stroke();
  }
  ctx.rotate(rot); ctx.scale(sx * k, sy * k); put(ctx, ideaSprite(si, ti, cold ? 1 : gold ? 2 : 0), 0, 0);
  if (move === 'split' && !cold && !gold && !parked) { ctx.strokeStyle = PAL.light; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-3, -30); ctx.lineTo(4, -14); ctx.lineTo(-4, 0); ctx.lineTo(4, 13); ctx.lineTo(-2, 30); ctx.stroke(); ctx.strokeStyle = PAL.key; ctx.lineWidth = 2.6; ctx.stroke(); }
  ctx.restore();
  if (name) drawTag(ctx, { x, y: y + dy + ideaRadius(size) + 15, text: name });
  ctx.globalAlpha = pa;
}
// extra: a printed paper slip for idea names and the cat's lines. x, y = centre.
export function drawTag(ctx, { x, y, text, size = 13, tone = 'paper' }) {
  if (!text) return; let m = TAGS.get(tone); if (!m) TAGS.set(tone, (m = new Map()));
  let q = m.get(text); if (!q || q.size !== size) {
    if (m.size > 60) m.clear();
    const mg = measurer(); mg.font = `${size}px ${FF}`; const tw = mg.measureText(text).width, W = tw + size * 1.3, H = size * 1.75;
    q = build(W + 8, H + 8, W / 2 + 4, H / 2 + 4, Math.max(S, 2), (g) => { const a = cut(-W / 2, -H / 2 + 1, W / 2 - 1, -H / 2, W / 2, H / 2 - 1, -W / 2 + 1, H / 2); line(g, PAL.key, a, 3.4); g.fillStyle = tone === 'red' ? PAL.red : tone === 'dark' ? PAL.key : PAL.light; g.fill(a); g.fillStyle = tone === 'paper' ? PAL.key : PAL.light; g.font = `${size}px ${FF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(text, 0, size * 0.36); });
    q.size = size; m.set(text, q);
  }
  put(ctx, q, x, y);
}
let mctx = null; function measurer() { return mctx || (mctx = newCanvas(4, 4).getContext('2d')); }

// ---------- the cat ----------
// origin = middle of its base. About 170 units tall at scale 1.
const CAT = {
  body(g) {
    const tail = svg('M44 -12Q74 -14 70 -44Q68 -58 58 -52Q60 -30 42 -30Z'), b = svg('M-30 -84Q-54 -52 -52 -14Q-52 0 -40 0L42 0Q54 0 53 -14Q53 -54 30 -84Z');
    silhouette(g, tail, PAL.key, 6, 5); ink(g, PAL.red, tail); silhouette(g, b, PAL.key, 7, 5); ink(g, PAL.light, b, 0, 0, 0);
    g.save(); g.clip(b); ink(g, PAL.red, svg('M56 -70Q26 -66 30 -40Q36 -22 60 -26Z')); ink(g, PAL.key, svg('M-60 -34Q-34 -40 -34 -18Q-36 0 -60 2Z'), 1, 0.5); g.restore();
    const f = join(svg('M-38 1Q-40 -15 -24 -15Q-8 -15 -9 1Z'), svg('M9 1Q8 -15 24 -15Q40 -15 38 1Z')); ink(g, PAL.light, f, 0, 0, 0); line(g, PAL.key, f, 4); line(g, PAL.key, svg('M-28 0V-7M-20 0V-7M20 0V-7M28 0V-7'), 2.6);
    // the plaque it holds, instead of the usual coin
    const p = svg('M-27 -46Q-26 -58 0 -58Q26 -58 27 -46L27 -28Q26 -17 0 -17Q-26 -17 -27 -28Z'); line(g, PAL.key, p, 5); ink(g, PAL.yellow, p); g.fillStyle = PAL.key; g.font = `17px ${FF}`; g.textAlign = 'center'; g.fillText('NEW', 0.5, -31);
    const h = svg('M-46 -52Q-40 -62 -28 -52Q-16 -44 -22 -36Q-30 -30 -42 -38Z'); ink(g, PAL.light, h, 0, 0, 0); line(g, PAL.key, h, 4); line(g, PAL.key, svg('M-26 -46L-20 -44M-28 -40L-22 -38'), 2.2);
    const c = svg('M-33 -86Q0 -68 33 -86L34 -75Q0 -58 -34 -75Z'); line(g, PAL.key, c, 5); ink(g, PAL.teal, c); const bell = blob(0, -66, 8.5, 8.5, 5); line(g, PAL.key, bell, 5); ink(g, PAL.yellow, bell); line(g, PAL.key, svg('M-7 -66H7M0 -64V-59'), 2.2);
  },
  head(g, open) { // origin = neck
    const o = svg('M-46 -30Q-50 -60 -46 -86Q-34 -84 -22 -72Q0 -78 22 -72Q34 -84 46 -86Q50 -60 46 -30Q42 4 0 5Q-42 4 -46 -30Z');
    silhouette(g, o, PAL.key, 7, 5); ink(g, PAL.light, o, 0, 0, 0); g.save(); g.clip(o);
    ink(g, PAL.red, svg('M8 -90L56 -92L56 -44Q34 -36 20 -50Q10 -62 8 -90Z')); ink(g, PAL.key, svg('M-56 -92L-24 -92Q-22 -70 -34 -58Q-46 -52 -56 -56Z'), 1, 0.5); g.restore();
    ink(g, PAL.pink, join(cut(-41, -76, -28, -67, -40, -58), cut(41, -76, 28, -67, 40, -58)), 0, 0); line(g, PAL.key, o, 3);
    if (open) { for (const s of [-1, 1]) { const e = blob(s * 20, -37, 12, 13, 4 + s); ink(g, PAL.light, e, 0, 0, 0); line(g, PAL.key, e, 4); ink(g, PAL.yellow, blob(s * 20, -37, 9.5, 10.5, 3), 0.6, 0.4); g.fillStyle = PAL.key; g.fill(blob(s * 19, -37, 3.4, 9, 2)); } } else line(g, PAL.key, svg('M-31 -35Q-20 -47 -9 -35M9 -35Q20 -47 31 -35'), 5);
    ink(g, PAL.red, cut(-6, -25, 6, -25, 0, -18), 0.4, 0.4); if (open) { const mo = svg('M-13 -15Q0 -10 13 -15Q11 1 0 1Q-11 1 -13 -15Z'); g.fillStyle = PAL.red; g.fill(mo); line(g, PAL.key, mo, 3.4); } else line(g, PAL.key, svg('M0 -18Q-2 -9 -13 -12M0 -18Q2 -9 13 -12'), 3.4);
    line(g, PAL.key, svg('M-33 -22L-56 -27M-33 -16L-55 -13M33 -22L56 -27M33 -16L55 -13'), 2.4); ink(g, PAL.pink, join(blob(-32, -9, 6.5, 4, 2), blob(32, -9, 6.5, 4, 3)), 0, 0);
  },
  arm(g) { const a = svg('M-13 6Q-15 -30 -12 -58L13 -58Q17 -28 14 8Q0 16 -13 6Z'); silhouette(g, a, PAL.key, 6, 5); ink(g, PAL.light, a, 0, 0, 0); ink(g, PAL.red, svg('M-12 -34Q2 -38 15 -32L14 -12Q0 -18 -13 -12Z')); line(g, PAL.key, a, 3); },
  paw(g) { const p = svg('M-15 8Q-24 -8 -19 -24Q-12 -36 0 -34Q13 -36 19 -24Q24 -8 14 8Q0 14 -15 8Z'); silhouette(g, p, PAL.key, 6, 5); ink(g, PAL.light, p, 0, 0, 0); ink(g, PAL.pink, join(blob(0, -9, 9, 7, 2), blob(-11, -21, 3.8, 4.6, 3), blob(0, -25, 3.8, 4.6, 4), blob(11, -21, 3.8, 4.6, 5)), 0.5, 0.5); },
};
function catPart(i, w, h, ax, ay, f) { return sprite(1520 + i, w, h, ax, ay, f); }
const catBody = () => catPart(0, 160, 116, 72, 104, CAT.body), catHead = (o) => catPart(o ? 2 : 1, 136, 118, 68, 104, (g) => CAT.head(g, o)), catArm = () => catPart(3, 52, 94, 26, 74, CAT.arm), catPaw = () => catPart(4, 64, 66, 32, 46, CAT.paw);

// paw: 0 = held high, 1 = pulled fully down (the pull lands at 1). waving = true from the start of the swing.
export function drawCat(ctx, { x, y, t = 0, paw = 0, waving, scale = 1 }) {
  const m = calm(), p = clamp(paw, 0, 1), br = Math.sin(t * 2.2) * 0.012 * m;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  if (waving) { ctx.fillStyle = PAL.red; ctx.beginPath(); const q = lerp(118, 142, p); for (let i = 0; i < 14; i++) { const a = Math.PI + (i / 13) * Math.PI, d = 0.055; ctx.moveTo(Math.cos(a) * 74, -84 + Math.sin(a) * 74); ctx.lineTo(Math.cos(a - d) * q, -84 + Math.sin(a - d) * q); ctx.lineTo(Math.cos(a + d) * q, -84 + Math.sin(a + d) * q); ctx.closePath(); } ctx.fill(); }
  ctx.save(); ctx.scale(1 + br, 1 - br); put(ctx, catBody(), 0, 0); ctx.restore();
  ctx.save(); ctx.translate(0, -80); ctx.rotate((waving ? 0.09 * p : Math.sin(t * 1.1) * 0.03 * m)); put(ctx, catHead(!!waving), 0, 0); ctx.restore();
  // shoulder, then wrist: the paw folds as the arm drops
  ctx.save(); ctx.translate(47, -62); ctx.rotate(lerp(0.2, 0.62, p)); put(ctx, catArm(), 0, 0); ctx.translate(0, -58); ctx.rotate(lerp(-0.28, 1.5, p)); const z = waving ? 1.12 : 1; ctx.scale(z, z); put(ctx, catPaw(), 0, 0); ctx.restore();
  ctx.restore();
}

// ---------- the door ----------
// origin = middle of the threshold. 104 wide, about 150 tall plus the sign.
function wrap2(text, max) { const s = String(text || ''); if (s.length <= max || !s.includes(' ')) return [s]; const w = s.split(' '); let best = [s], bl = 99; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), l = Math.max(a.length, b.length); if (l < bl) { bl = l; best = [a, b]; } } return best; }
let doorLabel = null, doorSign = null, doorS = 0;
export function drawDoor(ctx, { x, y, t = 0, label = '', open = 0 }) {
  const o = open === true ? 1 : clamp(+open || 0, 0, 1);
  const back = sprite(1540, 150, 170, 75, 158, (g) => { const f = cut(-58, 0, -56, -128, 56, -129, 58, 0), top = cut(-68, -126, -64, -142, 64, -143, 68, -126); silhouette(g, join(f, top), PAL.key, 7, 5); ink(g, PAL.teal, f); ink(g, PAL.red, top); line(g, PAL.key, top, 4); const inn = cut(-42, 0, -42, -114, 42, -114, 42, 0); ink(g, PAL.yellow, inn, 0, 0); const r = new Path2D(); for (let i = 0; i < 9; i++) { const a = Math.PI + ((i + 0.25) / 9) * Math.PI, b = a + 0.18; r.addPath(cut(0, -20, Math.cos(a) * 170, -20 + Math.sin(a) * 170, Math.cos(b) * 170, -20 + Math.sin(b) * 170)); } g.save(); g.clip(inn); ink(g, PAL.light, r, 0, 0); g.restore(); line(g, PAL.key, inn, 5); const st = cut(-66, 8, -62, -2, 62, -2, 66, 8); ink(g, PAL.light, st, 0, 0); line(g, PAL.key, st, 4); });
  const leaf = sprite(1541, 100, 130, 8, 122, (g) => { const d = cut(0, 0, 0, -113, 83, -113, 83, 0); ink(g, PAL.red, d, 0, 0); line(g, PAL.key, svg('M21 0V-113M42 0V-113M62 0V-113'), 2.4); const b = join(cut(0, -96, 83, -96, 83, -84, 0, -84), cut(0, -30, 83, -30, 83, -18, 0, -18)); ink(g, PAL.key, b, 0, 0); g.fillStyle = PAL.yellow; for (let i = 0; i < 5; i++) { g.fill(blob(9 + i * 16, -90, 2.4, 2.4, i)); g.fill(blob(9 + i * 16, -24, 2.4, 2.4, i)); } line(g, PAL.key, d, 4); const k = blob(70, -56, 7, 7, 3); ink(g, PAL.yellow, k, 0, 0); line(g, PAL.key, k, 3.4); });
  put(ctx, back, x, y);
  if (o < 0.98) { ctx.save(); ctx.translate(x - 41, y - 1); ctx.transform(1 - o * 0.86, o * 0.12, 0, 1, 0, 0); put(ctx, leaf, 0, 0); ctx.restore(); }
  if (label !== doorLabel || doorS !== S || !doorSign) {
    doorLabel = label; doorS = S; const ls = wrap2(label.toUpperCase(), 10), mg = measurer(); let fs = 24; const fit = () => { mg.font = `${fs}px ${FF}`; return Math.max(...ls.map((l) => mg.measureText(l).width)); };
    while (fs > 11 && fit() > 158) fs--; const W = Math.max(96, fit() + 22), H = ls.length * fs * 1.12 + 14;
    doorSign = build(W + 16, H + 16, W / 2 + 8, H + 8, S, (g) => { const a = cut(-W / 2, -H + 1, W / 2 - 2, -H, W / 2, -1, -W / 2 + 2, 0); silhouette(g, a, PAL.key, 6, 3); ink(g, PAL.light, a, 0, 0, 0); line(g, PAL.red, cut(-W / 2 + 5, -H + 6, W / 2 - 6, -H + 5, W / 2 - 5, -6, -W / 2 + 6, -5), 2); g.fillStyle = PAL.key; g.font = `${fs}px ${FF}`; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, 0, -H + 7 + fs * 0.9 + i * fs * 1.12)); });
  }
  if (label) put(ctx, doorSign, x, y - 134);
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
    const si = Math.max(0, SHAPES.indexOf(q.shape)), ti = Math.max(0, THEMES.indexOf(q.theme)), md = q.state === 'cold' ? 1 : q.state === 'gold' ? 2 : 0;
    const sc = Math.min(cw, ch) / 78, ix = wide ? cx : cx - cw * 0.18, iy = wide ? cy - ch * 0.12 : cy;
    if (md === 2) put(ctx, raysSprite(), ix, iy, sc * 0.8);
    ctx.globalAlpha = 1; put(ctx, ideaSprite(si, ti, md), ix, iy + Math.sin(t * 2 + i) * 0.8 * calm(), sc);
    if (md === 0) { const d = clamp(Math.ceil(q.days ?? q.left ?? 14), 0, 14), nx = wide ? cx : cx + cw * 0.27, ny = wide ? h - fs * 0.32 : cy + fs * 0.36; ctx.font = jarFont; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.light; ctx.lineWidth = fs * 0.34; ctx.strokeText(NUMS[d], nx, ny); ctx.fillStyle = PAL.key; ctx.fillText(NUMS[d], nx, ny); }
  }
  ctx.restore();
}
let jarFs = 0, jarFont = '';

// ---------- hits ----------
// kind: caught, park, cold, gold, wave, push, win, lose, hit. age in seconds, gone after about 0.6
function splat(id, col) { return sprite(id, 120, 120, 60, 60, (g) => { const r = rng(id), p = [], n = 15; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, q = i % 2 ? 20 + r() * 6 : 32 + r() * 20; p.push(Math.cos(a) * q, Math.sin(a) * q); } const a = cut(...p), d = new Path2D(); for (let i = 0; i < 9; i++) { const q = r() * TAU, e = 44 + r() * 11; d.addPath(blob(Math.cos(q) * e, Math.sin(q) * e, 2 + r() * 3, 2 + r() * 2, i)); } line(g, PAL.key, a, 3.4); ink(g, col, join(a, d)); }); }
export function drawFx(ctx, { kind, x, y, age = 0 }) {
  const D = kind === 'win' || kind === 'gold' ? 0.9 : 0.55, k = age / D; if (k < 0 || k >= 1) return;
  const e = 1 - (1 - k) * (1 - k) * (1 - k), m = RM.matches ? 0.6 : 1, pa = ctx.globalAlpha; ctx.globalAlpha = pa * (k > 0.6 ? (1 - k) / 0.4 : 1);
  if (kind === 'gold' || kind === 'win') { ctx.save(); ctx.translate(x, y); ctx.rotate(e * 0.6 * m); put(ctx, raysSprite(), 0, 0, (0.4 + e * (kind === 'win' ? 1.5 : 0.9)) * m); ctx.restore(); } else if (kind === 'wave' || kind === 'push') {
    ctx.strokeStyle = kind === 'wave' ? PAL.red : PAL.key; ctx.lineWidth = 5 * (1 - k) + 1; ctx.beginPath(); for (let i = 0; i < 3; i++) { const r = (kind === 'wave' ? 24 + e * 70 : 14 + e * 26) * m + i * 11; ctx.moveTo(x + Math.cos(0.5) * r, y + Math.sin(0.5) * r); ctx.arc(x, y, r, 0.5, Math.PI - 0.5); } ctx.stroke();
  } else { const c = kind === 'caught' || kind === 'lose' ? 0 : kind === 'cold' ? 1 : kind === 'park' ? 2 : 3; put(ctx, splat(1560 + c, c === 0 ? PAL.red : c === 1 ? PAL.grey : c === 2 ? PAL.teal : PAL.yellow), x, y, (0.35 + e * 0.55) * m); }
  ctx.globalAlpha = pa;
}

// ---------- the finished label ----------
export function drawLabel(ctx, { w, h, title = '', big = '', small = '', place: pl = 'lane' }) {
  const T = ctx.getTransform(), sc = clamp(Math.hypot(T.a, T.b) || 1, 1, 4), key = [w, h, title, big, small, pl, sc].join('|');
  let s = LABELS.get(key);
  if (!s) { if (LABELS.size > 5) LABELS.clear(); s = build(w, h, 0, 0, sc, (g) => paintLabel(g, w, h, String(title), String(big), String(small), PAL.places[pl] || PAL.places.lane, pl)); LABELS.set(key, s); }
  put(ctx, s, 0, 0);
}
function fitText(g, text, max, from, min = 8) { let f = from; do { g.font = `${f}px ${FF}`; if (g.measureText(text).width <= max) break; f -= 1; } while (f > min); return f; }
function cutText(g, text, x, y, fs, fill, key, lw) { g.font = `${fs}px ${FF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = key; g.lineWidth = lw; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x + fs * 0.03, y + fs * 0.025); }
function lines(g, text, max) { const out = []; let l = ''; for (const w of text.split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && g.measureText(n).width > max) { out.push(l); l = w; } else l = n; } if (l) out.push(l); return out; }
function paintLabel(g, w, h, title, big, small, Q, pl) {
  const u = Math.min(w, h) / 100, B = 5 * u, hold = [P, place]; P = Q;
  g.fillStyle = Q.paper; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.52, rays = new Path2D(), R = Math.hypot(w, h);
  for (let i = 0; i < 32; i += 2) { const a = (i / 32) * TAU, b = ((i + 1) / 32) * TAU; rays.addPath(cut(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, cx + Math.cos(b) * R, cy + Math.sin(b) * R)); }
  ink(g, Q.path, rays, 0, 0);
  const cs = Math.min((h * 0.52) / 172, (w * 0.8) / 150), disc = blob(cx, cy, 84 * cs, 84 * cs, 6, 0.015, 16); ink(g, Q.sun, disc, u, u); line(g, Q.key, disc, 1.2 * u);
  g.save(); g.translate(cx - 6 * cs, h * 0.77); g.scale(cs, cs);
  CAT.body(g); g.save(); g.translate(0, -80); CAT.head(g, false); g.restore(); g.save(); g.translate(47, -62); g.rotate(0.2); CAT.arm(g); g.translate(0, -58); g.rotate(-0.28); CAT.paw(g); g.restore(); g.restore();
  const o = new Path2D(); o.rect(0, 0, w, h); o.rect(B, B, w - 2 * B, h - 2 * B); g.fillStyle = Q.edge; g.fill(o, 'evenodd'); g.strokeStyle = Q.key; g.lineWidth = 1.5 * u; g.strokeRect(B, B, w - 2 * B, h - 2 * B); g.strokeStyle = Q.path; g.lineWidth = 0.9 * u; g.strokeRect(B * 0.5, B * 0.5, w - B, h - B);
  if (title) { const f = fitText(g, title, w - 6 * B, 17 * u); cutText(g, title, cx, B * 2 + f, f, Q.path, Q.key, f * 0.3); }
  let y = h - B * 2;
  if (small) { g.font = `${5.2 * u}px ${FF}`; const ls = lines(g, small, w - 6 * B), lh = 6.6 * u, H = ls.length * lh + 3 * u; g.fillStyle = Q.key; g.fillRect(B, h - B - H, w - 2 * B, H); g.fillStyle = Q.path; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, cx, h - B - H + lh * (i + 0.95))); y = h - B - H - 3 * u; }
  if (big) { const f = fitText(g, big, w - 5 * B, 27 * u); cutText(g, big, cx, y, f, PAL.yellow, Q.key, f * 0.3); }
  [P, place] = hold;
}
