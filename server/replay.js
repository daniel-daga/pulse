// Replays a run from its tap times and grades it exactly like the game (rules.js is generated from
// index.html). taps[i]: seconds after shape i started (null = it slipped past, a Miss); for a Salvo
// an array, one entry per shape in it. Returns {score, res, shapes, hits, exact, dur} or an error
// string. hits: taps (not slipped past); exact: taps within EXACT_S of the ideal time (a person
// almost never lands there, a script that computes the times always does); dur: the least real
// time in seconds the run can have taken (tap times plus the pauses between shapes).
import { GR, mulberry, spec, sr, rad } from './rules.js';

export const EPOCH = Date.UTC(2026, 11, 9);   // Daily #1
export function seedOf(day) { const d = new Date(EPOCH + (day - 1) * 864e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
export function dayNow(now = Date.now()) { return Math.floor((now - EPOCH) / 864e5) + 1; }

export const EXACT_S = 2e-4;
const GAP = .9;   // the game waits 560 ms after a tap and 380 ms before the next shape starts
const ok = t => t === null || (typeof t === 'number' && Number.isFinite(t) && t >= 0 && t < 60);
const grade = (R, r) => GR.findIndex(q => Math.abs(r - R.rt) < q[0]);
// the tap time that hits the target exactly (every radius curve is monotonic in t)
function ideal(f, rt) {
  let a = 0, b = 60;
  const up = f(1) > f(0);
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if ((f(m) < rt) === up) a = m; else b = m; }
  return (a + b) / 2;
}

export function replay(kind, seed, taps) {
  if (!Array.isArray(taps)) return 'taps';
  const daily = kind === 'daily';
  if (daily ? taps.length !== 10 : taps.length < 1 || taps.length > 3000) return 'length';
  const rng = mulberry(seed), res = [];
  let score = 0, shapes = 0, hits = 0, exact = 0, dur = GAP * (taps.length - 1);
  const look = (f, rt, t) => { if (t === null) return; hits++; if (Math.abs(t - ideal(f, rt)) < EXACT_S) exact++; };
  for (let n = 0; n < taps.length; n++) {
    if (!daily && res.includes(3)) return 'after miss';
    const R = spec(n, rng, kind), tp = taps[n];
    let g;
    if (R.type === 'salvo') {
      if (!Array.isArray(tp) || tp.length !== R.n || !tp.every(ok)) return 'salvo';
      const sub = tp.map((t, i) => t === null ? 3 : grade(R, sr(R, i, t)));
      tp.forEach((t, i) => look(u => sr(R, i, u), R.rt, t));
      dur += Math.max(0, ...tp.filter(t => t !== null));
      g = sub.filter(q => q === 3).length * 2 > R.n ? 3 : Math.round(sub.reduce((a, b) => a + b, 0) / R.n);
    } else {
      if (!ok(tp)) return 'tap';
      look(u => rad(R, u), R.rt, tp);
      dur += tp || 0;
      g = tp === null ? 3 : grade(R, rad(R, tp));
    }
    res.push(g); score += GR[g][2];
    if (!daily && g < 3) shapes++;
  }
  return { score, res, shapes, hits, exact, dur };
}
