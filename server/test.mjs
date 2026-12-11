// Tests for the leaderboard worker against an in-memory SQLite standing in for D1: npm test
// (Node 22.5+, no install needed). Runs are made like the game makes them: tap times near the
// ideal ones with a person's spread, or exactly on them like a script would.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import W from './worker.js';
import { replay, seedOf, dayNow } from './replay.js';
import { mulberry, spec, rad, sr } from './rules.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const stmt = (sql, a = []) => ({
  bind: (...b) => stmt(sql, b),
  first: async () => { await 0; return db.prepare(sql).get(...a) ?? null; },
  all: async () => { await 0; return { results: db.prepare(sql).all(...a) }; },
  run: async () => { await 0; return { meta: { changes: db.prepare(sql).run(...a).changes } }; },
  x: () => db.prepare(sql).run(...a),
});
const DB = { prepare: s => stmt(s), batch: async l => { await 0; db.exec('BEGIN'); try { l.forEach(s => s.x()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } } };
const env = { DB, LB_OFF: '0', LB_KEY: 'test-key', LB_BLOCK: 'badword' };

let now = Date.now();
Date.now = () => now;
let ip = '1.1.1.1', cc = 'AT';
const call = async (method, path, body) => {
  const r = new Request('http://x' + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': ip } });
  r.cf = { country: cc };   // what Cloudflare adds
  const res = await W.fetch(r, env);
  return { st: res.status, j: await res.json() };
};

// a run: kind, seed, length; sd = spread of the tap times in s (0 = exactly on the ideal time)
let rs = 7;
const noise = sd => { rs = (rs * 16807) % 2147483647; const u = rs / 2147483647; rs = (rs * 16807) % 2147483647; const v = rs / 2147483647; return sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const ideal = (f, rt) => { let a = 0, b = 60; const up = f(1) > f(0); for (let i = 0; i < 60; i++) { const m = (a + b) / 2; (f(m) < rt) === up ? a = m : b = m; } return a; };
function make(kind, seed, len, sd) {
  const rng = mulberry(seed), taps = [];
  for (let n = 0; n < len; n++) {
    const R = spec(n, rng, kind), t = (f) => Math.max(0, ideal(f, R.rt) + noise(sd));
    taps.push(R.type === 'salvo' ? R.at.map((_, i) => t(u => sr(R, i, u))) : t(u => rad(R, u)));
  }
  const r = replay(kind, seed, taps);
  return { taps, s: r.score, dur: r.dur };
}
// hist must always equal what schema.sql would rebuild from scores
const histOk = () => {
  const h = db.prepare("SELECT board, cc, b, n FROM hist WHERE n<>0 ORDER BY board, cc, b").all().map(r => [r.board, r.cc, r.b, r.n].join());
  const want = db.prepare(`SELECT board, '' AS cc, CASE WHEN board LIKE 'd%' THEN score/10 ELSE MIN(score/50,400) END AS bk, COUNT(*) AS n FROM scores GROUP BY board, bk
    UNION ALL SELECT board, cc, CASE WHEN board LIKE 'd%' THEN score/10 ELSE MIN(score/50,400) END AS bk, COUNT(*) FROM scores WHERE cc<>'' GROUP BY board, cc, bk ORDER BY 1, 2, 3`).all().map(r => [r.board, r.cc, r.bk, r.n].join());
  assert.deepEqual(h, want, 'hist out of step with scores');
};
const pid = i => i.toString(16).padStart(32, '0');
const day = dayNow(), SEED = seedOf(day);
let tests = 0;
const t = async (name, fn) => { await fn(); tests++; console.log('ok', name); };

await t('daily: a person\'s run counts once', async () => {
  const r = make('daily', SEED, 10, .006);
  let a = await call('POST', '/post', { p: pid(1), n: 'Ann', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.rank, 1); assert.equal(a.j.s, r.s);
  const r2 = make('daily', SEED, 10, .03);
  a = await call('POST', '/post', { p: pid(1), n: 'Ann', k: 'daily', d: day, taps: r2.taps, s: r2.s });
  assert.equal(a.j.s, r.s, 'second post must not count'); assert.equal(a.j.total, 1);
  histOk();
});

await t('daily: computed taps are refused', async () => {
  const r = make('daily', SEED, 10, 0);
  const a = await call('POST', '/post', { p: pid(2), n: 'Bot', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(a.st, 400); assert.equal(a.j.error, 'run: machine');
});

await t('score mismatch, bad day, bad body', async () => {
  const r = make('daily', SEED, 10, .01);
  assert.equal((await call('POST', '/post', { p: pid(3), n: 'Cid', k: 'daily', d: day, taps: r.taps, s: r.s + 10 })).j.error, 'score mismatch');
  assert.equal((await call('POST', '/post', { p: pid(3), n: 'Cid', k: 'daily', d: day + 5, taps: r.taps, s: r.s })).j.error, 'day');
  for (const b of ['null', '[]', '7', '"x"', '{']) assert.equal((await call('POST', '/post', b)).st, 400, b);
  assert.equal((await call('POST', '/start', 'null')).st, 400);
});

await t('names: scripts with marks pass, blocked words and junk do not', async () => {
  for (const n of ['राहुल', 'Nguyễn', 'สมชาย', 'Zoë 2']) {
    const r = make('daily', SEED, 10, .01);
    const a = await call('POST', '/post', { p: pid(10 + n.length), n: n.normalize('NFD'), k: 'daily', d: day, taps: r.taps, s: r.s });
    assert.equal(a.st, 200, n + ' ' + JSON.stringify(a.j));
  }
  db.exec('DELETE FROM scores'); db.exec('DELETE FROM hist');
  for (const n of ['B a d w o r d', 'xBÄDWORDx', 'a', 'e\u0301\u0301\u0301\u0301x', ' ']) {
    const r = make('daily', SEED, 10, .01);
    assert.equal((await call('POST', '/post', { p: pid(20), n, k: 'daily', d: day, taps: r.taps, s: r.s })).j.error, 'name', n);
  }
});

await t('endless: needs a token, not too fast, not too late, week of the start', async () => {
  const seed = 4242, r = make('endless', seed, 30, .006);
  const base = { p: pid(30), n: 'Eve', k: 'endless', seed, taps: r.taps, s: r.s };
  assert.equal((await call('POST', '/post', base)).j.error, 'token');
  const { j: { tok } } = await call('POST', '/start', { seed });
  assert.equal((await call('POST', '/post', { ...base, tok })).j.error, 'too fast');
  const o = make('endless', seed + 1, 30, .006);   // a token is for one seed only
  assert.equal((await call('POST', '/post', { ...base, seed: seed + 1, taps: o.taps, s: o.s, tok })).j.error, 'token');
  const forged = tok.replace(/^\d+/, String(now - 36e5));
  assert.equal((await call('POST', '/post', { ...base, tok: forged })).j.error, 'token');
  now += r.dur * 1000;
  const a = await call('POST', '/post', { ...base, tok });
  assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.s, r.s); assert.equal(a.j.ws, r.s); assert.equal(a.j.rank, 1);
  now += 7 * 36e5;
  assert.equal((await call('POST', '/post', { ...base, tok })).j.error, 'token');
  histOk();
});

await t('endless: computed taps are refused', async () => {
  const seed = 99, r = make('endless', seed, 40, 0);
  const { j: { tok } } = await call('POST', '/start', { seed });
  now += r.dur * 1000;
  assert.equal((await call('POST', '/post', { p: pid(31), n: 'Bot', k: 'endless', seed, tok, taps: r.taps, s: r.s })).j.error, 'run: machine');
});

await t('endless: posts at the same time keep the best, hist stays right', async () => {
  const runs = [[1, 8], [2, 25], [3, 14]].map(([seed, len]) => ({ seed, ...make('endless', seed, len, .005) }));
  const toks = await Promise.all(runs.map(r => call('POST', '/start', { seed: r.seed })));
  now += 120000;
  cc = 'DE';
  const out = await Promise.all(runs.map((r, i) => call('POST', '/post', { p: pid(40), n: 'Fay', k: 'endless', seed: r.seed, tok: toks[i].j.tok, taps: r.taps, s: r.s })));
  for (const o of out) assert.equal(o.st, 200, JSON.stringify(o.j));
  const best = Math.max(...runs.map(r => r.s));
  assert.equal(db.prepare("SELECT score FROM scores WHERE board='e' AND pid=?").get(pid(40)).score, best);
  histOk();
  // a worse run later: score stays, country follows the latest post
  cc = 'IT';
  const w = { seed: 5, ...make('endless', 5, 3, .005) }, { j: { tok } } = await call('POST', '/start', { seed: 5 });
  now += 60000;
  const a = await call('POST', '/post', { p: pid(40), n: 'Fay', k: 'endless', seed: 5, tok, taps: w.taps, s: w.s });
  assert.equal(a.j.s, best); assert.equal(db.prepare("SELECT cc FROM scores WHERE board='e' AND pid=?").get(pid(40)).cc, 'IT');
  histOk();
  cc = 'AT';
});

await t('ban', async () => {
  db.prepare('INSERT INTO ban (pid) VALUES (?)').run(pid(50));
  const r = make('daily', SEED, 10, .01);
  const a = await call('POST', '/post', { p: pid(50), n: 'Gus', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(a.st, 403); assert.equal(a.j.error, 'banned');
});

await t('top: own rank, country filter, board range', async () => {
  for (let i = 0; i < 130; i++) {
    cc = i % 2 ? 'AT' : 'FR'; now += 1000;
    const r = make('daily', SEED, 10, .004 + i * .0002);
    await call('POST', '/post', { p: pid(100 + i), n: 'P' + i, k: 'daily', d: day, taps: r.taps, s: r.s });
  }
  histOk();
  const all = db.prepare('SELECT pid FROM scores WHERE board=? ORDER BY score DESC, at').all('d' + day).map(r => r.pid);
  for (const k of [0, 30, 80, all.length - 1]) {
    const { j } = await call('GET', `/top?b=d${day}&p=${all[k]}`);
    assert.equal(j.top.length, 50); assert.equal(j.total, all.length);
    if (k < 100) assert.equal(j.me.rank, k + 1); else { assert.equal(j.me.rank, null); assert.ok(j.me.pct >= 1 && j.me.pct <= 100); }
  }
  const at = (await call('GET', `/top?b=d${day}&c=AT`)).j;
  assert.ok(at.top.every(e => e.c === 'AT')); assert.equal(at.cc, 'AT');
  assert.equal((await call('GET', `/top?b=d${day + 9}`)).j.error, 'board');
  assert.equal((await call('GET', `/top?b=w999`)).j.error, 'board');
  assert.equal((await call('GET', `/top?b=e&c=at`)).j.error, 'country');
});

await t('rate limit per IP', async () => {
  const seen = {}; env.RLI = { limit: async ({ key }) => ({ success: (seen[key] = (seen[key] || 0) + 1) <= 3 }) };
  ip = '9.9.9.9';
  const st = [];
  for (let i = 0; i < 5; i++) st.push((await call('GET', '/top?b=e')).st);
  assert.deepEqual(st, [200, 200, 200, 429, 429]);
  delete env.RLI;
});

await t('switched off', async () => {
  env.LB_OFF = '1';
  assert.equal((await call('GET', '/top?b=e')).st, 503);
  assert.equal((await call('GET', '/ping')).j.on, false);
  env.LB_OFF = '0';
});

console.log(tests + ' tests passed');
