// kxneki sound: wood, paper, one small bell and a drum. Web Audio only, no files.
let woke = -1e9, ac = null, out = null, noise = null, muted = false, drone = null;
const last = Object.create(null);
const LEVEL = 0.34;

export function unlock() {
  if (!ac) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { return; }
    out = ac.createGain(); out.gain.value = muted ? 0 : LEVEL;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6200; // soft top end, like a small wooden room
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = 0.002; cp.release.value = 0.12;
    out.connect(lp).connect(cp).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0);
    let s = 1234567; for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; d[i] = ((s >>> 8) & 0xffff) / 32768 - 1; }
  }
  tune();
  if (ac.state !== 'running') { woke = performance.now(); ac.resume().catch(() => {}); }
}
// Music: loops a piece from public/audio exactly, crossfades to the next, stays under the effects.
// Files load after the first tap. A file that fails is silence.
const LOOP = { title: 25.2632, road: 36.9231, neki: 16.5517 }, MUSIC = 0.2, TUNES = Object.create(null);
let bus = null, want = '', now = null;
export function music(name) { want = LOOP[name] ? name : ''; tune(); }
function tune() {
  if (!ac || (now ? now.name : '') === want) return;
  if (!bus) { bus = ac.createGain(); bus.gain.value = muted || hidden() ? 0 : MUSIC; bus.connect(ac.destination); }
  const t = ac.currentTime;
  if (now) { const o = now; now = null; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 0.6); o.s.stop(t + 0.65); }
  const name = want; if (!name) return;
  if (!TUNES[name]) { TUNES[name] = { buf: null }; fetch(new URL(`../audio/${name}.mp3`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((d) => ac.decodeAudioData(d)).then((d) => { TUNES[name].buf = d; tune(); }).catch(() => {}); }
  const buf = TUNES[name].buf; if (!buf) return;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(LOOP[name], buf.duration);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.6); s.connect(g).connect(bus); s.start(t); now = { name, s, g };
}
const hidden = () => typeof document !== 'undefined' && document.hidden;
function level(tc = 0.05) { if (bus) { const t = ac.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(muted || hidden() ? 0 : MUSIC, t, tc); } }
function duck() { if (bus && !muted) { const t = ac.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(MUSIC * 0.3, t, 0.02); bus.gain.setTargetAtTime(MUSIC, t + 0.28, 0.18); } }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => level(0.03));
export function setMuted(m) { muted = !!m; level(); if (out) out.gain.setTargetAtTime(muted ? 0 : LEVEL, ac.currentTime, 0.015); }

function env(t, g, a, d) { const n = ac.createGain(); n.gain.setValueAtTime(0.0001, t); n.gain.exponentialRampToValueAtTime(g, t + a); n.gain.setTargetAtTime(0, t + a + 0.004, d * 0.36); n.connect(out); return n; }
function osc(type, f, t, dur, dest, f2, glide) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide || dur)); o.connect(dest); o.start(t); o.stop(t + dur * 2.2 + 0.05); return o; }
function hiss(t, dur, type, f, q, g, f2, a = 0.002) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; s.connect(b).connect(env(t, g, a, dur)); s.start(t, (t * 7.3) % 0.5); s.stop(t + dur * 2.2 + a + 0.05); }
function wood(t, f, g = 0.5, d = 0.07) { osc('sine', f * 1.08, t, d + 0.05, env(t, g, 0.001, d), f, 0.02); osc('sine', f * 2.42, t, 0.05, env(t, g * 0.35, 0.001, 0.03)); hiss(t, 0.012, 'bandpass', f * 3, 2, g * 0.5); }
function knock(t, f, g = 0.8) { osc('sine', f * 1.25, t, 0.13, env(t, g, 0.002, 0.1), f, 0.025); osc('sine', f * 1.83, t, 0.06, env(t, g * 0.3, 0.001, 0.05)); hiss(t, 0.03, 'lowpass', 520, 0.6, g * 0.8); } // a dull blow on thick wood
function bell(t, f, g = 0.22, d = 1.1) { osc('sine', f, t, d, env(t, g, 0.002, d)); osc('sine', f * 2.76, t, d * 0.5, env(t, g * 0.42, 0.001, d * 0.45)); osc('sine', f * 5.4, t, 0.2, env(t, g * 0.18, 0.001, 0.14)); }
function drum(t, f = 62, g = 0.9, d = 0.42) { osc('sine', f * 2.1, t, d + 0.05, env(t, g, 0.002, d), f, 0.09); hiss(t, 0.05, 'lowpass', 700, 0.5, g * 0.4); }
function paper(t, d = 0.16, g = 0.22) { hiss(t, d * 0.45, 'bandpass', 2600, 0.8, g, 3800, 0.01); hiss(t + d * 0.4, d * 0.6, 'bandpass', 3400, 0.9, g * 0.8, 1500, 0.01); }

// A held tone that rises. Feed it every frame; it fades by itself when you stop.
function tension(k, level) {
  const t = ac.currentTime;
  if (!drone) {
    const g = ac.createGain(), lp = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator(); g.gain.value = 0.0001; lp.type = 'lowpass'; lp.Q.value = 3; a.type = 'triangle'; b.type = 'triangle';
    a.connect(lp); b.connect(lp); lp.connect(g).connect(out); a.start(); b.start(); drone = { g, lp, a, b };
  }
  const f = 98 * Math.pow(2, k * 1.0); drone.a.frequency.setTargetAtTime(f, t, 0.08); drone.b.frequency.setTargetAtTime(f * (1.006 + k * 0.05), t, 0.08); drone.lp.frequency.setTargetAtTime(260 + k * 900, t, 0.08);
  const p = drone.g.gain; p.cancelScheduledValues(t); p.setTargetAtTime(level, t, 0.06); p.setTargetAtTime(0.0001, t + 0.18, 0.12);
}

