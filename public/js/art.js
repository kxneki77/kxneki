// kxneki art: vintage Japanese matchbox labels, printed in code. Original drawings, no copied label.
//
// Traits taken from the reference labels (openculture.com 2016/07, graphicarts.princeton.edu 2018/04):
// 1. Three or four flat inks a label on coloured stock (mustard, blue, green, brick). Never white paper.
// 2. Colour plates slip against the black key plate, so slivers of bare paper show along one side.
// 3. Tone is made with coarse dot mesh and cut lines, never with a gradient or a soft shadow.
// 4. One big plain animal in the middle, on a sun disc, with solid black areas carved by light cuts.
// 5. Thick border bands filled with a small repeated ornament, and rosettes in the corners.
// 6. Fat uneven block letters on an arched black band, with upright side panels of Japanese type.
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
function cloud(x, y, k, seed) { const o = new Path2D(), r = rng(seed); for (let i = 0; i < 3; i++) { const l = (34 + r() * 46) * k, q = x + (r() * 34 - 17) * k; o.roundRect(q - l / 2, y + i * 6.4 * k, l, 7 * k, 3.5 * k); } return o; }
let SIL = null;
// die-cut edge in light paper, then the fat key block
function silhouette(g, path, key = PAL.key, lw = 5, halo = 3.4) {
  SIL = path;
  if (halo) { line(g, PAL.light, path, lw + halo * 2); }
  line(g, key, path, lw); g.fillStyle = PAL.light; g.fill(path);
}

let PANELS = null, laneKey = '';
let S = 2, CACHE = new Map(), LABELS = new Map(), TAGS = new Map();
function clearCaches() { laneKey = ''; if (PANELS) PANELS.clear(); CACHE.clear(); LABELS.clear(); TAGS.clear(); worldKey = -1; }
function build(w, h, ax, ay, scale, draw) {
  const c = newCanvas(w * scale, h * scale), g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, ax * scale, ay * scale); draw(g);
  return { c, w, h, ax, ay };
}
function put(ctx, s, x, y, sc = 1) { ctx.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, s.w * sc, s.h * sc); }
let INKS = 0;
function sprite(id, w, h, ax, ay, draw) { if (INKS) id = id + 'i' + INKS; let s = CACHE.get(id); if (!s) { s = build(w, h, ax, ay, S, draw); CACHE.set(id, s); } return s; }

let VW = 400, place = 0, light = 1, P = PAL.places.lane;

// ---------- the world ----------
let worldKey = -1, ground = null, sky = null, hills = null, frame = null, road = null, roadHalf = -1, HZ = 120;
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
const TILE = 240;

function buildWorld(w, h, px) {
  HZ = clamp(h * 0.19, 84, 150);
  const seed = place + 3;
  ground = build(w, h, 0, 0, S, (g) => {
    g.fillStyle = P.paper; g.fillRect(0, 0, w, h);
    const rays = new Path2D(), R = Math.hypot(w, h) * 1.2, n = 26; // tonal rays, paper on paper
    for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; rays.moveTo(px, HZ - 20); rays.lineTo(px + Math.cos(a) * R, HZ - 20 + Math.sin(a) * R); rays.lineTo(px + Math.cos(b) * R, HZ - 20 + Math.sin(b) * R); rays.closePath(); }
    ink(g, P.tone, rays, 0, 0, 1);
    const gr = new Path2D(); gr.rect(0, HZ, w, h - HZ); mesh(g, P.mid, gr, 0, HZ + 90, 0, HZ - 10, 1.7, 5); mesh(g, P.mid, gr, 0, h - 150, 0, h + 20, 1.6, 5);
    const r = rng(seed); g.globalAlpha = 0.16; // fibres in cheap stock
    for (let i = 0; i < w * h / 900; i++) { g.fillStyle = r() < 0.5 ? P.mid : P.path; g.fillRect(r() * w, r() * h, 0.6 + r() * 3, 0.6); }
    g.globalAlpha = 1;
  });
  const W2 = w + 40;
  sky = build(w, HZ, 0, 0, S, (g) => {
    g.fillStyle = P.sky; g.fillRect(0, 0, w, HZ); const r = rng(seed), all = new Path2D(); all.rect(0, 0, w, HZ);
    mesh(g, P.tone, all, 0, 0, 0, HZ, 1.7, 4.6);
    if (place === 3) { const st = new Path2D(); for (let i = 0; i < w / 11; i++) st.addPath(star(r() * w, r() * HZ * 0.75, 1.6 + r() * 3, 0.8, 4)); ink(g, P.sun, st, 0, 0); } else for (let i = 0; i < w / 130; i++) { const c = cloud(60 + i * 130 + r() * 30, 16 + r() * HZ * 0.3, 0.9 + r() * 0.3, i + seed); line(g, P.key, c, 2.6); ink(g, place === 0 ? P.paper : P.path, c, 1, 0.8); }
  });
  hills = build(w, HZ + 10, 0, 0, S, (g) => {
    const r = rng(seed + 4), peak = (x, H, b) => { // carved mountain with a jagged pale cap
      const m = svg(`M${x - b} ${HZ + 4}Q${x - b * 0.35} ${HZ - H * 0.45} ${x - b * 0.13} ${HZ - H}L${x - 2} ${HZ - H + 3}L${x + b * 0.12} ${HZ - H - 1}Q${x + b * 0.36} ${HZ - H * 0.45} ${x + b} ${HZ + 4}Z`);
      line(g, P.key, m, 3.4); ink(g, P.mid, m); mesh(g, P.key, m, x, HZ, x + b, HZ - 8, 1.5, 4);
      const c = cut(x - b * 0.13, HZ - H, x - 2, HZ - H + 3, x + b * 0.12, HZ - H - 1, x + b * 0.3, HZ - H * 0.62, x + b * 0.17, HZ - H * 0.7, x + b * 0.1, HZ - H * 0.52, x, HZ - H * 0.7, x - b * 0.1, HZ - H * 0.5, x - b * 0.16, HZ - H * 0.68, x - b * 0.29, HZ - H * 0.62);
      ink(g, place === 3 ? P.path : PAL.light, c, 0.4, 0.4); line(g, P.key, m, 2.4);
    };
    const sx = sunX(w, px), hill = (x, H, b) => { if (Math.abs(x - sx) < b + 34) return; const m = svg(`M${x - b} ${HZ + 4}Q${x - b * 0.5} ${HZ - H} ${x} ${HZ - H}Q${x + b * 0.5} ${HZ - H} ${x + b} ${HZ + 4}Z`), c = new Path2D(); for (let q = -2; q <= 2; q++) { c.moveTo(x + q * b * 0.13, HZ - H * (0.86 - Math.abs(q) * 0.07)); c.lineTo(x + q * b * 0.24, HZ - H * 0.45); } line(g, P.key, m, 3.4); ink(g, P.mid, m); line(g, P.tone, c, 2); mesh(g, P.key, m, x, HZ, x + b, HZ - 8, 1.5, 4); };
    if (place !== 1) { const main = px - Math.min(px * 0.42, 210); for (let x = main + 150, i = 0; x < w + 120; x += 118, i++) hill(x, HZ * (0.26 + 0.13 * hash(i, 1, 3)), 92); for (let x = main - 160, i = 0; x > -120; x -= 126, i++) hill(x, HZ * (0.27 + 0.14 * hash(i, 2, 3)), 96); peak(main, HZ * (place === 4 ? 0.7 : 0.62), 145); }
    if (place === 1) {
      for (let row = 0; row < 2; row++) for (let x = -30 - row * 22; x < w + 20;) { const q = 50 + r() * 30, y = HZ - 34 + row * 20 - r() * 12, p = cut(x - 6, y, x + q * 0.2, y - 17, x + q * 0.8, y - 17, x + q + 6, y, x + q, y + 3, x + q, HZ + 4, x, HZ + 4, x, y + 3), c = new Path2D(); line(g, P.key, p, 3.4); ink(g, row ? P.dark : P.mid, p); for (let k = 0.28; k < 0.8; k += 0.12) { c.moveTo(x + q * k, y - 14); c.lineTo(x + q * (0.5 + (k - 0.5) * 1.5), y - 3); } line(g, row ? P.path : P.key, c, 1.7); g.fillStyle = P.sky; for (let k = 0; k < 3; k++) g.fillRect(x + q * (0.18 + k * 0.25), y + 9, q * 0.13, 6); x += q + 5; }
    } else { // treetops, or waves in the rain: overlapping round pads with carved arcs
      const R0 = place === 2 ? 15 : 17, deep = place === 3 ? '#121832' : P.dark, cutc = place === 3 ? P.dark : P.path;
      for (let row = 0; row < 2; row++) for (let x = (row % 2) * R0 - 8; x < w + R0; x += R0 * 1.75) {
        const y = HZ - 4 + row * 7 - (place === 2 ? 0 : r() * 8), a = new Path2D(); a.arc(x, y, R0, Math.PI, 0); a.lineTo(x + R0, HZ + 6); a.lineTo(x - R0, HZ + 6); a.closePath();
        line(g, P.key, a, 3); ink(g, deep, a, 0.8, 0.6); const c = new Path2D(); for (let q = 0.72; q > 0.2; q -= 0.27) { c.moveTo(x - R0 * q, y); c.arc(x, y, R0 * q, Math.PI, place === 2 ? 0 : -0.7); } line(g, cutc, c, 1.5);
      }
    }
    g.fillStyle = P.key; g.fillRect(0, HZ, w, 5); g.fillStyle = P.edge; g.fillRect(0, HZ + 5, w, 4);
  });
  frame = build(w, h, 0, 0, S, (g) => border(g, w, h, BW, P));
}
const BW = 12;
// border band: ornament teeth between two rules, rosettes in the corners
function border(g, w, h, B, Q) {
  const o = new Path2D(); o.rect(0, 0, w, h); o.rect(B, B, w - B * 2, h - B * 2); g.fillStyle = Q.key; g.fill(o, 'evenodd');
  const k = B / 12, a = 2.2 * k, z = B - 2.4 * k, teeth = new Path2D(), band = new Path2D();
  band.rect(a, a, w - a * 2, h - a * 2); band.rect(z, z, w - z * 2, h - z * 2); g.fillStyle = Q.edge; g.fill(band, 'evenodd');
  const nx = Math.round((w - 2 * B) / (9 * k)), ny = Math.round((h - 2 * B) / (9 * k)), sx = (w - 2 * B) / nx, sy = (h - 2 * B) / ny, m = B / 2, d = 2.9 * k;
  for (let i = 0; i < nx; i++) { const x = B + (i + 0.5) * sx; for (const y of [m, h - m]) teeth.addPath(cut(x - sx * 0.42, y, x, y - d, x + sx * 0.42, y, x, y + d)); }
  for (let i = 0; i < ny; i++) { const y = B + (i + 0.5) * sy; for (const x of [m, w - m]) teeth.addPath(cut(x, y - sy * 0.42, x + d, y, x, y + sy * 0.42, x - d, y)); }
  g.fillStyle = Q === PAL.places.night ? PAL.light : Q.path; g.fill(teeth);
  for (const [x, y] of [[B, B], [w - B, B], [B, h - B], [w - B, h - B]]) { g.fillStyle = Q.key; g.fill(blob(x, y, 14 * k, 14 * k, 3)); g.fillStyle = Q.sun; g.fill(star(x, y, 12 * k, 7 * k, 8, 0.2)); g.fillStyle = Q.key; g.fill(blob(x, y, 5.4 * k, 5.4 * k, 4)); g.fillStyle = PAL.light; g.fill(blob(x, y, 3 * k, 3 * k, 5)); }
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
    g.fillStyle = place === 3 ? P.mid : P.tone; g.fill(marks);
    const tick = new Path2D(); for (let y = 6; y < TILE - 4; y += 11 + r() * 8) for (const q of [-1, 1]) { const l = 5 + r() * 9, x = q * (half + 1) + wob(y, q < 0 ? 1 : 2); tick.addPath(cut(x, y, x - q * l, y + 1.2, x, y + 3.4)); }
    g.fillStyle = P.key; g.fill(tick); g.restore();
  });
  roadHalf = half;
}

