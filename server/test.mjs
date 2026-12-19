// Tests for the leaderboard worker against an in-memory SQLite standing in for D1: npm test
// (Node 22.5+, no install needed). Runs are made like the game makes them: tap times near the
// ideal ones with a person's spread, or exactly on them or a few ms off like a script would.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import W from './worker.js';
import { replay, seedOf, dayOf, dayNow } from './replay.js';
import { mulberry, spec, rad, sr, mbon, grd, RV, RTK, RSR, RBL, DP, DPF, PW } from './rules.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const stmt = (sql, a = []) => ({
  bind: (...b) => stmt(sql, b),
  first: async () => { await 0; return db.prepare(sql).get(...a) ?? null; },
  all: async () => { await 0; return { results: db.prepare(sql).all(...a) }; },
  run: async () => { await 0; return { meta: { changes: db.prepare(sql).run(...a).changes } }; },
  x: () => db.prepare(sql).run(...a),
});
const DB = { prepare: s => stmt(s), batch: async l => { await 0; if (!l.length) throw new Error('D1_ERROR: No SQL statements detected.'); db.exec('BEGIN'); try { const out = l.map(s => ({ meta: { changes: Number(s.x().changes) } })); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
const env = { DB, LB_OFF: '0', LB_KEY: 'test-key', LB_BLOCK: 'badword', TS_SECRET: 'ts-secret', TS_HOSTS: 'daniel-daga.github.io' };
// Cloudflare's Turnstile siteverify: token 'ok' passes (once), 'act' is for another action, 'host…'
// passed on another site, 'down' can't be checked; anything else fails
const usedTs = new Set();
globalThis.fetch = async (url, init) => {
  assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const f = init.body, t = f.get('response');
  assert.equal(f.get('secret'), 'ts-secret'); assert.equal(f.get('remoteip'), null, 'no IP to Cloudflare');
  if (t === 'down') throw new Error('network');
  const ok = t.startsWith('ok') && !usedTs.has(t); usedTs.add(t);
  return new Response(JSON.stringify({ success: ok || t === 'act' || t.startsWith('host'), action: t === 'act' ? 'login' : 'post', hostname: t.startsWith('host') ? 'evil.example' : 'daniel-daga.github.io' }));
};
let tsN = 0;
// /start picks the seed itself (crypto.getRandomValues); tests pin it so their runs stay the same
const startRun = async (seed, m) => {
  const g = crypto.getRandomValues;
  crypto.getRandomValues = a => { a[0] = seed; return a; };
  try { const r = await call('POST', '/start', m === undefined ? undefined : { m }); assert.equal(r.j.seed, seed); return r; } finally { crypto.getRandomValues = g; }
};

let now = Date.now();
Date.now = () => now;
let ip = '1.1.1.1', cc = 'AT';
const call = async (method, path, body) => {
  if (path === '/post' && body && typeof body === 'object' && !('ts' in body)) body = { ...body, ts: 'ok' + ++tsN };   // like the game: a fresh token per post
  const r = new Request('http://x' + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': ip } });
  r.cf = { country: cc };   // what Cloudflare adds
  const res = await W.fetch(r, env);
  return { st: res.status, j: await res.json() };
};

// a run: kind, seed, length; sd = spread of the tap times in s (0 = exactly on the ideal time)
let rs = 7;
const noise = sd => { rs = (rs * 16807) % 2147483647; const u = rs / 2147483647; rs = (rs * 16807) % 2147483647; const v = rs / 2147483647; return sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const ideal = (f, rt) => { let a = 0, b = 60; const up = f(1) > f(0); for (let i = 0; i < 60; i++) { const m = (a + b) / 2; (f(m) < rt) === up ? a = m : b = m; } return a; };
function make(kind, seed, len, sd, m = 0) {
  const rng = mulberry(seed), taps = [];
  for (let n = 0; n < len; n++) {
    const R = spec(n, rng, kind, m, kind === 'daily' ? dayOf(seed) : 0), t = (f) => Math.max(0, ideal(f, R.rt) + noise(sd));
    taps.push(R.type === 'salvo' ? R.at.map((_, i) => i === R.no ? null : t(u => sr(R, i, u))) : R.type === 'no' ? null : t(u => rad(R, u)));   // a Decoy is let through
  }
  const r = replay(kind, seed, taps, m);
  assert.equal(typeof r, 'object', 'test run broken: ' + r);
  return { taps, s: r.score, dur: r.dur };
}
// hist must always equal what schema.sql would rebuild from scores (shown rows only)
const histOk = () => {
  const h = db.prepare("SELECT board, cc, b, n FROM hist WHERE n<>0 ORDER BY board, cc, b").all().map(r => [r.board, r.cc, r.b, r.n].join());
  const want = db.prepare(`SELECT board, '' AS cc, CASE WHEN board LIKE 'd%' THEN score/10 ELSE MIN(score/50,400) END AS bk, COUNT(*) AS n FROM scores WHERE flag=0 GROUP BY board, bk
    UNION ALL SELECT board, cc, CASE WHEN board LIKE 'd%' THEN score/10 ELSE MIN(score/50,400) END AS bk, COUNT(*) FROM scores WHERE cc<>'' AND flag=0 GROUP BY board, cc, bk ORDER BY 1, 2, 3`).all().map(r => [r.board, r.cc, r.bk, r.n].join());
  assert.deepEqual(h, want, 'hist out of step with scores');
};
const pid = i => i.toString(16).padStart(32, '0');
const flagOf = (b, p) => db.prepare('SELECT flag FROM scores WHERE board=? AND pid=?').get(b, p).flag;
// a player's row in the top list: as others see it (no p) and as the player sees it
const seen = async (b, p) => ({ other: (await call('GET', `/top?b=${b}`)).j, own: (await call('POST', '/top', { b, p })).j });
const day = dayNow(), SEED = seedOf(day);
let tests = 0;
const t = async (name, fn) => { await fn(); tests++; console.log('ok', name); };

await t('daily: a person\'s run counts once', async () => {
  const r = make('daily', SEED, 10, .012);
  let a = await call('POST', '/post', { p: pid(1), n: 'Ann', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.rank, 1); assert.equal(a.j.s, r.s);
  const r2 = make('daily', SEED, 10, .03);
  a = await call('POST', '/post', { p: pid(1), n: 'Ann', k: 'daily', d: day, taps: r2.taps, s: r2.s });
  assert.equal(a.j.s, r.s, 'second post must not count'); assert.equal(a.j.total, 1);
  histOk();
});

await t('daily: computed taps are hidden from everyone but their player', async () => {
  // exactly on the ideal times, a fixed 0.5 ms off, or 1.5 ms of noise: all a script's
  const bots = [[2, make('daily', SEED, 10, 0), 1], [3, { ...make('daily', SEED, 10, 0) }, 2], [4, make('daily', SEED, 10, .0015), 2]];
  bots[1][1].taps = bots[1][1].taps.map(x => Array.isArray(x) ? x.map(y => y === null ? y : y + 5e-4) : x === null ? x : x + 5e-4);
  for (const [i, r, f] of bots) {
    const a = await call('POST', '/post', { p: pid(i), n: 'Bot' + i, k: 'daily', d: day, taps: r.taps, s: r.s });
    assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.s, r.s);
    assert.equal(flagOf('d' + day, pid(i)) & f, f, 'flag ' + i);
    const { other, own } = await seen('d' + day, pid(i));
    assert.ok(!other.top.some(e => e.n === 'Bot' + i), 'others must not see it');
    assert.equal(other.total, 1);
    assert.ok(own.top.some(e => e.n === 'Bot' + i && e.me), 'its player sees it');
    assert.equal(own.me.rank, a.j.rank); assert.equal(own.total, 2);
  }
  histOk();
});

await t('score mismatch, bad day, bad body', async () => {
  const r = make('daily', SEED, 10, .012);
  assert.equal((await call('POST', '/post', { p: pid(3), n: 'Cid', k: 'daily', d: day, taps: r.taps, s: r.s + 10 })).j.error, 'score mismatch');
  assert.equal((await call('POST', '/post', { p: pid(3), n: 'Cid', k: 'daily', d: day + 5, taps: r.taps, s: r.s })).j.error, 'day');
  for (const b of ['null', '[]', '7', '"x"', '{']) assert.equal((await call('POST', '/post', b)).st, 400, b);
});

await t('turnstile: every post needs a fresh token', async () => {
  const r = make('daily', SEED, 10, .012), b = { p: pid(5), n: 'Tom', k: 'daily', d: day, taps: r.taps, s: r.s };
  for (const ts of [undefined, '', 'nope', 'act', 'host-1', 'x'.repeat(3000)]) {   // host-1: passed on another site
    const a = await call('POST', '/post', { ...b, ts });
    assert.equal(a.st, 403, String(ts)); assert.equal(a.j.error, 'human');
  }
  assert.equal((await call('POST', '/post', { ...b, ts: 'down' })).j.error, 'server');
  assert.equal(db.prepare('SELECT 1 FROM scores WHERE pid=?').get(pid(5)), undefined);
  assert.equal((await call('POST', '/post', { ...b, ts: 'ok-once' })).st, 200);
  const again = await call('POST', '/post', { ...b, p: pid(6), ts: 'ok-once' });   // a token works once
  assert.equal(again.st, 403); assert.equal(again.j.error, 'human');
  const h = env.TS_HOSTS; env.TS_HOSTS = '';   // empty: any host (local tests with the dummy keys)
  assert.equal((await call('POST', '/post', { ...b, p: pid(7), ts: 'host-2' })).st, 200);
  env.TS_HOSTS = h;
  histOk();
});

await t('errors are logged: where and the message, no player id or name', async () => {
  const logs = [], ce = console.error; console.error = m => logs.push(String(m));
  try {
    const r = make('daily', SEED, 10, .012), b = { p: pid(8), n: 'Una', k: 'daily', d: day, taps: r.taps, s: r.s };
    assert.equal((await call('POST', '/post', { ...b, ts: 'down' })).st, 500);
    const db0 = env.DB; env.DB = { prepare: () => { throw new Error('D1 broke'); } };
    assert.equal((await call('POST', '/post', { ...b, ts: 'ok-log' })).st, 500);
    let done; await W.scheduled({}, env, { waitUntil: p => { done = p; } });
    await assert.rejects(done, /D1 broke/, 'a failed sweep still fails');
    env.DB = db0;
    const all = logs.map(l => JSON.parse(l));
    assert.deepEqual(all.map(l => l.where), ['turnstile siteverify', 'POST /post', 'cron sweep']);
    assert.equal(all[1].error, 'D1 broke');
    assert.ok(!logs.join().includes(pid(8)) && !logs.join().includes('Una'), 'no player id or name in logs');
  } finally { console.error = ce; }
});

await t('names: scripts with marks pass, blocked words and junk do not', async () => {
  for (const n of ['राहुल', 'Nguyễn', 'สมชาย', 'Zoë 2']) {
    const r = make('daily', SEED, 10, .012);
    const a = await call('POST', '/post', { p: pid(10 + n.length), n: n.normalize('NFD'), k: 'daily', d: day, taps: r.taps, s: r.s });
    assert.equal(a.st, 200, n + ' ' + JSON.stringify(a.j));
  }
  db.exec('DELETE FROM scores'); db.exec('DELETE FROM hist');
  for (const n of ['B a d w o r d', 'xBÄDWORDx', 'a', 'e\u0301\u0301\u0301\u0301x', ' ']) {
    const r = make('daily', SEED, 10, .012);
    assert.equal((await call('POST', '/post', { p: pid(20), n, k: 'daily', d: day, taps: r.taps, s: r.s })).j.error, 'name', n);
  }
});

await t('endless: needs a token, not too fast, not too late, week of the start', async () => {
  const seed = 4242, r = make('endless', seed, 30, .01);
  const base = { p: pid(30), n: 'Eve', k: 'endless', seed, taps: r.taps, s: r.s };
  assert.equal((await call('POST', '/post', base)).j.error, 'token');
  const { j: { tok } } = await startRun(seed);
  const fast = await call('POST', '/post', { ...base, p: pid(32), tok });   // too fast: stored, hidden
  assert.equal(fast.st, 200); assert.equal(flagOf('e', pid(32)), 4); assert.equal(fast.j.total, 1);
  const o = make('endless', seed + 1, 30, .01);   // a token is for one seed only
  assert.equal((await call('POST', '/post', { ...base, seed: seed + 1, taps: o.taps, s: o.s, tok })).j.error, 'token');
  const forged = tok.replace(/^\d+/, String(now - 36e5));
  assert.equal((await call('POST', '/post', { ...base, tok: forged })).j.error, 'token');
  now += r.dur * 1000;
  const a = await call('POST', '/post', { ...base, tok });
  assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.s, r.s); assert.equal(a.j.ws, r.s); assert.equal(a.j.rank, 1);
  assert.equal(flagOf('e', pid(30)), 0);
  now += 7 * 36e5;
  assert.equal((await call('POST', '/post', { ...base, tok })).j.error, 'token');
  histOk();
});

await t('endless: computed taps are hidden, a better clean run shows again', async () => {
  const seed = 99, r = make('endless', seed, 40, .001);
  const { j: { tok } } = await startRun(seed);
  now += r.dur * 1000;
  const a = await call('POST', '/post', { p: pid(31), n: 'Bot', k: 'endless', seed, tok, taps: r.taps, s: r.s });
  assert.equal(a.st, 200); assert.equal(flagOf('e', pid(31)), 2); assert.ok(db.prepare('SELECT spread FROM scores WHERE board=? AND pid=?').get('e', pid(31)).spread < 2);
  const { other, own } = await seen('e', pid(31));
  assert.ok(!other.top.some(e => e.n === 'Bot')); assert.equal(own.me.rank, a.j.rank); assert.ok(own.top.find(e => e.me).s === r.s);
  histOk();
  const h = make('endless', 7, 45, .01), { j: { tok: t2 } } = await startRun(7);
  assert.ok(h.s > r.s);
  now += h.dur * 1000;
  await call('POST', '/post', { p: pid(31), n: 'Bot', k: 'endless', seed: 7, tok: t2, taps: h.taps, s: h.s });
  assert.equal(flagOf('e', pid(31)), 0); assert.ok((await seen('e', pid(31))).other.top.some(e => e.n === 'Bot'));
  histOk();
});

await t('endless: posts at the same time keep the best, hist stays right', async () => {
  const runs = [[1, 8], [2, 25], [3, 14]].map(([seed, len]) => ({ seed, ...make('endless', seed, len, .01) }));
  const toks = [];
  for (const r of runs) toks.push(await startRun(r.seed));   // one at a time: startRun pins the seed globally
  now += 120000;
  cc = 'DE';
  const out = await Promise.all(runs.map((r, i) => call('POST', '/post', { p: pid(40), n: 'Fay', k: 'endless', seed: r.seed, tok: toks[i].j.tok, taps: r.taps, s: r.s })));
  for (const o of out) assert.equal(o.st, 200, JSON.stringify(o.j));
  const best = Math.max(...runs.map(r => r.s));
  assert.equal(db.prepare("SELECT score FROM scores WHERE board='e' AND pid=?").get(pid(40)).score, best);
  histOk();
  // a worse run later: score stays, country follows the latest post
  cc = 'IT';
  const w = { seed: 5, ...make('endless', 5, 3, .01) }, { j: { tok } } = await startRun(5);
  now += 60000;
  const a = await call('POST', '/post', { p: pid(40), n: 'Fay', k: 'endless', seed: 5, tok, taps: w.taps, s: w.s });
  assert.equal(a.j.s, best); assert.equal(db.prepare("SELECT cc FROM scores WHERE board='e' AND pid=?").get(pid(40)).cc, 'IT');
  histOk();
  cc = 'AT';
});

await t('ban: posts are taken, but hidden', async () => {
  db.prepare('INSERT INTO ban (pid) VALUES (?)').run(pid(50));
  const r = make('daily', SEED, 10, .012);
  const a = await call('POST', '/post', { p: pid(50), n: 'Gus', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(a.st, 200); assert.equal(flagOf('d' + day, pid(50)), 8);
  assert.ok(!(await seen('d' + day, pid(50))).other.top.some(e => e.n === 'Gus'));
  histOk();
});

await t('top: own rank, country filter, board range', async () => {
  for (let i = 0; i < 130; i++) {
    cc = i % 2 ? 'AT' : 'FR'; now += 1000;
    const r = make('daily', SEED, 10, .01 + i * .0002);
    await call('POST', '/post', { p: pid(100 + i), n: 'P' + i, k: 'daily', d: day, taps: r.taps, s: r.s });
  }
  histOk();
  const all = db.prepare('SELECT pid FROM scores WHERE board=? AND flag=0 ORDER BY score DESC, at').all('d' + day).map(r => r.pid);
  assert.ok(all.length > 120, 'people must not be taken for scripts: ' + all.length);
  for (const k of [0, 30, 80, all.length - 1]) {
    const { j } = await call('POST', '/top', { b: 'd' + day, p: all[k] });
    assert.equal(j.top.length, 50); assert.equal(j.total, all.length);
    if (k < 100) assert.equal(j.me.rank, k + 1); else { assert.equal(j.me.rank, null); assert.ok(j.me.pct >= 1 && j.me.pct <= 100); }
  }
  // the player id only counts in a POST body, never in a URL
  const viaUrl = (await call('GET', `/top?b=d${day}&p=${all[30]}`)).j;
  assert.equal(viaUrl.me, null); assert.ok(!viaUrl.top.some(e => e.me));
  const atP = db.prepare("SELECT pid FROM scores WHERE board=? AND cc='AT' AND flag=0 LIMIT 1").get('d' + day).pid;
  const own = (await call('POST', '/top', { b: 'd' + day, c: 'AT', p: atP })).j;
  assert.ok(own.top.every(e => e.c === 'AT')); assert.ok(own.me);
  for (const bad of ['null', '[]', '{', JSON.stringify({ b: 'd' + day, p: 'x'.repeat(2000) })]) assert.ok([400, 413].includes((await call('POST', '/top', bad)).st), bad.slice(0, 20));
  assert.equal((await call('POST', '/top', { b: 'zz', p: all[0] })).j.error, 'board');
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

await t('rate limit for posts per IP, daily budget', async () => {
  const seen = {}; env.RLP = { limit: async ({ key }) => ({ success: (seen[key] = (seen[key] || 0) + 1) <= 2 }) };
  ip = '8.8.8.8';
  const r = make('daily', SEED, 10, .012), st = [];
  for (let i = 0; i < 3; i++) st.push((await call('POST', '/post', { p: pid(300 + i), n: 'Hal', k: 'daily', d: day, taps: r.taps, s: r.s })).st);
  assert.deepEqual(st, [200, 200, 429]);
  delete env.RLP; ip = '1.1.1.1';
  env.LB_WRITES = String(db.prepare('SELECT n FROM budget WHERE day=?').get(Math.floor(now / 864e5)).n + 10);   // room for one Daily post (W_DAILY)
  assert.equal((await call('POST', '/post', { p: pid(310), n: 'Ida', k: 'daily', d: day, taps: r.taps, s: r.s })).st, 200);
  const b = await call('POST', '/post', { p: pid(311), n: 'Jo', k: 'daily', d: day, taps: r.taps, s: r.s });
  assert.equal(b.st, 503); assert.equal(b.j.error, 'busy');
  assert.equal(db.prepare('SELECT 1 FROM scores WHERE pid=?').get(pid(311)), undefined);
  now += 864e5;   // a new UTC day: a new budget
  const r2 = make('daily', seedOf(day + 1), 10, .012);
  assert.equal((await call('POST', '/post', { p: pid(311), n: 'Jo', k: 'daily', d: day + 1, taps: r2.taps, s: r2.s })).st, 200);
  delete env.LB_WRITES; now -= 864e5;
  histOk();
});

await t('forget: a player deletes all their rows, hist follows', async () => {
  const p = pid(400), r = make('daily', SEED, 10, .008);   // clean enough for the top 50 of this board
  assert.equal((await call('POST', '/post', { p, n: 'Del', k: 'daily', d: day, taps: r.taps, s: r.s })).st, 200);
  const seed = 4242, e = make('endless', seed, 15, .012), { j: { tok } } = await startRun(seed);
  now += e.dur * 1000;
  assert.equal((await call('POST', '/post', { p, n: 'Del', k: 'endless', seed, tok, taps: e.taps, s: e.s })).st, 200);
  now -= e.dur * 1000;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE pid=?').get(p).n, 3);
  assert.ok((await call('GET', `/top?b=d${day}`)).j.top.some(x => x.n === 'Del'));
  const f = await call('POST', '/forget', { p });
  assert.equal(f.st, 200); assert.equal(f.j.gone, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE pid=?').get(p).n, 0);
  assert.ok(!(await call('GET', `/top?b=d${day}`)).j.top.some(x => x.n === 'Del'), 'cached top list busted');
  histOk();
  assert.equal((await call('POST', '/forget', { p })).j.gone, 0);
  assert.equal((await call('POST', '/forget', { p: 'nope' })).st, 400);
});

await t('retention: old Daily and weekly boards go, all time stays', async () => {
  const t0 = now; now = Date.UTC(2026, 11, 9) + (day + 90) * 864e5 + 3600e3;   // Daily #day+91: #day+1 is 90 days old
  const old = 'd' + (day + 1), wk = 'w' + (Math.floor((now - Date.UTC(2026, 11, 7)) / 6048e5) + 1 - 13);
  const ins = db.prepare("INSERT INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?,?,'Old','AT',100,0,'',0)");
  ins.run(old, pid(500)); ins.run(wk, pid(500)); ins.run('e', pid(500));
  db.prepare("INSERT INTO hist (board,cc,b,n) VALUES (?, '', 10, 1), (?, 'AT', 10, 1), (?, '', 2, 1), (?, 'AT', 2, 1)").run(old, old, wk, wk);
  db.prepare("INSERT INTO hist (board,cc,b,n) VALUES ('e','',2,1),('e','AT',2,1) ON CONFLICT(board,cc,b) DO UPDATE SET n=n+1").run();
  histOk();
  await W.sweep(env, now);
  now = t0;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE pid=?').get(pid(500)).n, 1, 'only the all-time row is left');
  assert.equal(db.prepare('SELECT board FROM scores WHERE pid=?').get(pid(500)).board, 'e');
  histOk();
  await call('POST', '/forget', { p: pid(500) });
  histOk();
});

await t('retention: nothing old enough yet (first days) is no error', async () => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM scores').get().n;
  await W.sweep(env, now);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores').get().n, n);
  histOk();
});

await t('start: the server picks the seed, a seed in the body is ignored', async () => {
  const a = await call('POST', '/start', { seed: 5 }), b = await call('POST', '/start', 'null');
  for (const r of [a, b]) { assert.equal(r.st, 200); assert.ok(Number.isInteger(r.j.seed) && r.j.seed >= 1 && r.j.seed <= 0xffffffff); }
  assert.notEqual(a.j.seed, b.j.seed);
  const r = make('endless', 5, 10, .01);   // the seed the game asked for: its token is not for it
  now += r.dur * 1000;
  assert.equal((await call('POST', '/post', { p: pid(600), n: 'Kim', k: 'endless', seed: 5, tok: a.j.tok, taps: r.taps, s: r.s })).j.error, 'token');
  now -= r.dur * 1000;
});

await t('write budget: sweep deletes only what fits, the rest on the next day; forget is charged', async () => {
  const t0 = now; now = Date.UTC(2026, 11, 9) + (day + 90) * 864e5 + 3600e3;
  const d = Math.floor(now / 864e5), old = 'd' + (day + 1), used = () => db.prepare('SELECT n FROM budget WHERE day=?').get(d)?.n || 0;
  const ins = db.prepare("INSERT INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?,?,'Old','',100,0,'',0)");
  for (let i = 0; i < 3; i++) ins.run(old, pid(700 + i));
  db.prepare("INSERT INTO hist (board,cc,b,n) VALUES (?, '', 10, 3)").run(old);
  histOk();
  env.LB_WRITES = String(used() + 5 * 102);   // room for 2 rows (W_ROW 5, 100 rows kept back)
  const u0 = used();
  await W.sweep(env, now);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=?').get(old).n, 1, 'two of three deleted');
  assert.equal(used() - u0, 10, 'charged 2 rows');
  assert.ok(db.prepare('SELECT 1 FROM hist WHERE board=?').get(old), 'hist stays while rows are left');
  delete env.LB_WRITES; now += 864e5;
  await W.sweep(env, now);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=?').get(old).n, 0);
  assert.equal(db.prepare('SELECT 1 FROM hist WHERE board=?').get(old), undefined, 'hist goes with the last row');
  histOk();
  now = t0;
  const p = pid(710), r = make('daily', SEED, 10, .012), dd = Math.floor(now / 864e5);
  assert.equal((await call('POST', '/post', { p, n: 'Lou', k: 'daily', d: day, taps: r.taps, s: r.s })).st, 200);
  const u1 = db.prepare('SELECT n FROM budget WHERE day=?').get(dd).n;
  env.LB_WRITES = String(u1);   // budget full: posts are refused, forget still runs and is charged
  assert.equal((await call('POST', '/post', { p: pid(711), n: 'Max', k: 'daily', d: day, taps: r.taps, s: r.s })).j.error, 'busy');
  assert.equal((await call('POST', '/forget', { p })).j.gone, 1);
  assert.equal(db.prepare('SELECT n FROM budget WHERE day=?').get(dd).n, u1 + 9);
  delete env.LB_WRITES;
  histOk();
});

await t('endless rules: Decoy, Lock, multiplier and shield replay like the game', async () => {
  // a seed whose run has a Decoy, a Lock and a Salvo with a Decoy in its first 40 shapes
  let seed = 0, sp = null;
  for (let s = 1; s < 500 && !sp; s++) {
    const rng = mulberry(s), l = Array.from({ length: 40 }, (_, n) => spec(n, rng, 'endless'));
    if (l.some(R => R.type === 'no') && l.some(R => R.type === 'lock') && l.some(R => R.no > 0)) { seed = s; sp = l; }
  }
  assert.ok(sp, 'no seed with all three');
  const r = make('endless', seed, 40, 0);   // exactly on time, Decoys let through: 40 Perfects
  const q = replay('endless', seed, r.taps);
  assert.deepEqual(q.res, Array(40).fill(0));
  // x1 for the first 5, x2 for the next 5, x3, then x4 from shape 16 on
  assert.equal(q.score, 100 * (5 + 10 + 15 + 4 * 25));
  // tapping a Decoy is a Miss (Decoys come from shape 11 on, so a clean run has a shield by then)
  const iNo = sp.findIndex(R => R.type === 'no'), tapped = r.taps.slice(0, iNo + 1); tapped[iNo] = 0.5;
  const m = replay('endless', seed, tapped);
  assert.equal(m.res[iNo], 3);
  // a Miss after 10 Perfects breaks the shield and the run goes on, with the multiplier back at x1
  const sh = r.taps.slice(0, 12); sh[10] = sp[10].type === 'salvo' ? sh[10].map(() => null) : sp[10].type === 'no' ? 0.3 : null;
  const k = replay('endless', seed, sh);
  assert.equal(typeof k, 'object', String(k)); assert.equal(k.res[10], 3);
  assert.equal(k.score, 100 * (5 + 10) + 100 * 1);
  // a Lock is graded like any shape: on time Perfect, 0.3 s late a Miss
  const iL = sp.findIndex(R => R.type === 'lock'), lt = r.taps.slice(0, iL + 1); lt[iL] += .3;
  assert.equal(replay('endless', seed, lt).res[iL], 3);
});

await t('rules bit: Bounce and Breath replay like the game; without it nothing changes', async () => {
  // without RV the shapes are those of before (old seeds, tokens and challenges); with it the new types come
  const a = mulberry(5), b = mulberry(5);
  for (let n = 0; n < 9; n++) assert.deepEqual(spec(n, a, 'endless', RV), spec(n, b, 'endless'));   // level 1: none yet
  let seed = 0, sp = null;
  for (let s = 1; s < 2000 && !sp; s++) {
    const rng = mulberry(s), l = Array.from({ length: 30 }, (_, n) => spec(n, rng, 'endless', RV));
    if (['bnc', 'br'].every(k => l.some(R => R.type === k))) { seed = s; sp = l; }
  }
  assert.ok(sp, 'no seed with all of them');
  assert.ok(!Array.from({ length: 200 }, (_, n) => spec(n, mulberry(seed), 'endless')).some(R => ['bnc', 'br'].includes(R.type)));
  // Converge is gone (owner, Lab 12-18): no seed deals it, with or without the bit
  for (let s = 1; s < 300; s++) { const rng = mulberry(s); assert.ok(!Array.from({ length: 60 }, (_, n) => spec(n, rng, 'endless', RV | RTK | RSR | RBL)).some(R => R.type === 'cv' || R.cv)); }
  // the new curves keep falling (the replay's ideal() bisects), Breath too
  for (const R of sp) if (['bnc', 'br'].includes(R.type)) for (let t = 0; t < 4; t += .005) assert.ok(rad(R, t + .005) < rad(R, t), R.type + ' not falling');
  const r = make('endless', seed, 30, 0, RV), q = replay('endless', seed, r.taps, RV);
  assert.deepEqual(q.res, Array(30).fill(0));
  assert.equal(typeof replay('endless', seed, r.taps), 'string', 'played without the bit it is another run');
  // Bounce: a tap the moment it first crosses the target is a Miss, only the way back counts
  const iB = sp.findIndex(R => R.type === 'bnc'), B = sp[iB], bt = r.taps.slice(0, iB + 1);
  bt[iB] = (B.r0 - 2 * B.d - B.rt) / B.v;   // its outline is on the target here, on the way in
  assert.equal(replay('endless', seed, bt, RV).res[iB], 3);
  // Breath: graded against the target as it is at the tap: tapping when the shape is at rt is off
  const iR = sp.findIndex(R => R.type === 'br'), Br = sp[iR], rr = r.taps.slice(0, iR + 1);
  const at = (Br.r0 - Br.rt) / Br.v, off = Math.abs(rad(Br, at) - Br.rt);
  rr[iR] = at;
  assert.equal(replay('endless', seed, rr, RV).res[iR], [.008, .02, .04, 9].findIndex(w => off < w));
});

await t('rules bit RTK: a Wobble is a Tick, landing on its 4th jump; without it nothing changes', async () => {
  const seed = 4242, ra = mulberry(seed), l = Array.from({ length: 40 }, (_, n) => spec(n, ra, 'endless', RV)), w = l.findIndex(R => R.type === 'wob');
  assert.ok(w >= 0, 'no Wobble in the seed');
  const rb = mulberry(seed), lb = Array.from({ length: 40 }, (_, n) => spec(n, rb, 'endless', RV | RTK));
  // same shapes in the same order (RTK takes no draw of the RNG), only the Wobbles turn into Ticks
  lb.forEach((R, n) => { if (l[n].type === 'wob') { assert.equal(R.type, 'tick'); assert.equal(R.rt, l[n].rt); } else assert.deepEqual(R, l[n]); });
  assert.ok(l[w].w, 'without RTK the old Wobble');
  // graded like a plain shape that arrives on the 4th tick
  const K = lb[w];
  assert.ok(K.P >= .32 && K.P <= .5 && K.N === 4);
  assert.ok(Math.abs(rad(K, K.N * K.P) - K.rt) < 1e-12);
  for (let t = 0; t < 4; t += .005) assert.ok(rad(K, t + .005) < rad(K, t), 'Tick not falling');
  const r = make('endless', seed, w + 1, 0, RV | RTK);
  assert.deepEqual(replay('endless', seed, r.taps, RV | RTK).res, Array(w + 1).fill(0));
  // Daily: Tick from #5 on; #4 keeps the Wobble it was published with
  const r5 = mulberry(20261213), r6 = mulberry(20261213), d5 = Array.from({ length: 10 }, (_, n) => spec(n, r5, 'daily', 0, 4)), d6 = Array.from({ length: 10 }, (_, n) => spec(n, r6, 'daily', 0, 5));
  assert.ok(d5.every(R => R.type !== 'tick') && d6.every(R => R.type !== 'wob'));
  d5.forEach((R, n) => { if (R.type !== 'wob') assert.deepEqual(R, d6[n]); });
});

await t('rules bit RSR: Salvos grow one shape at a time, and the replay agrees', async () => {
  const sizes = (seed, m) => { const rng = mulberry(seed); return Array.from({ length: 80 }, (_, n) => spec(n, rng, 'endless', m)).filter(R => R.type === 'salvo' && !R.fe).map(R => R.n); };
  for (let s = 1; s <= 300; s++) {
    let big = 1;
    for (const n of sizes(s, RV | RTK | RSR)) { assert.ok(n >= 2 && n <= Math.min(6, big + 1), 'seed ' + s + ': ' + n + ' after ' + big); big = Math.max(big, n); }
  }
  assert.ok(sizes(1, RV | RTK).every(n => n >= 3), 'without the bit as before');
  const r = make('endless', 1, 40, 0, RV | RTK | RSR);
  assert.deepEqual(replay('endless', 1, r.taps, RV | RTK | RSR).res, Array(40).fill(0));
});

await t('rules bit RBL: wider Perfect, slow first Ticks, slower Bounces; same shapes, and the replay agrees', async () => {
  const M0 = RV | RTK | RSR, M1 = M0 | RBL, e = (.008 + PW) / 2;
  // Perfect window: Endless with the bit, Dailies from #DPF, unscored runs; the other grades as before
  assert.equal(grd(e, 'endless', M0, 0), 1); assert.equal(grd(e, 'endless', M1, 0), 0);
  assert.equal(grd(e, 'daily', 0, DPF - 1), 1); assert.equal(grd(e, 'daily', 0, DPF), 0); assert.equal(grd(e, 'prac', 0, 0), 0);
  for (const q of [.015, .03, .05]) assert.equal(grd(q, 'endless', M1, 0), grd(q, 'endless', M0, 0));
  let ticks = 0, bnc = 0;
  for (let s = 1; s <= 200; s++) {
    const a = mulberry(s), b = mulberry(s), la = Array.from({ length: 60 }, (_, n) => spec(n, a, 'endless', M0)), lb = Array.from({ length: 60 }, (_, n) => spec(n, b, 'endless', M1));
    // RBL takes no draw of the RNG: the same kinds of shape in the same order
    la.forEach((R, n) => { assert.equal(lb[n].type, R.type, 'seed ' + s + ' shape ' + n); assert.equal(lb[n].rt, R.rt); });
    const P = lb.filter(R => R.type === 'tick').map(R => R.P);
    P.forEach((p, i) => { assert.ok(p >= Math.max(.32, .56 - .05 * i) - 1e-12, 'tick ' + i + ' too fast'); assert.ok(Math.abs(rad(lb.find(R => R.P === p), 4 * p) - lb.find(R => R.P === p).rt) < 1e-12); });
    ticks += P.length;
    const B = lb.filter(R => R.type === 'bnc');
    B.forEach((R, i) => {
      assert.equal(!!R.ex, i === 0, 'only the first Bounce explains itself'); assert.ok(R.vb < R.v);
      for (let t = 0; t < 6; t += .004) assert.ok(rad(R, t + .004) < rad(R, t), 'Bounce not falling');
      const first = (R.r0 - R.rt - 2 * R.d) / R.v;   // drawn on the target on its way in: still a Miss
      assert.equal(grd(Math.abs(rad(R, first) - R.rt), 'endless', M1, 0), 3);
    });
    bnc += B.length;
  }
  assert.ok(ticks > 50 && bnc > 50, 'too few Ticks or Bounces to test');
  for (const seed of [3, 17, 99]) { const r = make('endless', seed, 50, 0, M1); assert.deepEqual(replay('endless', seed, r.taps, M1).res, Array(50).fill(0)); }
  // a Daily from #DPF: taps .0095 off the target count as Perfect, the day before as Great
  for (const d of [DPF - 1, DPF]) {
    const seed = seedOf(d), rng = mulberry(seed), taps = [];
    for (let n = 0; n < 10; n++) {
      const R = spec(n, rng, 'daily', 0, d), off = f => ideal(u => f(u) - (f(1) > f(0) ? -1 : 1) * e, R.rt);
      taps.push(R.type === 'salvo' ? R.at.map((_, i) => i === R.no ? null : off(u => sr(R, i, u))) : R.type === 'no' ? null : off(u => rad(R, u)));
    }
    const r = replay('daily', seed, taps);
    assert.equal(r.res.filter(g => g === (d >= DPF ? 0 : 1)).length >= 7, true, 'day ' + d + ': ' + r.res);
  }
});

await t('Breath: the target grows once to meet the shape, and the replay agrees', async () => {
  const M = RV | RTK | RSR;
  let seed = 0, l = null;
  for (let s = 1; s < 2000 && !l; s++) { const rng = mulberry(s), x = Array.from({ length: 30 }, (_, n) => spec(n, rng, 'endless', M)); if (x.some(R => R.type === 'br')) { seed = s; l = x; } }
  assert.ok(l, 'no seed with a Breath');
  const i = l.findIndex(R => R.type === 'br'), B = l[i];
  assert.ok(B.g > 0 && B.A === .5 && B.w === undefined);
  // the shape meets the full-size target after g s: graded radius rt there, still falling all the way
  assert.ok(Math.abs(rad(B, B.g) - B.rt) < 1e-12);
  for (let t = 0; t < 4; t += .005) assert.ok(rad(B, t + .005) < rad(B, t), 'Breath not falling');
  const r = make('endless', seed, 30, 0, M);
  assert.deepEqual(replay('endless', seed, r.taps, M).res, Array(30).fill(0));
});

await t('daily passages: from #DP ten composed passages, teach then test, replayed like the game', async () => {
  const kinds = new Set();
  for (let d = DP; d < DP + 500; d++) {
    const seed = seedOf(d), rng = mulberry(seed), Rs = Array.from({ length: 10 }, (_, n) => spec(n, rng, 'daily', 0, d)), p = rng.pl;
    assert.equal(p.length, 10, 'day ' + d);
    // acts in order: plain warm-up, the movements alone, the operator on a plain shape, rows of it
    const at = k => p.findIndex(e => e[0] === k), op = p.find(e => e[0] === 'op')[1], rows = p.map((e, i) => e[0] === op && Array.isArray(e[1]) ? i : -1).filter(i => i >= 0);
    assert.ok(at('in') === 0 && p.filter(e => e[0] === 'in').length <= 3, 'warm-up ' + d);
    assert.ok(rows.length >= 3 && rows[0] > at('op'), 'twist after its operator ' + d);
    // every movement but Lock (too easy alone, owner Lab 12-18) is taught alone first; Lock never alone
    for (const i of rows) for (const mv of p[i][1]) if (mv !== 'lock') assert.ok(p.findIndex(e => e.length === 1 && e[0] === mv) < at('op'), mv + ' taught first, day ' + d);
    assert.ok(!p.some(e => e.length === 1 && (e[0] === 'lock' || e[0] === 'cv')), 'no Lock or Converge alone, day ' + d);
    // only what the owner approved in the Lab (12-18): Salvo on Reverse, Decoy on Tick, Blind on Bounce and
    // Lock as single shapes, Scatter on Reverse+Lock, Reverse+Breath, Tick+Lock or Bounce alone
    const OKR = { salvo: ['out'], no: ['tick'], ghost: ['bnc', 'lock'], sp: ['lock+out', 'br+out', 'lock+tick', 'out', 'lock', 'br', 'tick', 'bnc'] };
    for (const i of rows) { const k = [...p[i][1]].sort().join('+'); assert.ok(OKR[op].includes(k), op + ' with ' + k + ', day ' + d); if (op === 'ghost') assert.equal(p[i][1].length, 1); }
    for (const R of Rs) if (R.gh || R.type === 'ghost') assert.ok(R.type !== 'salvo', 'no Blind row, day ' + d);
    kinds.add(op + ':' + p[rows.at(-1)][1].join('+'));
    for (const R of Rs) {
      if (!R.ms) continue;
      // every member's graded radius crosses the target once, and they meet it in order, at least .28 s apart
      const t = R.ms.map((_, i) => ideal(u => sr(R, i, u), R.rt));
      for (let i = 0; i < R.n; i++) {
        const f = u => sr(R, i, u), up = R.ms[i].type === 'out';
        for (let u = 0; u < t[i] + 1; u += .01) assert.ok(up ? f(u + .01) > f(u) : f(u + .01) < f(u), 'monotonic, day ' + d);
        if (i) assert.ok(t[i] - t[i - 1] > .28, 'order, day ' + d + ': ' + (t[i] - t[i - 1]));
      }
      assert.ok(Math.min(...R.at) >= 0);
    }
    // a perfect run scores 1000, every passage one square
    const r = make('daily', seed, 10, 0), q = replay('daily', seed, r.taps);
    assert.equal(q.score, 1000, 'day ' + d); assert.deepEqual(q.res, Array(10).fill(0));
  }
  assert.ok(kinds.size >= 10, 'variety: ' + kinds.size);
  // before DP the Daily stays as it was: no passages
  const g = mulberry(seedOf(DP - 1));
  for (let n = 0; n < 10; n++) assert.ok(!spec(n, g, 'daily', 0, DP - 1).ms);
});

await t('mutators: change the run, add their bonus, and are signed into the token', async () => {
  // without mutators nothing changes: m = 0 and no m give the same shapes as before
  const a = mulberry(77), b = mulberry(77);
  for (let n = 0; n < 60; n++) assert.deepEqual(spec(n, a, 'endless', 0), spec(n, b, 'endless'));
  assert.equal(mbon(0), 100); assert.equal(mbon(15), 220);
  // Fast: 20 % faster; Decoys: they come from shape 5 on
  const f = spec(0, mulberry(3), 'endless', 2), n0 = spec(0, mulberry(3), 'endless', 0);
  assert.ok(Math.abs(f.v - n0.v * 1.2) < 1e-12);
  let early = 0;
  for (let s = 1; s < 200; s++) { const r = mulberry(s); for (let n = 0; n < 10; n++) if (spec(n, r, 'endless', 4).type === 'no') early++; }
  assert.ok(early > 50, 'Decoys in level 1: ' + early);
  // the bonus: a clean 12-shape run with Blind (+50 %) scores 1.5 times as much, every score whole
  const seed = 31, r0 = make('endless', seed, 12, 0), r1 = make('endless', seed, 12, 0, 1);
  assert.equal(r1.s, r0.s * 1.5);
  // No shield: 10 Perfects fill no shield, so the Miss on shape 11 ends the run
  const ns = r0.taps.slice(0, 12);
  const R10 = (() => { const g = mulberry(seed); let R; for (let n = 0; n <= 10; n++) R = spec(n, g, 'endless'); return R; })();
  ns[10] = R10.type === 'salvo' ? ns[10].map(() => null) : R10.type === 'no' ? .3 : null;
  assert.equal(typeof replay('endless', seed, ns), 'object');
  assert.equal(replay('endless', seed, ns, 8), 'after miss');
  // Daily: never with mutators; bad bits are refused
  assert.equal(replay('daily', SEED, make('daily', SEED, 10, .01).taps, 1), 'mutators');
  assert.equal(replay('endless', seed, r0.taps, 16), 'mutators');
  // the server: the token is for these mutators only
  const m = 3, run = make('endless', 909, 20, .012, m), { j: { tok } } = await startRun(909, m);
  now += run.dur * 1000;
  const base = { p: pid(700), n: 'Mo', k: 'endless', seed: 909, taps: run.taps, s: run.s };
  // posted without its mutators or with others: the replay (other shapes, other points) or the token refuses it
  for (const x of [{}, { tok }, { tok, m: 1 }, { tok, m: 7 }]) assert.equal((await call('POST', '/post', { ...base, ...x })).st, 400);
  const ok = await call('POST', '/post', { ...base, tok, m });
  assert.equal(ok.st, 200, JSON.stringify(ok.j)); assert.equal(ok.j.s, run.s);
  // the board shows the run's mutators; a later, lower run without them leaves them as they were,
  // a better one without them replaces them
  const mOf = async () => { const { own } = await seen('e', pid(700)); return [own.top.find(r => r.me)?.m, own.me.m]; };
  assert.deepEqual(await mOf(), [3, 3]);
  const lo = make('endless', 911, 3, .012), { j: { tok: tl } } = await startRun(911);
  now += 60e3; assert.equal((await call('POST', '/post', { ...base, seed: 911, taps: lo.taps, s: lo.s, tok: tl })).st, 200);
  assert.deepEqual(await mOf(), [3, 3]);
  const hi = make('endless', 912, 60, .012), { j: { tok: th } } = await startRun(912);
  assert.ok(hi.s > run.s); now += hi.dur * 1000;
  assert.equal((await call('POST', '/post', { ...base, seed: 912, taps: hi.taps, s: hi.s, tok: th })).st, 200);
  assert.deepEqual(await mOf(), [undefined, undefined]);
  assert.equal(db.prepare("SELECT mut FROM scores WHERE board='e' AND pid=?").get(pid(700)).mut, 0);
  // a token asked for without mutators can't post a run with them
  const plain = make('endless', 910, 20, .012, 1), { j: { tok: t0 } } = await startRun(910);
  now += plain.dur * 1000;
  assert.equal((await call('POST', '/post', { p: pid(701), n: 'Lu', k: 'endless', seed: 910, tok: t0, taps: plain.taps, s: plain.s, m: 1 })).j.error, 'token');
  assert.equal((await call('POST', '/post', { p: pid(701), n: 'Lu', k: 'daily', d: day, taps: make('daily', SEED, 10, .012).taps, s: 0, m: 2 })).j.error, 'mutators');
  histOk();
});

await t('challenge: from a row, same shapes, first try counts, counters, link', async () => {
  // Nia posts an Endless run; her row on the board carries k, the key to challenge it
  const seed = 31337, r = make('endless', seed, 30, .01), { j: { tok } } = await startRun(seed), nia = pid(800);
  now += r.dur * 1000;
  assert.equal((await call('POST', '/post', { p: nia, n: 'Nia', k: 'endless', seed, tok, taps: r.taps, s: r.s })).st, 200);
  assert.equal(db.prepare("SELECT seed FROM scores WHERE board='e' AND pid=?").get(nia).seed, seed, 'seed stored');
  const row = (await call('GET', '/top?b=e')).j.top.find(e => e.n === 'Nia');
  assert.ok(Number.isInteger(row.k)); assert.equal(row.x, undefined);
  assert.ok(!(await call('GET', `/top?b=d${day}`)).j.top.some(e => e.k), 'Daily rows: no challenge');
  // anyone opens it (made on first use, then the same one), the seed comes along
  const a = await call('POST', '/chal', { b: 'e', r: row.k });
  assert.equal(a.st, 200, JSON.stringify(a.j)); assert.equal(a.j.seed, seed); assert.equal(a.j.s, r.s); assert.equal(a.j.n, 'Nia'); assert.equal(a.j.tried, 0);
  assert.equal(a.j.mine, undefined);
  const id = a.j.id; assert.match(id, /^[\w-]{8}$/);
  assert.equal((await call('POST', '/chal', { b: 'e', r: row.k, p: nia })).j.id, id, 'one challenge per run');
  assert.equal((await call('POST', '/chal', { id, p: nia })).j.mine, true);
  assert.equal((await call('POST', '/chal', { id: 'xxxxxxxx' })).st, 404);
  assert.equal((await call('POST', '/chal', { b: 'e', r: 999999 })).st, 404);
  assert.equal((await call('POST', '/chal', { b: 'd' + day, r: row.k })).j.error, 'board');
  // the player's own run by its seed (end screen): the same challenge; others' ids or seeds: nothing
  assert.equal((await call('POST', '/chal', { p: nia, seed })).j.id, id);
  assert.equal((await call('POST', '/chal', { p: nia, seed })).j.mine, true);
  assert.equal((await call('POST', '/chal', { p: pid(801), seed })).st, 404);
  assert.equal((await call('POST', '/chal', { p: nia, seed: seed + 1 })).st, 404);
  assert.equal((await call('POST', '/chal', { seed })).st, 404);
  // its board starts with the run challenged
  let top = (await call('GET', '/top?b=c' + id)).j;
  assert.equal(top.total, 1); assert.equal(top.top[0].o, true); assert.equal(top.top[0].s, r.s);
  histOk();
  // a challenge token is for that challenge only, not for the Endless boards
  const st = (await call('POST', '/start', { c: id })).j;
  assert.equal(st.seed, seed);
  const o = make('endless', seed, 20, .012), lo = make('endless', seed, 5, .012);
  now += o.dur * 1000;
  assert.equal((await call('POST', '/post', { p: pid(801), n: 'Oli', k: 'endless', seed, tok: st.tok, taps: o.taps, s: o.s })).j.error, 'token');
  assert.equal((await call('POST', '/post', { p: pid(801), n: 'Oli', k: 'chal', c: id, tok: tok, taps: o.taps, s: o.s })).j.error, 'token', 'an Endless token does not post a challenge');
  // Oli loses (20 shapes against 30), first try counts; a better second try does not
  let p1 = await call('POST', '/post', { p: pid(801), n: 'Oli', k: 'chal', c: id, tok: st.tok, taps: lo.taps, s: lo.s });
  assert.equal(p1.st, 200, JSON.stringify(p1.j)); assert.equal(p1.j.s, lo.s); assert.equal(p1.j.os, r.s); assert.equal(p1.j.rank, 2); assert.equal(p1.j.tried, 1); assert.equal(p1.j.beat, 0);
  p1 = await call('POST', '/post', { p: pid(801), n: 'Oli', k: 'chal', c: id, tok: st.tok, taps: o.taps, s: o.s });
  assert.equal(p1.j.s, lo.s, 'only the first try counts'); assert.equal(p1.j.tried, 1);
  assert.ok(!db.prepare("SELECT 1 FROM scores WHERE pid=? AND board LIKE 'w%'").get(pid(801)), 'no Endless rows from a challenge');
  // Pia beats it: more shapes than Nia
  const big = make('endless', seed, 45, .01), st2 = (await call('POST', '/start', { c: id })).j;
  now += big.dur * 1000;
  assert.ok(big.s > r.s);
  p1 = await call('POST', '/post', { p: pid(802), n: 'Pia', k: 'chal', c: id, tok: st2.tok, taps: big.taps, s: big.s });
  assert.equal(p1.j.rank, 1); assert.equal(p1.j.tried, 2); assert.equal(p1.j.beat, 1);
  // Nia's own try does nothing: her run is on the board already
  p1 = await call('POST', '/post', { p: nia, n: 'Nia', k: 'chal', c: id, tok: st2.tok, taps: big.taps, s: big.s });
  assert.equal(p1.j.s, r.s); assert.equal(p1.j.tried, 2);
  // a script's try is hidden: not counted
  const bot = make('endless', seed, 45, 0);
  p1 = await call('POST', '/post', { p: pid(803), n: 'Bot', k: 'chal', c: id, tok: st2.tok, taps: bot.taps, s: bot.s });
  assert.equal(p1.st, 200); assert.equal(p1.j.tried, 2);
  top = (await call('GET', '/top?b=c' + id)).j;
  assert.deepEqual(top.top.map(e => e.n), ['Pia', 'Nia', 'Oli']); assert.equal(top.total, 3);
  // the Endless board shows the counters on Nia's row (after the cache), the challenge too
  now += 30000;
  const nrow = (await call('POST', '/top', { b: 'e', p: nia })).j;
  assert.deepEqual(nrow.top.find(e => e.n === 'Nia').x, [2, 1]); assert.deepEqual(nrow.me.x, [2, 1]); assert.equal(nrow.me.k, row.k);
  assert.equal((await call('POST', '/chal', { id })).j.beat, 1);
  histOk();
  // schema.sql rebuilds the counters as the worker keeps them
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  assert.deepEqual({ ...db.prepare('SELECT tried, beat FROM chal WHERE id=?').get(id) }, { tried: 2, beat: 1 });
  // Pia forgets: out of the counters; Nia forgets: the challenge and its board go
  assert.equal((await call('POST', '/forget', { p: pid(802) })).j.gone, 1);
  assert.deepEqual({ ...db.prepare('SELECT tried, beat FROM chal WHERE id=?').get(id) }, { tried: 1, beat: 0 });
  histOk();
  await call('POST', '/forget', { p: nia });
  assert.equal(db.prepare('SELECT 1 FROM chal WHERE id=?').get(id), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=?').get('c' + id).n, 0);
  assert.equal((await call('POST', '/chal', { id })).st, 404);
  assert.equal((await call('POST', '/post', { p: pid(804), n: 'Rob', k: 'chal', c: id, tok: st2.tok, taps: lo.taps, s: lo.s })).j.error, 'gone');
  histOk();
  for (const i of [801, 803]) await call('POST', '/forget', { p: pid(i) });
});

await t('challenge: a hidden row only by its own player; old challenges go', async () => {
  const seed = 777, r = make('endless', seed, 30, .001), { j: { tok } } = await startRun(seed), q = pid(810);
  now += r.dur * 1000;
  await call('POST', '/post', { p: q, n: 'Qed', k: 'endless', seed, tok, taps: r.taps, s: r.s });
  assert.equal(flagOf('e', q), 2);
  const k = (await call('POST', '/top', { b: 'e', p: q })).j.top.find(e => e.me).k;
  assert.equal((await call('POST', '/chal', { b: 'e', r: k })).st, 404, 'others: as if not there');
  const c = await call('POST', '/chal', { b: 'e', r: k, p: q });
  assert.equal(c.st, 200); assert.equal(c.j.mine, true);
  assert.equal((await call('POST', '/top', { b: 'c' + c.j.id, p: q })).j.total, 1, 'its player sees the hidden run on its board');
  // its challenge is its player's alone: to anyone else it is not there, so the link can't spread the hidden score
  assert.equal((await call('POST', '/chal', { id: c.j.id })).st, 404, 'by link: gone');
  assert.equal((await call('POST', '/chal', { id: c.j.id, p: pid(811) })).st, 404, 'by link, another player: gone');
  assert.equal((await call('POST', '/chal', { id: c.j.id, p: q })).st, 200, 'its player still sees it');
  assert.equal((await call('GET', '/top?b=c' + c.j.id)).st, 404, 'its board: gone');
  assert.equal((await call('POST', '/start', { c: c.j.id })).st, 404, 'nobody gets a token for it');
  histOk();
  // a week challenge from the weekly board is the same challenge
  const wk = 'w' + (Math.floor((now - Date.UTC(2026, 11, 7)) / 6048e5) + 1), kw = (await call('POST', '/top', { b: wk, p: q })).j.me.k;
  assert.equal((await call('POST', '/chal', { b: wk, r: kw, p: q })).j.id, c.j.id);
  // 90 days on: the challenge and its board go, the all-time row stays
  const t0 = now; now += 91 * 864e5;
  await W.sweep(env, now);
  assert.equal(db.prepare('SELECT 1 FROM chal WHERE id=?').get(c.j.id), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=?').get('c' + c.j.id).n, 0);
  assert.ok(db.prepare("SELECT 1 FROM scores WHERE board='e' AND pid=?").get(q));
  histOk();
  now = t0;
  await call('POST', '/forget', { p: q });
  histOk();
});

await t('switched off', async () => {
  env.LB_OFF = '1';
  assert.equal((await call('GET', '/top?b=e')).st, 503);
  assert.equal((await call('GET', '/ping')).j.on, false);
  env.LB_OFF = '0';
});

await t('challenge with mutators: challengers play the run challenged with its mutators', async () => {
  const seed = 4242, m = 3, r = make('endless', seed, 30, .01, m), { j: { tok } } = await startRun(seed, m), a = pid(850), b = pid(851);
  now += r.dur * 1000;
  assert.equal((await call('POST', '/post', { p: a, n: 'Ada', k: 'endless', seed, tok, m, taps: r.taps, s: r.s })).st, 200);
  const c = await call('POST', '/chal', { p: a, seed });
  assert.equal(c.st, 200, JSON.stringify(c.j)); assert.equal(c.j.m, m); assert.equal(c.j.s, r.s);
  assert.equal((await call('POST', '/chal', { id: c.j.id })).j.m, m);
  const st = (await call('POST', '/start', { c: c.j.id })).j, o = make('endless', seed, 20, .012, m);
  now += o.dur * 1000;
  // what the client says about mutators does not count for a challenge: the challenge's are played
  const p = await call('POST', '/post', { p: b, n: 'Ben', k: 'chal', c: c.j.id, tok: st.tok, m: 0, taps: o.taps, s: o.s });
  assert.equal(p.st, 200, JSON.stringify(p.j)); assert.equal(p.j.s, o.s); assert.equal(p.j.tried, 1);
  histOk();
  // moderation hides the player's challenges too (server/README.md): gone for everyone else, a token
  // taken before can't post any more
  const st2 = (await call('POST', '/start', { c: c.j.id })).j;
  db.prepare('UPDATE chal SET flag=flag|8 WHERE pid=?').run(a);
  assert.equal((await call('POST', '/chal', { id: c.j.id, p: b })).st, 404);
  assert.equal((await call('POST', '/chal', { id: c.j.id, p: a })).st, 200, 'its player still sees it');
  assert.equal((await call('POST', '/start', { c: c.j.id })).st, 404);
  const p2 = await call('POST', '/post', { p: pid(852), n: 'Cid', k: 'chal', c: c.j.id, tok: st2.tok, taps: o.taps, s: o.s });
  assert.equal(p2.j.error, 'gone');
  for (const x of [a, b]) await call('POST', '/forget', { p: x });
});

await t('statistics: sums per day, mode, rules and kind, never a row per run', async () => {
  const D = Math.floor(now / 864e5), row = (k, v = 8192) => db.prepare('SELECT * FROM stat WHERE day=? AND mode=? AND v=? AND kind=?').get(D, 'e', v, k);
  const run = { k: 'e', v: 8192, n: 14, lv: 2, end: 'tick', s: { in: [10, 6, 3, 1, 0, 10, -42.5, 120.5], tick: [5, 1, 2, 1, 1, 4, 30, 90] } };
  assert.equal((await call('POST', '/stat', run)).st, 200);
  assert.equal((await call('POST', '/stat', { ...run, end: undefined, lv: 3 })).st, 200);
  const i = row('in'), k = row('tick'), all = row('*');
  assert.deepEqual([i.runs, i.taps, i.p, i.g, i.o, i.miss, i.timed, i.ms, i.ams, i.ends], [2, 20, 12, 6, 2, 0, 20, -85, 241, 0]);
  assert.deepEqual([k.runs, k.taps, k.miss, k.ends], [2, 10, 2, 1]);
  assert.deepEqual([all.runs, all.taps, all.p, all.miss], [2, 28, 14, 2]);
  assert.equal(row('lv2').runs, 1); assert.equal(row('lv3').runs, 1);
  // no player, name or country anywhere in the table
  assert.deepEqual(db.prepare('PRAGMA table_info(stat)').all().map(c => c.name), ['day', 'mode', 'v', 'kind', 'runs', 'taps', 'p', 'g', 'o', 'miss', 'timed', 'ms', 'ams', 'ends']);
  // a Daily: no level, no end
  assert.equal((await call('POST', '/stat', { k: 'd', v: 12, n: 10, s: { in: [10, 10, 0, 0, 0, 10, 1, 20] } })).st, 200);
  assert.equal((await call('POST', '/stat', { k: 'd', v: 12, n: 10, lv: 1, s: { in: [10, 10, 0, 0, 0, 10, 1, 20] } })).st, 400);
  // refused: unknown kind, grades that don't add up, timing beyond reason, nothing, bad mode
  for (const bad of [{ ...run, s: { pid: [1, 1, 0, 0, 0, 0, 0, 0] } }, { ...run, s: { in: [3, 1, 0, 0, 0, 0, 0, 0] } }, { ...run, s: { in: [1, 1, 0, 0, 0, 1, 0, 5000] } },
    { ...run, s: {} }, { ...run, k: 'x' }, { ...run, end: 'zzz' }, { ...run, lv: 0 }, '[1]', 'nope'])
    assert.equal((await call('POST', '/stat', bad)).st, 400, JSON.stringify(bad));
  assert.equal(row('in').runs, 2);
  // switched off, and over the write budget
  env.LB_OFF = '1'; assert.equal((await call('POST', '/stat', run)).st, 503); env.LB_OFF = '0';
  env.LB_WRITES = '1'; assert.equal((await call('POST', '/stat', run)).j.error, 'busy'); delete env.LB_WRITES;
  // kept 400 days
  const t0 = now; now += 401 * 864e5; await W.sweep(env, now); now = t0;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM stat').get().n, 0);
});

console.log(tests + ' tests passed');