const GAP = { step: 0.09, caught: 0.16, jarFull: 0.15, wave: 0.1, push: 0.12, tap: 0.04 };
const PENTA = [392, 440, 523, 587, 698, 784];
const VOICE = {
  step(t, o) { wood(t, (o.alt ? 310 : 270) * (o.pushing ? 1.12 : 1), o.pushing ? 0.2 : 0.12, 0.035); },
  pull(t, o) { tension(Math.min(1, Math.max(0, o.progress ?? 0)), 0.05 + 0.16 * Math.min(1, o.force ?? 0.5)); },
  caught(t) { knock(t, 148, 0.95); knock(t + 0.055, 118, 0.4); },
  // each clean park in a row is one note higher
  park(t, o) { const n = PENTA[Math.min(5, Math.max(0, (o.streak || 1) - 1))]; wood(t + 0.02, n, 0.6, 0.2); wood(t + 0.02, n * 2, 0.22, 0.12); if (o.close) { wood(t + 0.1, n * 1.5, 0.5, 0.16); wood(t + 0.18, n * 2, 0.5, 0.22); } hiss(t, 0.17, 'bandpass', 620, 1.1, 0.5, 1050, 0.03); hiss(t, 0.15, 'lowpass', 240, 0.7, 0.4, 340, 0.03); wood(t + 0.19, 330, 0.62, 0.05); knock(t + 0.2, 190, 0.4); wood(t + 0.245, 410, 0.26, 0.035); },
  slip(t) { hiss(t, 0.16, 'bandpass', 2400, 0.7, 0.34, 700, 0.01); osc('triangle', 196, t + 0.03, 0.4, env(t + 0.03, 0.5, 0.004, 0.36), 82, 0.34); drum(t + 0.08, 52, 0.6, 0.4); },
  stone(t, o) { const n = Math.min(9, o.n || 0); wood(t, PENTA[n % 5] * (n > 4 ? 4 : 2), n > 4 ? 0.11 : 0.17, 0.05); },
  paw(t, o) { const n = PENTA[Math.min(5, Math.max(0, (o.streak || 1) - 1))]; drum(t, 70, 0.4, 0.3); wood(t + 0.02, n, 0.5, 0.16); wood(t + 0.1, n * 1.5, 0.45, 0.16); wood(t + 0.18, n * 2, 0.45, 0.24); },
  best(t) { [0, 2, 4, 5].forEach((n, i) => bell(t + 0.12 + i * 0.09, PENTA[n] * 2, 0.15, 0.8)); },
  pass(t) { wood(t, 880, 0.09, 0.03); },
  jarFull(t) { wood(t, 240, 0.45, 0.05); wood(t + 0.06, 225, 0.4, 0.05); wood(t + 0.12, 240, 0.32, 0.05); },
  cold(t) { paper(t, 0.2, 0.16); knock(t + 0.12, 132, 0.4); },
  gold(t) { [0, 2, 3, 5].forEach((n, i) => bell(t + i * 0.075, PENTA[n] * 2, 0.17, 0.9)); drum(t, 70, 0.4, 0.3); },
  push(t) { drum(t, 74, 0.55, 0.2); hiss(t, 0.18, 'bandpass', 500, 0.8, 0.16, 1500, 0.02); },
  // one small brass bell, struck twice: heard as the paw starts to fall, before the pull lands
  wave(t) { for (const [d, g] of [[0, 0.26], [0.13, 0.17]]) { hiss(t + d, 0.012, 'bandpass', 3400, 1.5, g * 0.8); bell(t + d, 932, g, 1); osc('sine', 938, t + d, 0.9, env(t + d, g * 0.5, 0.002, 0.8)); } },
  // the bar lifts, the door swings, and there is air on the other side
  win(t) { knock(t, 96, 1); hiss(t + 0.02, 0.03, 'bandpass', 1900, 3, 0.3); knock(t + 0.17, 74, 0.9); hiss(t + 0.22, 0.4, 'bandpass', 210, 5, 0.5, 330, 0.12); hiss(t + 0.4, 0.95, 'lowpass', 320, 0.4, 0.42, 2400, 0.55); hiss(t + 0.6, 0.9, 'bandpass', 900, 0.5, 0.16, 2600, 0.5); },
  lose(t) { drum(t, 58, 0.9, 0.7); [4, 2, 1, 0].forEach((n, i) => wood(t + 0.12 + i * 0.15, PENTA[n] / 2, 0.42, 0.12)); },
  tap(t) { wood(t, 590, 0.36, 0.045); },
};
export function play(name, opts) {
  if (!ac || muted) return;
  if (ac.state !== 'running' && performance.now() - woke > 400) return; // the very first tap still sounds, a hidden tab does not queue up
  const v = VOICE[name]; if (!v) return; const t = ac.currentTime;
  if (GAP[name]) { if (t - (last[name] ?? -9) < GAP[name]) return; last[name] = t; }
  if (name === 'caught') duck();
  v(t + 0.004, opts || NONE);
}
const NONE = {};