// scenery stays in two quiet inks so the ideas own the loud ones
const SCENE = {
  pine(g) {
    const pad = (x, y, w, n) => { const o = new Path2D(), q = w / n; o.moveTo(x - w / 2, y); for (let i = 0; i < n; i++) { const u = Math.sin(((i + 0.5) / n) * Math.PI), c = x - w / 2 + q * (i + 0.5); o.bezierCurveTo(c - q * 0.75, y - 8 - u * 9, c + q * 0.75, y - 8 - u * 9, c + q / 2, y - (i === n - 1 ? 0 : 5 * u)); } o.quadraticCurveTo(x, y + 5, x - w / 2, y); o.closePath(); return o; };
    const tr = svg('M-6 7Q-1 -4 -7 -15Q-12 -28 -1 -38Q4 -43 1 -52L7 -52Q10 -42 4 -34Q-3 -26 1 -15Q6 -4 4 7ZM-7 -18L-22 -24L-21 -27L-6 -22ZM1 -27L18 -34L19 -31L3 -22Z'), pads = join(pad(-21, -22, 38, 3), pad(22, -31, 38, 3), pad(-15, -41, 32, 3), pad(5, -52, 40, 4)), c = new Path2D();
    for (const [x, y, n] of [[-21, -23, 3], [22, -32, 3], [-15, -42, 2], [5, -53, 3]]) for (let i = 0; i < n; i++) { const q = x + (i - (n - 1) / 2) * 10; c.moveTo(q - 3, y - 4); c.lineTo(q, y - 1); c.lineTo(q + 3, y - 4); c.moveTo(q, y - 1); c.lineTo(q, y - 6); }
    line(g, P.key, join(tr, pads), 3.4); ink(g, P.mid, tr); ink(g, P.dark, pads); line(g, P.path, c, 1.2);
  },
  tuft(g) { const a = cut(-17, 0, -20, -13, -11, -5, -8, -22, -1, -6, 5, -18, 7, -5, 18, -12, 15, 0); g.fillStyle = P.key; g.fill(a); g.translate(1.4, 1.5); ink(g, P.dark, a, 0, 0); g.fillStyle = P.key; g.fillRect(-19, 0, 36, 2.4); },
  post(g) { const a = join(cut(-3, 4, -2, -46, 4, -46, 4, 4), cut(-20, -44, 16, -46, 25, -38, 16, -30, -20, -31)); line(g, P.key, a, 3.6); ink(g, P.path, a); line(g, P.dark, svg('M-13 -40L10 -41M-13 -35L8 -36'), 2.2); },
  house(g) { const r = cut(-41, -24, -22, -54, -25, -58, 25, -58, 22, -54, 41, -24, 33, -26, 30, -21, -30, -21, -33, -26), b = cut(-28, -26, 28, -26, 28, 0, -28, 0); line(g, P.key, join(r, b), 3.6); ink(g, P.path, b); ink(g, P.dark, r); line(g, P.key, svg('M-14 -20V0M0 -20V0M14 -20V0M-26 -11H26'), 2); line(g, P.path, svg('M-17 -50L-29 -29M-10 -50L-18 -28M-3 -50L-6 -28M4 -50L6 -28M11 -50L18 -28M18 -50L29 -29'), 1.7); g.fillStyle = P.key; g.fillRect(-32, 0, 64, 3); },
  stall(g) { const b = cut(-32, -24, 32, -24, 32, 0, -32, 0), a = cut(-41, -36, -30, -62, 30, -62, 41, -36, 32, -30, 24, -36, 16, -30, 8, -36, 0, -30, -8, -36, -16, -30, -24, -36, -32, -30); line(g, P.key, svg('M-30 -34V0M30 -34V0'), 4); line(g, P.key, join(a, b), 3.6); ink(g, P.mid, b); mesh(g, P.key, b, 0, -20, 0, 4, 1.3, 3.6); ink(g, P.path, a); g.save(); g.clip(a); ink(g, P.dark, join(cut(-30, -64, -18, -64, -24, -28, -42, -28), cut(-6, -64, 6, -64, 8, -28, -8, -28), cut(18, -64, 30, -64, 42, -28, 24, -28)), 0, 0); g.restore(); const p = new Path2D(); for (let i = 0; i < 5; i++) p.addPath(blob(-22 + i * 11, -27, 5.4, 5, i)); line(g, P.key, p, 3); ink(g, PAL.yellow, p, 0.6, 0.5); },
  crate(g) { const a = cut(-16, 0, -17, -21, 16, -22, 17, 0); line(g, P.key, a, 3.6); ink(g, P.path, a); line(g, P.dark, svg('M-14 -15L14 -15M-14 -7L14 -7M-13 -1L13 -20'), 2.4); const p = join(blob(-8, -26, 5.5, 5, 1), blob(3, -27, 5.5, 5, 2), blob(11, -25, 4.5, 4.4, 3)); line(g, P.key, p, 3); ink(g, PAL.yellow, p, 0.6, 0.5); },
  brolly(g) { const a = svg('M-34 -24Q-22 -52 0 -54Q22 -52 34 -24Q25 -30 17 -24Q8 -30 0 -24Q-8 -30 -17 -24Q-25 -30 -34 -24Z'); line(g, P.key, svg('M0 -30L0 2Q0 8 6 6'), 3.4); line(g, P.key, a, 3.6); ink(g, P.dark, a); const c = svg('M-26 -35Q-13 -44 0 -44Q13 -44 26 -35L29 -30Q14 -37 0 -37Q-14 -37 -29 -30Z'); ink(g, P.path, c, 0.4, 0.4); line(g, P.key, svg('M0 -54L0 -27M-5 -53Q-15 -42 -17 -28M5 -53Q15 -42 17 -28'), 1.8); },
  willow(g) { line(g, P.key, svg('M2 6Q-6 -20 3 -50'), 9); line(g, P.mid, svg('M2 5Q-6 -20 3 -48'), 4); const r = rng(5), a = new Path2D(); for (let i = 0; i < 13; i++) { const x = -34 + i * 5.7; a.moveTo(3, -50); a.quadraticCurveTo(x * 0.8, -66, x, -20 - r() * 20); } line(g, P.key, a, 5.6); line(g, P.dark, a, 3.2); },
  reed(g) { const h = join(blob(-16, -33, 4, 9, 1), blob(0, -46, 4.2, 10, 2), blob(16, -30, 4, 9, 3)); line(g, P.dark, svg('M-9 0Q-11 -20 -16 -30M-2 0Q-2 -22 0 -40M6 0Q8 -16 15 -26M-4 0Q-16 -10 -26 -12M4 0Q14 -8 24 -8'), 3.2); line(g, P.key, h, 3); ink(g, P.path, h); },
  toro(g) { const a = join(cut(-15, 2, -11, -6, 11, -6, 15, 2), cut(-5, -6, -4, -26, 4, -26, 5, -6), cut(-12, -25, 12, -25, 10, -41, -10, -41), svg('M-22 -38Q-10 -42 -7 -53L7 -53Q10 -42 22 -38L20 -35L-20 -35Z'), blob(0, -56, 4.4, 4.4, 3)); line(g, P.key, a, 4); ink(g, place === 3 ? '#4a5578' : P.path, a); mesh(g, P.key, a, -6, 0, 16, 0, 1.3, 3.6); g.fillStyle = P.key; g.fillRect(-6.5, -33, 13, 9); g.fillStyle = PAL.yellow; g.fillRect(-4.6, -32, 9.2, 7); },
  gate(g) { const a = join(cut(-26, 2, -23, -50, -16, -50, -18, 2), cut(26, 2, 23, -50, 16, -50, 18, 2), cut(-31, -41, 31, -41, 31, -34, -31, -34), svg('M-41 -62Q0 -52 41 -62L37 -49Q0 -44 -37 -49Z')); line(g, P.key, a, 4); ink(g, P.dark, a); line(g, P.path, svg('M-33 -56Q0 -49 33 -56'), 1.8); g.fillStyle = P.key; g.fillRect(-28, -2, 11, 5); g.fillRect(17, -2, 11, 5); },
};
const SETS = [['pine', 'tuft', 'post', 'house', 'tuft', 'pine'], ['stall', 'crate', 'stall', 'house', 'stall', 'crate'], ['willow', 'reed', 'brolly', 'pine', 'reed', 'willow', 'house', 'reed'], ['pine', 'toro', 'tuft', 'pine', 'house', 'toro'], ['pine', 'toro', 'tuft', 'gate', 'pine', 'tuft']];
const SCENE_IDS = Object.keys(SCENE);

