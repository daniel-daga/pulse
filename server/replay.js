// Replays a run from its tap times and grades it exactly like the game (rules.js is generated from
// index.html). taps[i]: seconds after shape i started (null = it slipped past, a Miss); for a Salvo
// an array, one entry per shape in it. Returns {score, res, shapes} or an error string.
import { GR, mulberry, spec, sr, rad } from './rules.js';

export const EPOCH = Date.UTC(2026, 11, 9);   // Daily #1
export function seedOf(day) { const d = new Date(EPOCH + (day - 1) * 864e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
export function dayNow(now = Date.now()) { return Math.floor((now - EPOCH) / 864e5) + 1; }

const ok = t => t === null || (typeof t === 'number' && Number.isFinite(t) && t >= 0 && t < 60);
const grade = (R, r) => GR.findIndex(q => Math.abs(r - R.rt) < q[0]);

export function replay(kind, seed, taps) {
  if (!Array.isArray(taps)) return 'taps';
  const daily = kind === 'daily';
  if (daily ? taps.length !== 10 : taps.length < 1 || taps.length > 3000) return 'length';
  const rng = mulberry(seed), res = [];
  let score = 0, shapes = 0;
  for (let n = 0; n < taps.length; n++) {
    if (!daily && res.includes(3)) return 'after miss';
    const R = spec(n, rng, kind), tp = taps[n];
    let g;
    if (R.type === 'salvo') {
      if (!Array.isArray(tp) || tp.length !== R.n || !tp.every(ok)) return 'salvo';
      const sub = tp.map((t, i) => t === null ? 3 : grade(R, sr(R, i, t)));
      g = sub.filter(q => q === 3).length * 2 > R.n ? 3 : Math.round(sub.reduce((a, b) => a + b, 0) / R.n);
    } else {
      if (!ok(tp)) return 'tap';
      g = tp === null ? 3 : grade(R, rad(R, tp));
    }
    res.push(g); score += GR[g][2];
    if (!daily && g < 3) shapes++;
  }
  return { score, res, shapes };
}
