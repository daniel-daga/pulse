// Replays a run from its tap times and grades it exactly like the game (rules.js is generated from
// index.html). taps[i]: seconds after shape i started (null = it slipped past, a Miss); for a Salvo
// an array, one entry per shape in it. Returns {score, res, shapes, hits, exact, spread, dur} or an
// error string. hits: taps (not slipped past); exact: taps within EXACT_S of the ideal time (a
// person almost never lands there, a script that computes the times always does); spread: how far
// the taps scatter around their own median, in ms (null under SPREAD_N taps; see spreadOf); dur:
// the least real time in seconds the run can have taken (tap times plus the pauses between shapes).
// Endless scores with step() (multiplier and shield, as in the game); a Decoy (type 'no', or index no
// of a Salvo) is a Miss when tapped and a Perfect when it slipped past (null), and has no ideal time.
// m: an Endless run's mutators (bits, see MB in index.html): they change spec() and step(); 0 = none.
// Bit RV is no mutator but the rules version: with it spec() also deals Bounce, Breath and Converge;
// bit RTK likewise: with it a Wobble is a Tick; bit RSR: Salvos grow one shape at a time; bit RBL: a
// wider Perfect window (grd()), slower first Ticks, slower Bounces.
import { GR, MB, RV, RTK, RSR, RBL, grd, mulberry, spec, sr, rad, step } from './rules.js';

export const MUTS = (1 << MB.length) - 1;   // every mutator bit
// plus the rules bits RV (Bounce, Breath, Converge in spec(); every Endless run since 2026-12-12) and
// RTK (Tick instead of Wobble) and RSR (Salvos grow one at a time), both since 2026-12-13, and RBL
// (balance after the playtest of 2026-12-17)
export const mutOk = m => Number.isInteger(m) && m >= 0 && (m & ~(MUTS | RV | RTK | RSR | RBL)) === 0;

export const EPOCH = Date.UTC(2026, 11, 9);   // Daily #1
export function seedOf(day) { const d = new Date(EPOCH + (day - 1) * 864e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
export function dayOf(seed) { return Math.round((Date.UTC(Math.floor(seed / 1e4), Math.floor(seed / 100) % 100 - 1, seed % 100) - EPOCH) / 864e5) + 1; }   // seedOf() backwards
export function dayNow(now = Date.now()) { return Math.floor((now - EPOCH) / 864e5) + 1; }

export const EXACT_S = 2e-4;
export const SPREAD_N = 10;   // spread needs at least this many taps
// Scatter of the tap errors (tap time minus ideal time, s) around their median, in ms: the RMS of
// the deviations after dropping the furthest 20 %, so a few deliberately wild taps don't hide a
// machine-steady rest. For normally scattered taps it is about 0.62 times their standard deviation.
// People scatter 15 ms and more (touch input alone jitters by several ms); a script that adds a
// little noise to computed times stays far below.
export function spreadOf(e) {
  if (e.length < SPREAD_N) return null;
  const s = [...e].sort((a, b) => a - b), h = s.length >> 1, m = s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  const d = e.map(x => Math.abs(x - m)).sort((a, b) => a - b).slice(0, e.length - Math.ceil(e.length * .2));
  return Math.round(Math.sqrt(d.reduce((a, b) => a + b * b, 0) / d.length) * 1e5) / 100;
}
const GAP = .9;   // the game waits 560 ms after a tap and 380 ms before the next shape starts
const ok = t => t === null || (typeof t === 'number' && Number.isFinite(t) && t >= 0 && t < 60);
// the tap time that hits the target exactly (every radius curve is monotonic in t)
function ideal(f, rt) {
  let a = 0, b = 60;
  const up = f(1) > f(0);
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if ((f(m) < rt) === up) a = m; else b = m; }
  return (a + b) / 2;
}

export function replay(kind, seed, taps, m = 0) {
  if (!Array.isArray(taps)) return 'taps';
  const daily = kind === 'daily';
  if (!mutOk(m) || daily && m) return 'mutators';
  if (daily ? taps.length !== 10 : taps.length < 1 || taps.length > 3000) return 'length';
  const rng = mulberry(seed), res = [], P = { s: 0, c: 0, q: 0, sh: 0 }, day = daily ? dayOf(seed) : 0;
  const grade = (R, r) => grd(Math.abs(r - R.rt), kind, m, day);
  let end = false, score = 0, shapes = 0, hits = 0, exact = 0, dur = GAP * (taps.length - 1);
  const err = [];
  const look = (f, rt, t) => { if (t === null) return; hits++; const e = t - ideal(f, rt); err.push(e); if (Math.abs(e) < EXACT_S) exact++; };
  for (let n = 0; n < taps.length; n++) {
    if (end) return 'after miss';
    const R = spec(n, rng, kind, m, day), tp = taps[n];
    let g;
    if (R.type === 'salvo') {
      if (!Array.isArray(tp) || tp.length !== R.n || !tp.every(ok)) return 'salvo';
      const sub = tp.map((t, i) => i === R.no ? (t === null ? 0 : 3) : t === null ? 3 : grade(R, sr(R, i, t)));
      tp.forEach((t, i) => { if (i !== R.no) look(u => sr(R, i, u), R.rt, t); });
      dur += Math.max(0, ...tp.filter(t => t !== null));
      // a Feint (fe: a Decoy, then one real shape) counts as its real shape, a Miss if the Decoy was tapped
      g = R.fe ? (sub[0] === 3 ? 3 : sub[1]) : sub.filter(q => q === 3).length * 2 > R.n ? 3 : Math.round(sub.reduce((a, b) => a + b, 0) / R.n);
    } else {
      if (!ok(tp)) return 'tap';
      dur += tp || 0;
      if (R.type === 'no') g = tp === null ? 0 : 3;
      else { look(u => rad(R, u), R.rt, tp); g = tp === null ? 3 : grade(R, rad(R, tp)); }
    }
    res.push(g);
    if (daily) score += GR[g][2]; else { end = step(P, g, m) === 'end'; score = P.s; }
    if (!daily && g < 3) shapes++;
  }
  return { score, res, shapes, hits, exact, spread: spreadOf(err), dur };
}