function snap(v) { return Math.round(v * S) / S; }
function setPlace(name) { let i = PLACES.indexOf(name); if (i < 0) i = 0; place = i; P = PAL.places[PLACES[i]]; }

function sunX(w, px) { return px + Math.min(w * 0.27, 190); }
function SUN(g) {
  const d = place === 3 ? svg('M8 -31Q-26 -34 -31 -2Q-32 30 2 33Q24 33 31 14Q12 22 0 10Q-14 -10 8 -31Z') : blob(0, 0, 32, 32, 8, 0.02, 14);
  line(g, P.key, d, 3); ink(g, P.sun, d); if (place !== 3) mesh(g, P.key, d, 0, 4, 0, 38, 1.7, 4);
}
export function drawWorld(ctx, o) {
  const { w, h, camY = 0, t = 0, pathX = 200, pathHalf = 46 } = o;
  setPlace(o.place); light = clamp(o.light ?? 1, 0, 1);
  const want = clamp(ctx.canvas.width / w, 0.5, 4); VW = w;
  if (Math.abs(want - S) > 0.002) { S = want; clearCaches(); }
  if (LBL[place]) { laneWorld(ctx, w, h, camY, light, pathX, pathHalf); return; }
  const key = place + Math.round(w * 2) * 8 + Math.round(h * 2) * 65536 + pathX * 1e10;
  if (key !== worldKey) { worldKey = key; buildWorld(w, h, pathX); roadHalf = -1; }
  if (roadHalf !== pathHalf) buildRoad(pathHalf);
  put(ctx, ground, 0, 0);
  let off = (camY % TILE + TILE) % TILE; // how far the tile has slid down
  for (let y = h + off - TILE; y > HZ - TILE; y -= TILE) put(ctx, road, snap(pathX), snap(y));
  const STEP = 86, set = SETS[place], first = Math.floor(camY / STEP) - 1, last = Math.ceil((camY + h) / STEP);
  for (let i = last; i >= first; i--) for (let side = -1; side <= 1; side += 2) {
    const room = side < 0 ? pathX : w - pathX, gap = place === 1 ? 52 : 40;
    for (let col = 0, x = pathHalf + gap; x < room + 30; col++, x += 78) {
      const r = hash(i, side * 7 + col * 13, place), r2 = hash(i, side * 5 + col, place + 9);
      if (r2 < (place === 1 && col === 0 ? 0.2 : col === 0 ? 0.56 : 0.44)) continue;
      const kind = set[(r * set.length) | 0], y = h - (i * STEP + r2 * 50 - camY);
      if (y < HZ - 4) continue;
      put(ctx, sprite(1000 + place * 32 + SCENE_IDS.indexOf(kind), 92, 84, 46, 70, SCENE[kind]), snap(pathX + side * (x + (r2 - 0.4) * 40)), snap(y));
    }
  }
  put(ctx, sky, 0, 0);
  const sunR = Math.min(38, HZ * 0.3), sy = lerp(HZ - 31 + sunR, w < 520 ? Math.min(HZ - 44, sunR + 62) : sunR + 18, light);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, HZ + 1); ctx.clip();
  put(ctx, sprite(1400 + place, 90, 90, 45, 45, SUN), sunX(w, pathX), sy, sunR / 32); ctx.restore();
  put(ctx, hills, 0, 0);
  if (light < 0.98) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = TINTS[place === 3 ? 1 : 0][Math.round(light * 64)]; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
  if (place === 2) {
    ctx.strokeStyle = P.key; ctx.lineWidth = 1.1; ctx.beginPath(); const n = Math.min(120, (w * h) / 4000), sp = 420 * calm();
    for (let i = 0; i < n; i++) { const l = 26 + hash(i, 3, 1) * 40, y = ((hash(i, 1, 1) * (h + 90) + t * sp * (0.8 + hash(i, 5, 2) * 0.4)) % (h + 90)) - 70, x = hash(i, 2, 1) * (w + 60) - y * 0.16; ctx.moveTo(x, y); ctx.lineTo(x - l * 0.16, y + l); }
    ctx.stroke();
  }
  strip(ctx, 0, 0, w, FB); strip(ctx, 0, h - FB, w, FB); strip(ctx, 0, FB, FB, h - 2 * FB); strip(ctx, w - FB, FB, FB, h - 2 * FB);
}
const FB = 28;
function strip(ctx, x, y, w, h) { const a = Math.round(x * S), b = Math.round(y * S), c = Math.min(frame.c.width - a, Math.ceil(w * S)), d = Math.min(frame.c.height - b, Math.ceil(h * S)); ctx.drawImage(frame.c, a, b, c, d, a / S, b / S, c / S, d / S); }
// extra, for `night`: everything outside the lantern goes dark. Call after drawWorld and before the ideas, so ideas still show.
export function drawLantern(ctx, { w, h, x, y, r = 120, t = 0 }) {
  ctx.save(); ctx.beginPath(); ctx.rect(BW, HZ + 9, w - BW * 2, h - HZ - 9 - BW); ctx.clip();
  const k = 1 + Math.sin(t * 5) * 0.012 * calm();
  for (let q = 0; q < 2; q++) {
    const R = r * k * (q ? 1.14 : 1); ctx.fillStyle = q ? 'rgba(12,16,34,.72)' : 'rgba(12,16,34,.38)'; ctx.beginPath(); ctx.rect(BW, HZ + 9, w - BW * 2, h - HZ - 9 - BW);
    for (let i = 0; i <= 48; i++) { const a = -(i / 48) * TAU, z = R * (i % 2 ? 0.965 : 1.02); if (i) ctx.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); else ctx.moveTo(x + Math.cos(a) * z, y + Math.sin(a) * z); }
    ctx.closePath(); ctx.fill('evenodd');
  }
  ctx.restore();
}

// ---------- the walker ----------
let wPhase = 0, wLast = 0, wLean = 0, wPush = 0;
function legSprite() { return sprite(1500, 22, 30, 11, 6, (g) => { const a = cut(-4, -4, 4, -4, 3.4, 12, 7, 17, -4.6, 17, -4, 12); silhouette(g, a, PAL.key, 3.4, 2); ink(g, PAL.light, cut(-4, -2, 4, -2, 3, 9, -3.6, 9), 0, 0, 0); line(g, PAL.key, svg('M-3.6 1L3.6 3M-3.6 5L3.4 7'), 1.4); g.fillStyle = PAL.key; g.fill(cut(-4, 10, 3.4, 10, 7, 17, -4.6, 17)); }); }
function walkerSprite() { // seen from behind: straw hat, red coat, bundle on the back, stick
  return sprite(1501, 70, 76, 35, 62, (g) => {
    const coat = cut(-8, -29, 8, -29, 19, -13, 13, -8, 11, -12, 14, 2, -14, 2, -11, -12, -13, -8, -19, -13), hat = svg('M-21 -33Q-8 -40 -1 -53L2 -53Q9 -40 21 -33Q12 -28 0 -28Q-12 -28 -21 -33Z');
    line(g, PAL.light, svg('M19 -24L22 12'), 7); line(g, PAL.key, svg('M19 -24L22 12'), 3);
    silhouette(g, join(coat, hat), PAL.key, 4.4, 3); ink(g, PAL.red, coat, 1.2, 0.8); mesh(g, PAL.key, coat, 0, -12, 16, 2, 1.1, 3); line(g, PAL.key, svg('M-13 -4L13 -4'), 2.6);
    const b = svg('M-11 -11Q-11 -23 0 -24Q11 -23 11 -11Q6 -4 0 -4Q-6 -4 -11 -11Z'); line(g, PAL.key, b, 4); ink(g, PAL.teal, b, 0.8, 0.6); g.fillStyle = PAL.light; for (const [x, y] of [[-5, -17], [4, -19], [0, -11], [7, -12], [-7, -10]]) g.fill(blob(x, y, 1.5, 1.5, 2));
    ink(g, PAL.yellow, hat, 1.2, 1); line(g, PAL.key, hat, 2.2); line(g, PAL.key, svg('M0 -51L-12 -33M0 -51L-4 -30M1 -51L5 -30M1 -51L13 -33'), 1.5);
  });
}
export function drawWalker(ctx, { x, y, t = 0, pushing, heldBy, focus = 100, scale = 1 }) {
  if (LBL[place]) { labelWalker(ctx, x, y, t, pushing, heldBy, focus, scale); return; }
  const dt = clamp(t - wLast, 0, 0.05); wLast = t;
  wPush += ((pushing ? 1 : 0) - wPush) * Math.min(1, dt * 12);
  wPhase += dt * lerp(9, 17, wPush);
  let pull = 0, hx = 0, hy = 0, held = false;
  if (heldBy && typeof heldBy === 'object' && 'x' in heldBy) { hx = heldBy.x; hy = heldBy.y; held = true; pull = clamp((hx - x) / 90, -1, 1); } else if (typeof heldBy === 'number') pull = clamp(heldBy, -1, 1);
  wLean += (pull * 0.42 - wLean) * Math.min(1, dt * 10);
  const s = Math.sin(wPhase), amp = lerp(3.2, 5.6, wPush), leg = legSprite();
  if (held && isFinite(hy)) { ctx.strokeStyle = PAL.key; ctx.lineWidth = 2.4; ctx.setLineDash(DASH); ctx.lineDashOffset = -t * 40; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.quadraticCurveTo((x + hx) / 2, Math.max(y, hy) + 6, hx, hy); ctx.stroke(); ctx.setLineDash(NODASH); }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(36,23,21,.28)'; ctx.beginPath(); ctx.ellipse(2, 16, 16, 4.5, 0, 0, TAU); ctx.fill();
  if (wPush > 0.2) { ctx.strokeStyle = PAL.key; ctx.lineWidth = 2.6; ctx.beginPath(); for (let i = -1; i <= 1; i++) { const l = 9 + ((wPhase * 3 + i * 5) % 9 + 9) % 9; ctx.moveTo(i * 9, 23); ctx.lineTo(i * 9, 23 + l * wPush); } ctx.stroke(); }
  put(ctx, leg, -5, s * amp); put(ctx, leg, 5, -s * amp);
  const shiver = focus < 30 ? Math.sin(t * 34) * 0.05 * calm() : 0;
  ctx.rotate(wLean + shiver + s * 0.035); ctx.scale(1 + wPush * 0.07, 1 - wPush * 0.1 + Math.abs(s) * 0.05); put(ctx, walkerSprite(), 0, 3);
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
function ideaSprite(si, ti, mode) { // mode 0 fresh, 1 cold, 2 gold, 3 fresh without the theme stamp
  return sprite(2000 + si * 100 + ti * 4 + mode, 80, 84, 40, 40, (g) => {
    const th = PAL.themes[THEMES[ti]], a = mode === 1 ? PAL.grey : mode === 2 ? PAL.gold : th[0], b = mode === 1 ? PAL.greyDark : mode === 2 ? PAL.red : th[1];
    SIL = null; IDEA[SHAPES[si]](g, a, b); if (SIL) mesh(g, PAL.key, si === 4 ? svg('M0 -11Q-10 -19 -20 -10Q-28 4 -16 18Q-8 26 0 22Q8 26 16 18Q28 4 20 -10Q10 -19 0 -11Z') : SIL, 2, 2, 24, 26, 1.25, 3.2);
    if (mode === 0) { g.save(); g.translate(20, 19); const s = blob(0, 0, 10, 10, ti + 2, 0.03); silhouette(g, s, PAL.key, 3, 0); MARK[ti](g); g.restore(); }
  });
}
function raysSprite() { return sprite(1510, 140, 140, 70, 70, (g) => { const p = new Path2D(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, d = 0.13; p.addPath(cut(Math.cos(a) * 24, Math.sin(a) * 24, Math.cos(a - d) * 62, Math.sin(a - d) * 62, Math.cos(a + d) * (i % 2 ? 62 : 54), Math.sin(a + d) * 60)); } line(g, PAL.key, p, 4); ink(g, PAL.gold, p); }); }

export function drawIdea(ctx, { x, y, t = 0, shape, size = 2, theme, move, pull = 3, state = 'live', alpha = 1, name, scale = 1 }) {
  if (LBL[place]) { if (alpha > 0) labelIdea(ctx, x, y, t, shape, size, theme, move, pull, state === 'touch' || state === 'touching' ? 'caught' : state === 'parking' ? 'parked' : state, alpha, scale); return; }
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
  if (name) drawTag(ctx, { x, y: y + dy + ideaRadius(size) + 19, text: name });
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
  const e = q.w / 2 + BW - 2; if (VW > e * 2) x = clamp(x, e, VW - e);
  put(ctx, q, x, y);
}
let mctx = null; function measurer() { return mctx || (mctx = newCanvas(4, 4).getContext('2d')); }

// ---------- the cat ----------
// origin = middle of its base. About 170 units tall at scale 1.
const CAT = {
  body(g) {
    const tail = svg('M-44 -10Q-78 -10 -76 -42Q-74 -58 -62 -53Q-64 -30 -42 -30Z'), b = svg('M-30 -84Q-54 -52 -52 -14Q-52 0 -40 0L42 0Q54 0 53 -14Q56 -54 34 -84Z');
    silhouette(g, tail, PAL.key, 6, 4); g.fillStyle = PAL.key; g.fill(tail); line(g, PAL.light, svg('M-73 -39L-62 -38M-73 -29L-62 -26M-66 -17L-58 -22'), 2.6);
    silhouette(g, b, PAL.key, 7, 4); ink(g, PAL.light, b, 0, 0, 0);
    g.save(); g.clip(b); ink(g, PAL.red, svg('M60 -74Q24 -72 30 -44Q38 -22 62 -24Z')); ink(g, PAL.key, svg('M-60 -36Q-34 -42 -31 -20Q-32 0 -60 4Z'), 1, 0.5, 0.6); line(g, PAL.light, svg('M-50 -27L-40 -29M-50 -20L-37 -22M-50 -13L-38 -14'), 2.2); mesh(g, PAL.orange, b, 4, -30, 58, 6, 1.7, 4); g.restore();
    const f = join(svg('M-38 1Q-40 -15 -24 -15Q-8 -15 -9 1Z'), svg('M9 1Q8 -15 24 -15Q40 -15 38 1Z')); g.fillStyle = PAL.light; g.fill(f); line(g, PAL.key, f, 4); line(g, PAL.key, svg('M-28 0V-7M-20 0V-7M20 0V-7M28 0V-7'), 2.8);
    const p = svg('M-30 -44Q-29 -58 0 -58Q29 -58 30 -44L30 -30Q29 -17 0 -17Q-29 -17 -30 -30Z'); line(g, PAL.key, p, 5.4); ink(g, PAL.yellow, p); mesh(g, PAL.orange, p, 0, -36, 20, -14, 1.4, 3.6); line(g, PAL.key, svg('M-25 -44Q-24 -53 0 -53Q24 -53 25 -44L25 -31Q24 -22 0 -22Q-24 -22 -25 -31Z'), 1.5); g.fillStyle = PAL.key; g.font = `15.5px ${FF}`; g.textAlign = 'center'; g.fillText('NEW', 1, -31.5);
    const h = svg('M-50 -56Q-44 -66 -34 -58Q-24 -51 -28 -42Q-35 -36 -47 -43Z'); g.fillStyle = PAL.light; g.fill(h); line(g, PAL.key, h, 4); line(g, PAL.key, svg('M-32 -53L-27 -51M-34 -46L-28 -45'), 2.4);
    const c = svg('M-34 -87Q0 -66 38 -87L39 -72Q0 -54 -36 -72Z'); line(g, PAL.key, c, 5); ink(g, PAL.teal, c); const bell = blob(0, -62, 8.5, 8.5, 5); line(g, PAL.key, bell, 5); ink(g, PAL.yellow, bell); line(g, PAL.key, svg('M-7 -62H7M0 -60V-55'), 2.4);
  },
  head(g, open) { // origin = neck
    const o = svg('M-49 -30Q-54 -62 -49 -92Q-35 -88 -23 -74Q0 -80 23 -74Q35 -88 49 -92Q54 -62 49 -30Q44 5 0 6Q-44 5 -49 -30Z');
    silhouette(g, o, PAL.key, 7, 4); ink(g, PAL.light, o, 0, 0, 0); g.save(); g.clip(o);
    ink(g, PAL.red, svg('M6 -96L60 -98L60 -46Q36 -40 22 -54Q10 -64 6 -96Z')); ink(g, PAL.key, svg('M-60 -98L-24 -96Q-20 -72 -33 -60Q-46 -54 -60 -58Z'), 1, 0.5, 0.6); mesh(g, PAL.orange, o, 14, -20, 48, 12, 1.7, 4); line(g, PAL.key, svg('M-7 -77L-6 -65M0 -78L0 -62M7 -77L6 -65'), 3.4); g.restore();
    ink(g, PAL.pink, join(cut(-44, -82, -29, -68, -42, -60), cut(44, -82, 29, -68, 42, -60)), 0, 0); line(g, PAL.key, o, 3.2);
    if (open) for (const q of [-1, 1]) { const e = blob(q * 21, -38, 13.5, 14.5, 4 + q); g.fillStyle = PAL.light; g.fill(e); line(g, PAL.key, e, 4.6); ink(g, PAL.yellow, blob(q * 21, -38, 11, 12, 3), 0.6, 0.4); g.fillStyle = PAL.key; g.fill(blob(q * 20, -38, 3.8, 10, 2)); g.fillStyle = PAL.light; g.fill(blob(q * 20 - 2, -43, 1.7, 2.2, 2)); } else { g.fillStyle = PAL.key; g.fill(svg('M-34 -32Q-21 -52 -8 -32Q-21 -42 -34 -32ZM34 -32Q21 -52 8 -32Q21 -42 34 -32Z')); line(g, PAL.key, svg('M-34 -32Q-21 -50 -8 -32M34 -32Q21 -50 8 -32'), 2.4); }
    ink(g, PAL.red, cut(-7, -25, 7, -25, 0, -17), 0.4, 0.4); line(g, PAL.key, cut(-7, -25, 7, -25, 0, -17), 2);
    if (open) { const mo = svg('M-15 -14Q0 -9 15 -14Q13 3 0 3Q-13 3 -15 -14Z'); g.fillStyle = PAL.red; g.fill(mo); line(g, PAL.key, mo, 3.6); g.fillStyle = PAL.light; g.fill(cut(-10, -12, -5, -11, -8, -6)); g.fill(cut(10, -12, 5, -11, 8, -6)); } else line(g, PAL.key, svg('M0 -17Q-2 -8 -14 -11M0 -17Q2 -8 14 -11'), 3.6);
    line(g, PAL.key, svg('M-34 -22L-62 -28M-34 -16L-62 -15M-33 -10L-58 -3M34 -22L62 -28M34 -16L62 -15M33 -10L58 -3'), 2.2); ink(g, PAL.pink, join(blob(-34, -9, 7, 4.4, 2), blob(34, -9, 7, 4.4, 3)), 0, 0);
  },
  arm(g) { // shoulder at 0,0, no halo at the root so it grows out of the body
    const a = svg('M-16 12Q-17 -30 -12 -66L13 -66Q18 -28 17 10Q2 22 -16 12Z'), up = svg('M-15 -14Q-15 -40 -12 -66L13 -66Q17 -40 17 -14Z'); line(g, PAL.light, up, 14); line(g, PAL.key, a, 6); g.fillStyle = PAL.light; g.fill(a);
    ink(g, PAL.red, svg('M-14 -40Q2 -45 16 -38L17 -18Q0 -25 -16 -19Z')); mesh(g, PAL.orange, a, 4, -30, 22, -24, 1.6, 4); g.fillStyle = PAL.light; g.beginPath(); g.ellipse(-4, 14, 13, 8, -0.1, 0, TAU); g.fill();
  },
  paw(g) { const p = svg('M-15 8Q-26 -8 -21 -26Q-13 -39 0 -37Q14 -39 21 -26Q26 -8 14 8Q0 14 -15 8Z'); silhouette(g, p, PAL.key, 6, 4); ink(g, PAL.light, p, 0, 0, 0); const q = join(blob(0, -9, 10, 7.6, 2), blob(-12, -23, 4.2, 5, 3), blob(0, -28, 4.2, 5, 4), blob(12, -23, 4.2, 5, 5)); ink(g, PAL.red, q, 0.7, 0.5); line(g, PAL.key, q, 1.6); },
  back(g) { const p = svg('M-15 8Q-28 -8 -23 -28Q-14 -41 0 -39Q15 -41 23 -28Q28 -8 14 8Q0 14 -15 8Z'); silhouette(g, p, PAL.key, 6, 4); ink(g, PAL.light, p, 0, 0, 0); mesh(g, PAL.orange, p, 0, 0, 16, -30, 1.6, 4); line(g, PAL.key, svg('M-8 -36L-7 -22M8 -36L7 -22'), 4); },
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
  if (waving) { // printed rays: the warning, seen before the pull lands
    const q = lerp(112, 140, p); ctx.beginPath();
    for (let i = 0; i < 13; i++) { const a = Math.PI * (0.97 + (i / 12) * 1.06), d = 0.06; ctx.moveTo(Math.cos(a - d * 0.4) * 82, -92 + Math.sin(a - d * 0.4) * 82); ctx.lineTo(Math.cos(a - d) * q, -92 + Math.sin(a - d) * q); ctx.lineTo(Math.cos(a + d) * q, -92 + Math.sin(a + d) * q); ctx.lineTo(Math.cos(a + d * 0.4) * 82, -92 + Math.sin(a + d * 0.4) * 82); ctx.closePath(); }
    ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.key; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = PAL.yellow; ctx.fill();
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
    ctx.globalAlpha = 1; put(ctx, ideaSprite(si, ti, md || 3), ix, iy + Math.sin(t * 2 + i) * 0.8 * calm(), sc);
    if (md === 0) { const d = clamp(Math.ceil(q.days ?? q.left ?? 14), 0, 14), nx = wide ? cx : cx + cw * 0.27, ny = wide ? h - fs * 0.32 : cy + fs * 0.36; ctx.font = jarFont; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.light; ctx.lineWidth = fs * 0.34; ctx.strokeText(NUMS[d], nx, ny); ctx.fillStyle = PAL.key; ctx.fillText(NUMS[d], nx, ny); }
  }
  ctx.restore();
}
let jarFs = 0, jarFont = '';

// ---------- hits ----------
// kind: caught, park, cold, gold, wave, push, win, lose, hit. age in seconds, gone after about 0.6
function splat(id, col) { return sprite(id, 120, 120, 60, 60, (g) => { const r = rng(id), p = [], n = 15; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, q = i % 2 ? 20 + r() * 6 : 32 + r() * 20; p.push(Math.cos(a) * q, Math.sin(a) * q); } const a = cut(...p), d = new Path2D(); for (let i = 0; i < 9; i++) { const q = r() * TAU, e = 44 + r() * 11; d.addPath(blob(Math.cos(q) * e, Math.sin(q) * e, 2 + r() * 3, 2 + r() * 2, i)); } line(g, PAL.key, a, 3.4); ink(g, col, join(a, d)); }); }
export function drawFx(ctx, o) { onLabel(() => paintFx(ctx, o)); }
function paintFx(ctx, { kind, x, y, age = 0 }) {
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
// letters cut one at a time, each a little off true
function widths(g, text, fs) { g.font = `${fs}px ${FF}`; const w = []; let q = 0; for (let i = 0; i < text.length; i++) { w.push(g.measureText(text.slice(0, i + 1)).width - q); q = g.measureText(text.slice(0, i + 1)).width; } return [w, q]; }
function cutText(g, text, x, y, fs, fill, key, lw, arc = 0) { // arc: radius of the curve, 0 = straight
  const [W, L] = widths(g, text, fs), r = rng(text.length + 11), J = []; for (let i = 0; i < W.length; i++) J.push([(r() - 0.5) * 0.045, (r() - 0.5) * fs * 0.035]);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  for (let pass = lw ? 0 : 1; pass < 2; pass++) { let q = -L / 2; for (let i = 0; i < W.length; i++) { const c = q + W[i] / 2; q += W[i]; g.save(); if (arc) { const a = c / arc; g.translate(x + Math.sin(a) * arc, y + arc - Math.cos(a) * arc); g.rotate(a + J[i][0]); } else { g.translate(x + c, y); g.rotate(J[i][0]); } if (pass) { g.fillStyle = fill; g.fillText(text[i], fs * 0.02, J[i][1] + fs * 0.015); } else { g.strokeStyle = key; g.lineWidth = lw; g.strokeText(text[i], 0, J[i][1]); } g.restore(); } }
}
// wrap, then narrow until the lines are even, so no word is left alone
function lines(g, text, max) { const a = wrap(g, text, max); let best = a; for (let m = max * 0.97; m > max * 0.5; m *= 0.97) { const b = wrap(g, text, m); if (b.length > a.length) break; best = b; } return best; }
function wrap(g, text, max) { const out = []; let l = ''; for (const w of text.split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && g.measureText(n).width > max) { out.push(l); l = w; } else l = n; } if (l) out.push(l); return out; }
// upright side panel with Japanese type
function panel(g, x, y, w, h, text, Q) { const o = cut(x, y, x + w, y + 1, x + w - 0.5, y + h, x + 0.5, y + h - 1); line(g, Q.key, o, w * 0.16); ink(g, PAL.red, o, 0, 0, 0.5); const fs = Math.min(w * 0.74, (h * 0.86) / text.length); g.font = `${fs}px ${FF}`; g.fillStyle = PAL.light; g.textAlign = 'center'; g.textBaseline = 'middle'; const st = (h * 0.92) / text.length; for (let i = 0; i < text.length; i++) g.fillText(text[i], x + w / 2, y + h * 0.04 + st * (i + 0.5)); g.textBaseline = 'alphabetic'; }
function wholeCat(g, open) { CAT.body(g); g.save(); g.translate(0, -80); CAT.head(g, open); g.restore(); g.save(); g.translate(50, -50); g.rotate(REST); CAT.arm(g); g.translate(0, -64); g.rotate(-0.2); CAT.paw(g); g.restore(); }
function paintLabel(g, w, h, title, big, small, Q, pl) {
  const wide = w > h * 1.25, u = Math.min(w, h) / 100, B = 6.4 * u, hold = [P, place]; P = Q; place = Math.max(0, PLACES.indexOf(pl));
  const pale = PAL.light, full = new Path2D(); full.rect(0, 0, w, h); g.fillStyle = Q.paper; g.fillRect(0, 0, w, h);
  const cx = wide ? w * 0.74 : w / 2, tx = wide ? w * 0.3 : w / 2, tw = wide ? w * 0.5 : w - 2 * B - 4 * u;
  // measure the words first, the picture takes what is left
  const ss = (wide ? 5.6 : 5) * u; g.font = `${ss}px ${FF}`; const ls = small ? lines(g, small, wide ? tw - 2 * u : w - 2 * B - 8 * u) : [], lh = ss * 1.3, foot = ls.length ? ls.length * lh + 4 * u : 0;
  const bandH = title && !wide ? 21 * u : 0, top = B + bandH, bot = h - B - (wide ? 0 : foot), cy = wide ? h * 0.52 : (top + bot) / 2 + 2 * u, rays = new Path2D(), R = Math.hypot(w, h);
  for (let i = 0; i < 32; i += 2) { const a = (i / 32) * TAU, b = ((i + 1) / 32) * TAU; rays.addPath(cut(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, cx + Math.cos(b) * R, cy + Math.sin(b) * R)); }
  ink(g, pl === 'night' ? '#3a4a80' : Q.path, rays, 0, 0); mesh(g, Q.mid, full, cx, cy, cx, h * 1.02, 0.95 * u, 2.5 * u); 
  const bigH = big && !wide ? 22 * u : 0, room = bot - top - bigH * 0.62 - 4 * u, cs = Math.min(room / 186, ((wide ? w * 0.44 : w - 2 * B) * 0.86) / 172), base = wide ? h * 0.5 + 93 * cs : top + 3 * u + 183 * cs;
  const dy = base - 88 * cs, disc = blob(cx, dy, 92 * cs, 92 * cs, 6, 0.012, 18); line(g, Q.key, disc, 2.2 * u); ink(g, Q.sun, disc, 0.7 * u, 0.6 * u); mesh(g, Q.key, disc, cx, dy + 10 * cs, cx, dy + 104 * cs, 0.72 * u, 1.9 * u);
  g.save(); g.translate(cx - 5 * cs, base); g.scale(cs, cs); wholeCat(g, false); g.restore();
  if (!wide) { const pw = 11.5 * u, ph = Math.min(38 * u, room * 0.42), py = top + 5 * u; if (w / 2 - 92 * cs - B > 2 * u || ph > 0) { panel(g, B + 2.4 * u, py, pw, ph, 'まねきねこ', Q); panel(g, w - B - 2.4 * u - pw, bot - pw * 2.2 - 3 * u - bigH, pw, pw * 2.2, '前進', Q); } }
  if (title && !wide) { // arched black band, like SAFETY MATCHES
    const A = w * 1.9, d = A - Math.sqrt(A * A - (w * w) / 4), y = B + 1.5 * u, band = new Path2D(); band.moveTo(0, 0); band.lineTo(w, 0); band.lineTo(w, y + bandH + d * 0.4); band.arc(cx, y + bandH - d * 0.6 + A, A, -Math.PI / 2 + Math.asin(w / 2 / A), -Math.PI / 2 - Math.asin(w / 2 / A), true); band.closePath();
    line(g, Q.key, band, 4.4 * u); line(g, Q.edge, band, 2 * u); g.fillStyle = Q.key; g.fill(band);
    const f = fitText(g, title, w - 2 * B - 13 * u, 18.5 * u); cutText(g, title, cx, y + bandH - d * 0.6 - (bandH - f * 0.72) / 2 + 1 * u, f, PAL.yellow, 0, 0, A);
  }
  if (ls.length && !wide) { g.fillStyle = Q.key; g.fillRect(0, bot, w, h - bot); g.fillStyle = Q.edge; g.fillRect(0, bot + 0.9 * u, w, 0.9 * u); g.font = `${ss}px ${FF}`; g.fillStyle = pale; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, cx, bot + 2.4 * u + lh * (i + 0.86))); }
  if (big && !wide) { const f = fitText(g, big, w - 2 * B - 8 * u, Math.min(25 * u, h * 0.155)); cutText(g, big, cx, bot - 4.5 * u, f, pale, Q.key, f * 0.3); }
  if (wide) {
    let y = h * 0.5 - (big ? 6 * u : 0) - foot * 0.3; if (title) { const f = fitText(g, title, tw - 6 * u, 24 * u), H = f * 1.32, bw = tw, a = cut(tx - bw / 2, y - H + 1.4 * u, tx + bw / 2, y - H, tx + bw / 2 - 1.5 * u, y + 0.6 * u, tx - bw / 2 + 1 * u, y); line(g, Q.key, a, 4 * u); line(g, Q.edge, a, 1.6 * u); g.fillStyle = Q.key; g.fill(a); cutText(g, title, tx, y - f * 0.32, f, PAL.yellow, 0, 0); y += 4 * u; }
    if (big) { const f = fitText(g, big, tw - 4 * u, 22 * u); y += f * 0.95; cutText(g, big, tx, y, f, pale, Q.key, f * 0.3); y += 4 * u; }
    if (ls.length) { const a = cut(tx - tw / 2, y + 2 * u, tx + tw / 2, y + 1.4 * u, tx + tw / 2 - u, y + foot + 3 * u, tx - tw / 2 + u, y + foot + 2.4 * u); line(g, Q.key, a, 2.4 * u); g.fillStyle = pale; g.fill(a); g.font = `${ss}px ${FF}`; g.fillStyle = Q.key; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, tx, y + 3.4 * u + lh * (i + 0.86))); }
  }
  border(g, w, h, B, Q); [P, place] = hold;
}

// ====================================================================================================
// The label: every screen is one printed matchbox label. Three flat inks on coloured stock, one big subject.
// Prints by Utagawa Hiroshige from The Met's public-domain collection, see public/img/CREDITS.md.
// ====================================================================================================
const LBL = [ // paper, red, gold, key: one set per place
  { paper: '#f1dba3', red: '#cf3b22', gold: '#e8a823', key: '#1b2638', img: 'lane', hz: 0.4, focus: 0.66 },
];
function onLabel(fn, i = place) { // swap the house colours for the label's own inks while fn draws
  const L = LBL[i]; if (!L || INKS) return fn(); const was = {}, now = { key: L.key, light: L.paper, red: L.red, yellow: L.gold, gold: L.gold, orange: L.gold, teal: L.red, pink: L.red, blue: L.key };
  for (const k in now) { was[k] = PAL[k]; PAL[k] = now[k]; } INKS = i + 1; try { fn(); } finally { INKS = 0; Object.assign(PAL, was); }
}
const lbl = (p) => LBL[typeof p === 'number' ? p : PLACES.indexOf(p)] || LBL[0];
const IMGS = new Map();
function print(name) { // starts loading on first use; null until it is there
  let q = IMGS.get(name);
  if (!q && HAS_DOM) { q = { img: new Image(), ok: false }; IMGS.set(name, q); q.img.onload = () => { q.ok = true; worldKey = -1; PANELS.clear(); }; q.img.src = new URL(`../img/${name}.png`, import.meta.url); }
  return q && q.ok ? q.img : null;
}
export const printsReady = () => Promise.all(LBL.map((l) => { print(l.img); const q = IMGS.get(l.img); return q.ok ? 0 : new Promise((r) => { q.img.addEventListener('load', r); q.img.addEventListener('error', r); }); }));
PANELS = new Map();
function panelArt(id, w, h, sc, draw) { const k = id + '|' + w + '|' + h + '|' + sc; let s = PANELS.get(k); if (!s) { if (PANELS.size > 40) PANELS.clear(); s = build(w, h, 0, 0, sc, draw); PANELS.set(k, s); } return s; }
function dprOf(c) { return clamp(c.getTransform().a, 0.5, 4); }
// a plate with the corners bitten in, like the border of a Hiroshige print
function notched(x, y, w, h, r) { const o = new Path2D(); o.moveTo(x + r, y); o.lineTo(x + w - r, y); o.arc(x + w, y, r, Math.PI, Math.PI / 2, true); o.lineTo(x + w, y + h - r); o.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true); o.lineTo(x + r, y + h); o.arc(x, y + h, r, 0, -Math.PI / 2, true); o.lineTo(x, y + r); o.arc(x, y, r, Math.PI / 2, 0, true); o.closePath(); return o; }
function letters(g, text, x, y, fs, col, under, slip = 0.045) { g.font = `${fs}px ${FF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; if (under) { g.fillStyle = under; g.fillText(text, x + fs * slip, y + fs * slip); } g.fillStyle = col; g.fillText(text, x, y); }

// ---------- lane: Mount Fuji fills the top, the road runs up into it ----------
let lane = null;
function buildLane(w, h, px, half) {
  const L = LBL[0], hz = Math.round(h * L.hz), wy = h * (w > h ? 0.77 : 0.68), r = rng(5), img = print(L.img);
  // half the width of the road at a height on screen: exact from the walker down, narrowing above
  const wide = (y) => { const k = (wy - y) / (wy - hz); return half * (k > 0 ? 1 - 0.74 * Math.min(k, 1) : 1 - 0.74 * k * (1 + k * 0.35)); };
  const bend = (y) => { const k = clamp((wy - y) / (wy - hz), 0, 1); return Math.sin(k * Math.PI) * k * half * 0.13; };
  const edge = (s) => { const p = []; for (let y = hz - 1; y <= h + 6; y += 5) p.push(px + bend(y) + s * wide(y) + Math.sin(y * 0.21) * 0.7 + Math.sin(y * 0.077 + s) * 1.1, y); return p; };
  const a = edge(-1), b = edge(1), road = [...a]; for (let i = b.length - 2; i >= 0; i -= 2) road.push(b[i], b[i + 1]);
  const roadPath = cut(...road);
  const T = 360; // one repeat of the moving ground
  const field = build(w, T, 0, 0, S, (g) => { // stubble rows, like the paddies in the print
    g.fillStyle = L.key;
    for (let row = 0; row < T / 18; row++) { const y = row * 18 + 9; let x = -10 + r() * 20; while (x < w + 10) { const run = 26 + r() * 90; for (let q = 0; q < run && x < w + 10; q += 4.2) { const l = 4 + r() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1.7, y); g.lineTo(x + 1.2 + (r() - 0.5) * 3, y - l); g.closePath(); g.fill(); x += 3 + r() * 3.4; } x += 14 + r() * r() * 170; } }
    const band = new Path2D(); band.rect(0, 0, w, T); // two dark dykes across the field
    for (const y0 of [70, 250]) { const p = []; for (let x = -10; x <= w + 10; x += 14) p.push(x, y0 + Math.sin(x * 0.03 + y0) * 3); for (let x = w + 10; x >= -10; x -= 14) p.push(x, y0 + 13 + Math.sin(x * 0.024) * 4); mesh(g, L.key, cut(...p), 0, y0 - 14, 0, y0 + 12, 1.7, 3.6); }
  });
  const dirt = build(w, T, 0, 0, S, (g) => { // trodden earth: dashes of the key plate, and red dots
    for (let i = 0; i < 46; i++) { const x = px + (r() * 2 - 1) * half * 0.94, y = 6 + r() * (T - 12), l = 4 + r() * 13; g.fillStyle = i % 5 === 0 ? L.red : L.key; g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x, y - 1.6 - r() * 1.4, x + l, y + 0.5); g.quadraticCurveTo(x, y + 1.2, x - l, y); g.fill(); }
  });
  const top = build(w, hz + 24, 0, 0, S, (g) => {
    g.fillStyle = L.paper; g.fillRect(0, 0, w, hz);
    if (img) { const k = Math.max(w / img.width, hz / img.height), iw = img.width * k, ih = img.height * k; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, img.width, img.height - 7, clamp(w / 2 - iw * L.focus, w - iw, 0), hz - ih, iw, ih); }
    const q = rng(77), p = [-4, hz + 3.5]; for (let x = -4; x <= w + 6; x += 3 + q() * 5) p.push(x, hz - 2.5 - q() * 2.6 - Math.max(0, Math.sin(x * 0.045 + 1)) * 3.4); p.push(w + 6, hz + 3); for (let x = w; x > 0; x -= 24) p.push(x, hz + 1.6 + q() * 1.8); g.fillStyle = L.key; g.fill(cut(...p));
  });
  const tufts = []; for (let i = 0; i < 4; i++) tufts.push(build(56, 40, 28, 33, S, (g) => { const q = rng(i + 31); for (let n = 0; n < 9; n++) { const k = (n - 4) / 4, x = k * 8 + q() * 2, y = 3.5 - k * k * 3, l = (1 - k * k * 0.5) * (17 + q() * 11), d = k * 13 + q() * 5 - 2; const o = new Path2D(); o.moveTo(x, y); o.quadraticCurveTo(x + d * 0.1 - 2.6, y - l * 0.55, x + d, y - l); o.quadraticCurveTo(x + d * 0.35 + 2.6, y - l * 0.5, x, y); g.fillStyle = n % 4 === 2 ? L.red : L.key; g.fill(o); } }));
  lane = { L, hz, wide, bend, roadPath, T, field, dirt, top, tufts, w, h };
}
function laneWorld(ctx, w, h, camY, light, px, half) {
  const key = w + '|' + h + '|' + px + '|' + half + '|' + S + '|' + !!print('lane');
  if (key !== laneKey || !lane) { laneKey = key; buildLane(w, h, px, half); }
  const { L, hz, T } = lane, off = ((camY % T) + T) % T;
  ctx.fillStyle = L.paper; ctx.fillRect(0, 0, w, h);
  for (let y = h + off - T; y > hz - T; y -= T) put(ctx, lane.field, 0, snap(y));
  ctx.save(); ctx.fillStyle = L.gold; ctx.translate(1.2, 0.8); ctx.fill(lane.roadPath); ctx.translate(-1.2, -0.8); ctx.clip(lane.roadPath);
  for (let y = h + off - T; y > hz - T; y -= T) put(ctx, lane.dirt, 0, snap(y));
  ctx.restore(); ctx.strokeStyle = L.key; ctx.lineWidth = 2.2; ctx.stroke(lane.roadPath);
  const D = 21; for (let i = Math.ceil((camY + h) / D); i >= Math.floor(camY / D) - 1; i--) for (let s = -1; s < 2; s += 2) { // the verge
    const q = hash(i, s, 4); if (q < 0.42) continue; const y = h - (i * D - camY); if (y < hz + 6) continue; const k = 0.45 + 0.75 * clamp((y - hz) / (h * 0.3), 0, 1);
    put(ctx, lane.tufts[(q * 97 | 0) % 4], px + lane.bend(y) + s * (lane.wide(y) + 5 * k + (q - 0.3) * 20 * k), y, k * (0.62 + q * 0.5));
  }
  put(ctx, lane.top, 0, 0);
  if (light < 0.98) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = TINTS[0][Math.round(light * 64)]; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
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
  const back = panelArt('sunback', w, h, sc, (g) => { const o = notched(0, 0, w, h, Math.min(9, h * 0.12)); g.fillStyle = L.paper; g.fill(o); mesh(g, L.gold, o, 0, h * 0.95, 0, h * 0.1, h * 0.012 + 1, 4.6); });
  const sea = panelArt('sea', w, h, sc, (g) => {
    const o = notched(0, 0, w, h, Math.min(9, h * 0.12)); g.clip(o); const y0 = h * 0.72, R = Math.max(8, w * 0.095); g.fillStyle = L.key; g.fillRect(0, y0, w, h);
    for (let row = 0, q = y0; q < h + R; row++, q += R * 0.52) for (let a = (row % 2) * R - R; a < w + R; a += R * 2) { for (let n = 0; n < 3; n++) { g.beginPath(); g.arc(a, q + R * 0.3, R * (1 - n * 0.31), Math.PI, 0); g.fillStyle = n === 1 ? L.paper : L.key; g.fill(); if (!n) { g.strokeStyle = L.paper; g.lineWidth = Math.max(1, R * 0.09); g.stroke(); } } }
  });
  put(c, back, x, y); const R = Math.min(w * 0.34, h * 0.27), sy = y + lerp(h * 0.72 + R * 0.96, R + h * 0.08, light);
  c.save(); c.beginPath(); c.rect(x, y, w, h * 0.75); c.clip(); c.fillStyle = L.red; c.beginPath(); c.arc(x + w / 2, sy, R, 0, TAU); c.fill(); c.restore();
  put(c, sea, x, y);
}
// focus is a match: it burns down as you lose it
function match(c, L, x, y, len, thick, k, t, upright) {
  c.save(); c.translate(x, y); if (upright) c.rotate(-Math.PI / 2); k = clamp(k, 0, 1); const at = thick * 1.5 + (len - thick * 1.5) * k;
  c.fillStyle = L.key; c.beginPath(); c.moveTo(at - 2, -thick * 0.3); c.lineTo(len * 0.985, -thick * 0.16); c.lineTo(len, thick * 0.2); c.lineTo(at - 2, thick * 0.32); c.fill();
  c.fillStyle = L.paper; c.beginPath(); c.moveTo(0, -thick * 0.5); c.lineTo(at, -thick * 0.44); c.lineTo(at, thick * 0.46); c.lineTo(0, thick * 0.5); c.fill();
  c.fillStyle = L.key; c.fillRect(0, thick * 0.2, at, Math.max(1, thick * 0.12));
  const f = 1 + Math.sin(t * 11) * 0.08 * calm(), q = thick * (1.12 - (k < 0.3 ? Math.abs(Math.sin(t * 9)) * 0.5 * calm() : 0)) * f; c.translate(at, 0); if (upright) c.rotate(Math.PI / 2);
  c.fillStyle = L.key; c.beginPath(); c.moveTo(-q * 0.95, 0); c.quadraticCurveTo(-q * 1.1, q * 0.9, 0, q * 1.0); c.quadraticCurveTo(q * 1.1, q * 0.9, q * 0.95, 0); c.quadraticCurveTo(q * 0.7, -q * 1.1, q * 0.1, -q * 2.35); c.quadraticCurveTo(-q * 0.1, -q * 1.2, -q * 0.95, 0); c.fill();
  c.fillStyle = L.gold; c.beginPath(); c.moveTo(-q * 0.66, 0.1 * q); c.quadraticCurveTo(-q * 0.7, q * 0.7, 0, q * 0.76); c.quadraticCurveTo(q * 0.72, q * 0.7, q * 0.64, 0); c.quadraticCurveTo(q * 0.4, -q * 0.8, q * 0.1, -q * 1.6); c.quadraticCurveTo(-q * 0.1, -q * 0.8, -q * 0.66, 0.1 * q); c.fill();
  c.fillStyle = L.paper; c.beginPath(); c.ellipse(0, q * 0.3, q * 0.28, q * 0.36, 0, 0, TAU); c.fill(); c.restore();
}
const DAYS = Array.from({ length: 200 }, (_, i) => String(i));
function slotArt(c, L, q, x, y, w, h, t, sc) { // one compartment of the drawer
  if (!q) return;
  const n = clamp(Math.ceil(q.days ?? 14), 0, 14), side = Math.min(w * 0.5, h * 0.9), row = w > h * 1.2, ix = row ? x + w * 0.31 : x + w * 0.5, iy = row ? y + h * 0.5 : y + h * 0.4;
  drawObject(c, q.shape, q.theme, ix, iy, (row ? side : Math.min(w * 0.94, h * 0.66)) / 72, L, q.state);
  const fs = (row ? h * 0.5 : h * 0.3) * (n > 9 ? 0.74 : 1); c.font = panelFont(fs); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = L.key; c.fillText(DAYS[n], row ? x + w * 0.78 : x + w * 0.5, row ? y + h * 0.68 : y + h * 0.97);
}
const FONTS = new Map(); function panelFont(fs) { fs = Math.round(fs); let f = FONTS.get(fs); if (!f) FONTS.set(fs, (f = `${fs}px ${FF}`)); return f; }
export function drawPanel(c, { side, x, y, w, h, place: pl = 'lane', day = 1, light = 1, secondsLeft = 0, focus = 100, score = 0, jar, drawerOpen = 1, t = 0 }) {
  const L = lbl(pl), sc = dprOf(c), secs = DAYS[clamp(Math.ceil(secondsLeft), 0, 199)], D = DAYS[clamp(day | 0, 0, 199)], open = clamp(+drawerOpen || 0, 0, 1);
  if (side === 'left') {
    const u = w / 100, art = panelArt('dayL' + D + pl, w, h, sc, (g) => { letters(g, 'DAY', w / 2, 30 * u, 23 * u, L.paper); const f = D.length > 1 ? 74 * u : 104 * u; letters(g, D, w / 2 - 2 * u, 34 * u + f * 0.82, f, L.paper, L.key, 0.06); });
    put(c, art, x, y); const wy = y + 136 * u, wh = Math.min(h - 136 * u - 52 * u, 170 * u); sunWindow(c, L, x + 10 * u, wy, w - 20 * u, wh, light, sc);
    c.font = panelFont(34 * u); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = L.paper; c.fillText(secs, x + w / 2, wy + wh + 33 * u); c.font = panelFont(9 * u); c.fillText('till sunset', x + w / 2, wy + wh + 44 * u);
  } else if (side === 'right') {
    const u = w / 100, bx = x + 9 * u, bw = 82 * u, sleeve = 74 * u, by = y + 12 * u, slot = 47 * u, tray = slot * 3 + 7 * u, ty = by + sleeve - 10 * u - (1 - open) * 8 * u;
    const trayArt = panelArt('tray' + pl, bw, tray + 4 * u, sc, (g) => { const o = cut(3 * u, 0, bw - 3 * u, 0, bw - 3.6 * u, tray + 2 * u, 3.6 * u, tray + 3 * u); g.fillStyle = L.key; g.fill(o); for (let i = 0; i < 3; i++) { const q = cut(6 * u, 8 * u + i * slot, bw - 6 * u, 8 * u + i * slot, bw - 6.6 * u, 5 * u + (i + 1) * slot, 6.6 * u, 5 * u + (i + 1) * slot); ink(g, L.paper, q, 0, 0, 0.8); mesh(g, L.gold, q, 0, 14 * u + i * slot, 0, (i + 1) * slot + 8 * u, 1.7, 4.4); } });
    c.save(); c.beginPath(); c.rect(x, by + sleeve * 0.5, w, h); c.clip(); put(c, trayArt, bx, ty); for (let i = 0; i < 3; i++) slotArt(c, L, jar && jar[i], bx + 6 * u, ty + 8 * u + i * slot, bw - 12 * u, slot - 3 * u, t, sc); c.restore();
    const box = panelArt('sleeve' + pl, w, sleeve + 6 * u, sc, (g) => { const o = cut(5 * u, 0, w - 5 * u, 1 * u, w - 6 * u, sleeve, 6 * u, sleeve - 1 * u); g.fillStyle = L.key; g.fill(o); const i = notched(9 * u, 4 * u, w - 18 * u, sleeve - 8 * u, 5 * u); ink(g, L.gold, i, 0, 0, 0.8); letters(g, 'PARK IT', w / 2, 23 * u, 15 * u, L.key); g.fillStyle = L.red; g.beginPath(); g.arc(w / 2, 48 * u, 18 * u, 0, TAU); g.fill(); g.save(); g.beginPath(); g.rect(9 * u, 26 * u, w - 18 * u, sleeve - 30 * u); g.clip(); g.translate(w / 2 - 1 * u, sleeve + 13 * u); g.scale(0.34 * u, 0.34 * u); onLabel(() => wholeCat(g, false), LBL.indexOf(L)); g.restore(); });
    put(c, box, x, by);
    const end = y + h, fy = ty + tray + 6 * u; if (end - fy > 50 * u) { c.fillStyle = L.paper; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; if (end - fy > 68 * u) { c.font = panelFont(12 * u); c.fillText('Focus', x + w / 2, end - 59 * u); } match(c, L, x + 10 * u, end - 35 * u, 78 * u, 8 * u, focus / 100, t, false); c.fillStyle = L.paper; c.font = panelFont(17 * u); c.textAlign = 'center'; c.fillText(String(Math.round(score)), x + w / 2, end - 8 * u); }
  } else { // the phone strip
    const a = h * 0.92, g0 = h * 0.08, bw = w - a * 1.62 - g0 * 4, art = panelArt('dayT' + D + pl, a, h, sc, (g) => { letters(g, 'DAY', a * 0.42, h * 0.25, h * 0.17, L.paper); letters(g, D, a * 0.41, h * 0.88, D.length > 1 ? h * 0.48 : h * 0.72, L.paper, L.key, 0.06); });
    put(c, art, x, y); sunWindow(c, L, x + a * 0.84, y + g0, a * 0.7, h * 0.84, light, sc);
    const bx = x + a * 1.62 + g0, bh = h * 0.56, sw = bw / 3; const trayT = panelArt('trayT' + pl, bw, bh, sc, (g) => { g.fillStyle = L.key; g.fill(cut(0, 0, bw, 1, bw - 1, bh, 1, bh - 1)); for (let i = 0; i < 3; i++) ink(g, L.paper, cut(3 + i * sw, 3.5, (i + 1) * sw - 2, 3, (i + 1) * sw - 2, bh - 3, 3 + i * sw, bh - 3.5), 0, 0, 0.8); });
    put(c, trayT, bx, y + g0); for (let i = 0; i < 3; i++) slotArt(c, L, jar && jar[i], bx + i * sw, y + g0 + 1, sw, bh - 4, t, sc);
    match(c, L, bx + 2, y + h * 0.87, bw - 6, h * 0.08, focus / 100, t, false);
  }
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
function objectSprite(shape, theme, L, mode) {
  const si = Math.max(0, SHAPES.indexOf(shape)), ti = Math.max(0, THEMES.indexOf(theme)), li = LBL.indexOf(L);
  return sprite(5000 + li * 1000 + si * 30 + ti * 4 + mode, 84, 88, 42, 43, (g) => {
    const names = THEME_INK[THEMES[ti]], col = (n) => (mode === 1 ? { paper: L.paper, key: L.key, red: '#a99b84', gold: '#c4b594' }[n] : mode === 2 ? { paper: L.paper, key: L.key, red: L.red, gold: L.gold }[n === 'key' ? 'key' : n === 'red' ? 'gold' : n] : L[n]) || n;
    const parts = []; OBJ[SHAPES[si]]((c, d) => parts.push([c, pd(d), 0]), (c, d, w) => parts.push([c, pd(d), w]), ...names, 'key', 'paper');
    for (const [, p, w] of parts) { g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = L.paper; g.lineWidth = w + 7; g.stroke(p); } // clear paper round it, so it lifts off the field
    for (const [c, p, w] of parts) { if (w) line(g, col(c), p, w); else if (c === 'key' || c === 'paper') { g.fillStyle = col(c); g.fill(p); } else ink(g, col(c), p, 0.9, 0.7, 0.7); }
  });
}
function drawObject(c, shape, theme, x, y, k, L, state) { put(c, objectSprite(shape, theme, L, state === 'cold' ? 1 : state === 'gold' ? 2 : 0), x, y, k); }

// ---------- the walker, seen from behind on the road ----------
const W2 = { hat: 1700, back: 1701 };
function hatSprite(L) { return sprite(W2.hat, 64, 44, 32, 30, (g) => {
  const o = svg('M-28 6Q-14 -9 -3 -23Q0 -26 3 -23Q14 -10 28 5Q15 13 0 13Q-16 13 -28 6Z'); g.fillStyle = L.key; g.fill(o); const i = svg('M-24 5Q-11 -8 -2 -20Q0 -22 2 -20Q8 -12 14 -5Q6 7 -4 10Q-15 10 -24 5Z'); g.fillStyle = L.paper; g.fill(i); g.fillStyle = L.paper; g.fill(svg('M15 -3Q20 2 24 5Q14 10 2 10Q11 5 15 -3Z')); mesh(g, L.key, svg('M15 -3Q20 2 24 5Q14 10 2 10Q11 5 15 -3Z'), 0, 0, 16, 6, 1.3, 2.6);
  line(g, L.key, svg('M-1 -19Q-7 -6 -16 6M0 -19Q-1 -4 -6 9M1 -19Q6 -4 6 8'), 1.2); line(g, L.key, svg('M-13 -4Q-2 1 9 -3M-19 2Q-3 8 12 3'), 0.9); }); }
function backSprite(L) { return sprite(W2.back, 60, 60, 30, 36, (g) => {
  const coat = svg('M-10 -26Q0 -30 10 -26Q15 -17 14 -5L19 14Q9 19 0 17Q-9 20 -18 14L-14 -5Q-15 -17 -10 -26Z'); g.fillStyle = L.key; g.fill(coat); const red = svg('M-8 -24Q0 -27 8 -24Q12 -16 11 -4L15 12Q8 15 1 14Q-7 17 -15 12L-11 -4Q-12 -16 -8 -24Z'); ink(g, L.red, red, 0.8, 0.5, 0.5);
  line(g, L.key, svg('M-6 2L-10 13M1 2L1 13M7 2L10 12'), 1.6); g.fillStyle = L.key; g.fill(cut(-13, -3, 13, -4, 13, 1, -13, 2));
  const b = svg('M-13 -13Q-14 -25 -2 -26Q12 -27 14 -14Q14 -4 0 -3Q-12 -3 -13 -13Z'); g.fillStyle = L.key; g.fill(b); g.fillStyle = L.paper; for (const [x, y] of [[-8, -19], [-1, -22], [7, -20], [-9, -11], [-2, -14], [5, -12], [10, -14], [1, -7], [-5, -7]]) { g.beginPath(); g.arc(x, y, 1.45, 0, TAU); g.fill(); } line(g, L.paper, svg('M-11 -24Q-5 -21 0 -25Q6 -21 12 -23'), 1.7); }); }
function leg(ctx, L, side, ph) { // forward foot is higher on the page, the lifted foot shows its sole
  const f = Math.cos(ph), up = Math.max(0, -Math.sin(ph)), x0 = side * 5.5, x1 = side * (6.5 + up * 1.5), y1 = 22 - f * 3.6 - up * 5, kx = side * (8 + up * 2), ky = 9 - up * 4 - f * 1.5;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = L.key; ctx.lineWidth = 8.4; ctx.beginPath(); ctx.moveTo(x0, -1); ctx.lineTo(kx, ky); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = L.paper; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(lerp(kx, x1, 0.25), lerp(ky, y1, 0.25)); ctx.lineTo(x1, y1 - 2); ctx.stroke();
  ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(x1 + side * 0.8, y1 + 2.5 - up * 0.5, 5.2, 3.2 + up * 2.6, side * 0.15, 0, TAU); ctx.fill(); if (up > 0.35) { ctx.fillStyle = L.gold; ctx.beginPath(); ctx.ellipse(x1 + side * 0.8, y1 + 2.2, 3, 3.2 * up, side * 0.15, 0, TAU); ctx.fill(); }
}
function labelWalker(ctx, x, y, t, pushing, heldBy, focus, scale) {
  const L = lbl(place), dt = clamp(t - wLast, 0, 0.05); wLast = t; wPush += ((pushing ? 1 : 0) - wPush) * Math.min(1, dt * 12); wPhase += dt * lerp(7.4, 13.5, wPush);
  let pull = 0; const held = heldBy && typeof heldBy === 'object'; if (held) pull = clamp((heldBy.x - x) / (70 * scale), -1, 1);
  wLean += (pull - wLean) * Math.min(1, dt * 9); const s = Math.sin(wPhase), hop = Math.abs(Math.cos(wPhase)), look = wLean;
  if (held) { ctx.strokeStyle = L.key; ctx.lineWidth = 2.2; ctx.beginPath(); const mx = (x + heldBy.x) / 2, my = Math.max(y, heldBy.y) + 4; ctx.moveTo(x + Math.sign(pull || 1) * 18 * scale, y - 8 * scale); const rx = mx - heldBy.x, ry = my - heldBy.y, rl = Math.hypot(rx, ry) || 1, e = Math.min(28, rl * 0.6); ctx.quadraticCurveTo(mx, my, heldBy.x + rx / rl * e, heldBy.y + ry / rl * e); ctx.stroke(); }
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = L.key; ctx.beginPath(); for (let i = 0; i < 4; i++) { const q = 15 - i * 3; ctx.rect(-q + 3, 24 + i * 2.1, q * 2, 1.1); } ctx.fill(); // shadow as cut lines
  leg(ctx, L, -1, wPhase); leg(ctx, L, 1, wPhase + Math.PI);
  ctx.translate(s * 1.1, -2 - hop * 2.4); ctx.rotate(look * 0.17 + s * 0.03 + (focus < 30 ? Math.sin(t * 31) * 0.03 * calm() : 0)); ctx.scale(1, 1 - wPush * 0.07);
  // staff and arms swing against the legs
  ctx.strokeStyle = L.key; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(19, -20 - s * 3); ctx.lineTo(23 + s * 1.5, 25 - Math.max(0, s) * 6); ctx.stroke();
  for (let q = -1; q < 2; q += 2) { const hy = -4 - q * s * 3.6; ctx.strokeStyle = L.key; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(q * 10, -19); ctx.lineTo(q * 17, hy - 5); ctx.stroke(); ctx.strokeStyle = L.red; ctx.lineWidth = 6.4; ctx.stroke(); ctx.fillStyle = L.key; ctx.beginPath(); ctx.arc(q * 18.4, hy - 0.5, 3.6, 0, TAU); ctx.fill(); ctx.fillStyle = L.paper; ctx.beginPath(); ctx.arc(q * 18.4, hy - 0.5, 2.3, 0, TAU); ctx.fill(); }
  put(ctx, backSprite(L), 0, 3);
  if (Math.abs(look) > 0.18) { const q = Math.sign(look), e = Math.min(1, (Math.abs(look) - 0.18) * 2); ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(q * 5 * e, -27, 8.4, 8.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = L.paper; ctx.beginPath(); ctx.moveTo(q * 6 * e, -33); ctx.quadraticCurveTo(q * 13 * e, -32, q * 12.6 * e, -27); ctx.lineTo(q * 15 * e, -24.6); ctx.lineTo(q * 12 * e, -23.4); ctx.quadraticCurveTo(q * 11 * e, -19.6, q * 6.4 * e, -20.4); ctx.fill(); ctx.fillStyle = L.key; ctx.fillRect(q * 10 * e - 0.9, -28.4, 1.9, 2.4); } else { ctx.fillStyle = L.key; ctx.beginPath(); ctx.ellipse(0, -27, 7.6, 7.6, 0, 0, TAU); ctx.fill(); }
  ctx.translate(look * 4, -35 - s * 0.5); ctx.rotate(look * 0.16); put(ctx, hatSprite(L), 0, 0); ctx.restore();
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
