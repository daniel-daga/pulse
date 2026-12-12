// Pulse leaderboard: a Cloudflare Worker with a D1 database (see server/README.md).
//   GET  /ping -> {on} (health check; the game does not call it). LB_OFF="1" (wrangler.toml [vars]):
//        on is false and the other routes answer 503 {error:'off'}
//   GET  /top?b=d12|w3|e[&c=AT]  -> {top:[{n,c,s,h,r,m,me}], me:null, total, cc} (m: mutators of an
//        Endless row, left out if none)
//   POST /top {b, c?, p} -> the same with the player's own row (me:{rank,pct,s,c,m}, top[].me). The
//        player id goes in the body, never in a URL (URLs end up in logs, and the id is the key to
//        /forget); a p in the query string is ignored. c filters to one country; cc is the caller's
//        country as Cloudflare sees it.
//   POST /start {m?} -> {seed, tok}: the seed of an Endless run, picked here at random (never by the game,
//        so nobody can choose a seed or play the same one again to learn it), and tok, which signs the
//        seed, the time and the run's mutators m (bits, see MB in index.html; missing or invalid = none).
//        An opted-in game asks ahead of its next Endless run. A post of that run must carry tok and the
//        same m, arrive no sooner than the run can have taken after it was issued and within RUN_TTL,
//        and counts for the week it was issued in. Anything else in the body is ignored.
//   POST /post {p, n, ts, k:'daily'|'endless', d?, seed?, tok?, m?, taps, s}: ts is a fresh Cloudflare
//        Turnstile token (single use, 5 min), checked with the secret TS_SECRET: every post needs a
//        browser that passed the check just before, so a bot can't post on its own. 403 {error:'human'}
//        if it fails; the game keeps the run and tries again with a new token. The token must come from
//        a page on one of the TS_HOSTS (wrangler.toml; empty = any, for local tests with the dummy keys).
//        daily -> {rank, pct, total, s}; endless -> {rank, pct, total, s, week, wrank, wpct, wtotal, ws}
//   rank is exact up to EXACT; beyond it rank is null and pct says "top pct %" (from the hist table).
//   503 {error:'busy'}: today's write budget (LB_WRITES) is spent; the game keeps the run and retries.
//   POST /forget {p} -> {gone}: deletes every row of that player (GDPR Art. 17, the game's "Delete my
//        scores"). The player id is the only key: it never leaves the player's browser except to here
//        and is never in an answer, so knowing it is the proof.
// Retention (scheduled(), cron in wrangler.toml, daily): Daily boards older than KEEP_D days and
// weekly Endless boards older than KEEP_W weeks are deleted with their hist rows; the all-time board
// stays until its player deletes it. The ban table is kept (it holds no name).
// Write budget (budget table, per UTC day, LB_WRITES): D1 Free writes 100,000 rows a day, and every
// index entry counts as a row. Posts, /forget and the retention sweep all take their writes from it
// (estimated with W_ROW and W_HIST): a post that doesn't fit answers 'busy', /forget always runs
// (it is the player's right), the sweep deletes only what fits and leaves the rest for the next days.
// Kept cheap for D1 Free (5 million rows read a day): no query reads a whole board. Totals and
// "top %" come from hist, exact ranks count at most EXACT rows, top lists are cached TTL ms per
// isolate, and every route is rate-limited per IP (counted by Cloudflare, never stored).
// The server never trusts a score: it replays the tap times against the same rules as the game and
// stores what it computes. Daily: the first post per player counts. Endless: best post per player,
// all time ('e') and this week ('w<N>'). Names containing an LB_BLOCK word are refused.
// Suspect runs are not refused but hidden (shadow ban): stored with flag <> 0, left out of top lists,
// ranks and hist, while their player sees them at the place they would have, so a cheater learns
// nothing about what gave them away. Flags (bits): 1 taps machine-exact, 2 taps too steady (spread
// under SPREAD ms), 4 posted sooner than the run can have taken, 8 player in the ban table.
import { replay, seedOf, dayNow, mutOk } from './replay.js';

const TOP = 50, EXACT = 100, TTL = 20000, MAXC = 500;
const RUN_TTL = 6 * 36e5;   // an Endless run must be posted within 6 h of its start
const SLACK = 7000;         // ms: leeway for clocks and the time between the token and the first shape
const SPREAD = 2;           // ms: taps scattering less than this are a script's (replay.js spreadOf)
const F_EXACT = 1, F_STEADY = 2, F_FAST = 4, F_BAN = 8;   // flag bits, see above
const KEEP_D = 90, KEEP_W = 13;   // retention: Daily boards (days), weekly boards (weeks)
const WRITES = 90000;       // rows written a UTC day (LB_WRITES overrides), under D1 Free's 100,000
// rows written per scores row (table, primary key, 3 indexes) and per hist row (table, primary key);
// a Daily post: budget + 2 hist + 1 score, an Endless post: budget + 2 boards of (1 score + 4 hist)
const W_ROW = 5, W_HIST = 2, W_DAILY = 1 + 2 * W_HIST + W_ROW, W_ENDLESS = 1 + 2 * (W_ROW + 4 * W_HIST);
const SWEEP = 4000;         // most scores rows one sweep deletes; a bigger backlog goes on the next days
const SWEEP_DAYS = 28;      // how far back past KEEP_D/KEEP_W the sweep looks for boards left over
const NAME = /^(?!.*\p{M}{3})[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]{1,13}$/u;
const PID = /^[0-9a-f]{32}$/;
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// errors go to Cloudflare's Workers Logs (wrangler.toml [observability.logs], kept 3 days): where it
// happened and the message, never an IP, player id, name or request body
const log = (where, e) => console.error(JSON.stringify({ where, error: String((e && e.message) || e), stack: e && e.stack ? String(e.stack).split('\n').slice(1, 4).map(l => l.trim()).join(' | ') : undefined }));
const WEEK0 = Date.UTC(2026, 11, 7);   // Monday; week 1
const weekNow = (now = Date.now()) => Math.floor((now - WEEK0) / 6048e5) + 1;
// country of the request; T1 (Tor) and XX (unknown) count as none
const ccOf = req => { const c = req.cf && req.cf.country; return /^[A-Z]{2}$/.test(c || '') && c !== 'T1' && c !== 'XX' ? c : ''; };
const ipOf = req => req.headers.get('cf-connecting-ip') || '';
// rate limits (wrangler.toml): RLI per IP for every route, RLP per IP and RL per player for posts
const slow = async (lim, key) => !!(lim && key) && !(await lim.limit({ key })).success;
// LB_BLOCK (a secret, comma-separated words): names containing one, ignoring case, accents,
// spaces and punctuation, are refused
const flat = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const blocked = (env, n) => { const f = flat(n); return (env.LB_BLOCK || '').split(',').map(flat).some(w => w && f.includes(w)); };

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200, extra = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json', ...cors, ...extra } });
const err = (m, st = 400) => json({ error: m }, st);

// run tokens: "<ms>.<HMAC-SHA256 of 'r|seed|ms', base64url>", key = secret LB_KEY; with mutators
// 'r|seed|ms|m', so a token for a run without them is the same as before mutators existed. ('r|':
// tokens from before the server picked the seeds signed 'e|' and a seed of the game's choosing; they
// no longer count.)
const enc = new TextEncoder();
let KEY = null;
const key = env => { if (!env.LB_KEY) throw new Error('LB_KEY not set'); return KEY ||= crypto.subtle.importKey('raw', enc.encode(env.LB_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
const msg = (seed, t, m) => enc.encode('r|' + seed + '|' + t + (m ? '|' + m : ''));
const sign = async (env, seed, t, m) => t + '.' + b64(await crypto.subtle.sign('HMAC', await key(env), msg(seed, t, m)));
// issue time of a valid token for this seed and these mutators, else null
async function issued(env, tok, seed, mu) {
  const m = /^(\d{13})\.([\w-]{43})$/.exec(typeof tok === 'string' ? tok : '');
  if (!m) return null;
  return await crypto.subtle.verify('HMAC', await key(env), unb64(m[2]), msg(seed, m[1], mu)) ? +m[1] : null;
}
const seedOk = s => Number.isInteger(s) && s >= 1 && s <= 0xffffffff;

const bucket = (board, s) => board[0] === 'd' ? Math.floor(s / 10) : Math.min(Math.floor(s / 50), 400);
const BK = "CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END";   // bucket() in SQL
const total = async (db, board, cc = '') => (await db.prepare('SELECT COALESCE(SUM(n),0) AS n FROM hist WHERE board=? AND cc=?').bind(board, cc).first()).n;
// place of a score on a board among the shown rows (ties: earlier first), optionally within one
// country: exact rank up to EXACT, else pct = top % from the histogram. tot: the board's total if
// already known; flag: the row's own flag (a hidden row is not in tot, so its player counts it in)
async function rank(db, board, score, at, cc = '', tot = null, flag = 0) {
  const f = cc ? ' AND cc=?4' : '', args = cc ? [board, score, at, cc] : [board, score, at];
  const k = (await db.prepare(`SELECT COUNT(*) AS k FROM (SELECT 1 FROM scores WHERE board=?1${f} AND flag=0 AND (score>?2 OR (score=?2 AND at<?3)) LIMIT ${EXACT})`).bind(...args).first()).k;
  const t = Math.max((tot ?? await total(db, board, cc)) + (flag ? 1 : 0), k + 1);
  if (k < EXACT) return { rank: k + 1, pct: null, total: t };
  const above = (await db.prepare('SELECT COALESCE(SUM(n),0) AS n FROM hist WHERE board=? AND cc=? AND b>?').bind(board, cc, bucket(board, score)).first()).n;
  return { rank: null, pct: Math.min(100, Math.max(1, Math.ceil((Math.max(above, EXACT) + 1) / t * 100))), total: t };
}
// hist from the row a player has on a board right now, if shown: d = -1 takes it out, +1 puts it in
// (world, and the country if known). Read from scores inside the same batch, so it stays right
// however posts interleave.
const histRow = (db, board, p, d) => [
  db.prepare(`INSERT INTO hist (board,cc,b,n) SELECT board, '', ${BK}, ?3 FROM scores WHERE board=?1 AND pid=?2 AND flag=0 ON CONFLICT(board,cc,b) DO UPDATE SET n=n+excluded.n`).bind(board, p, d),
  db.prepare(`INSERT INTO hist (board,cc,b,n) SELECT board, cc, ${BK}, ?3 FROM scores WHERE board=?1 AND pid=?2 AND flag=0 AND cc<>'' ON CONFLICT(board,cc,b) DO UPDATE SET n=n+excluded.n`).bind(board, p, d),
];
// top lists per isolate, so a busy leaderboard does not read the same 50 rows again and again
const CACHE = new Map();
const bust = board => { for (const k of CACHE.keys()) if (k.startsWith(board + '|')) CACHE.delete(k); };

// q: {b, c, p} from the query string (GET, no p) or the body (POST)
async function top(env, req, q) {
  const str = v => typeof v === 'string' ? v : '', b = str(q.b), p = str(q.p), c = str(q.c);
  const m = /^([dw])([1-9]\d{0,5})$/.exec(b);
  if (b !== 'e' && (!m || +m[2] > (m[1] === 'd' ? dayNow() + 1 : weekNow()))) return err('board');
  if (c && !/^[A-Z]{2}$/.test(c)) return err('country');
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  const key = b + '|' + c, now = Date.now();
  let hit = CACHE.get(key);
  if (!hit || now - hit.t > TTL) {
    const f = c ? ' AND cc=?' : '', args = c ? [b, c, TOP] : [b, TOP];
    const { results } = await env.DB.prepare(`SELECT name, cc, score, shapes, res, mut, pid, at FROM scores WHERE board=?${f} AND flag=0 ORDER BY score DESC, at LIMIT ?`).bind(...args).all();
    hit = { t: now, rows: results, total: await total(env.DB, b, c) };
    if (CACHE.size >= MAXC) for (const [k, v] of CACHE) if (now - v.t > TTL) CACHE.delete(k);
    if (CACHE.size >= MAXC) CACHE.clear();
    CACHE.set(key, hit);
  }
  let me = null, tot = Math.max(hit.total, hit.rows.length), rows = hit.rows;
  if (PID.test(p)) {
    const i = rows.findIndex(r => r.pid === p);   // in the top list: the rank is its place there
    if (i >= 0) me = { rank: i + 1, pct: null, s: rows[i].score, c: rows[i].cc, m: rows[i].mut || undefined };
    else {
      const row = await env.DB.prepare('SELECT name, cc, score, shapes, res, mut, at, flag FROM scores WHERE board=? AND pid=?').bind(b, p).first();
      if (row && (!c || row.cc === c)) {
        if (row.flag) {   // hidden: its player alone sees it, in the top list at the place it would have
          let j = rows.findIndex(r => r.score < row.score || (r.score === row.score && r.at > row.at));
          if (j < 0 && rows.length < TOP) j = rows.length;
          if (j >= 0) { rows = [...rows.slice(0, j), { ...row, pid: p }, ...rows.slice(j)].slice(0, TOP); me = { rank: j + 1, pct: null, s: row.score, c: row.cc, m: row.mut || undefined }; tot = Math.max(hit.total + 1, rows.length); }
        }
        if (!me) { const r = await rank(env.DB, b, row.score, row.at, c, hit.total, row.flag); me = { rank: r.rank, pct: r.pct, s: row.score, c: row.cc, m: row.mut || undefined }; tot = r.total; }
      }
    }
  }
  const top = rows.map(r => ({ n: r.name, c: r.cc || undefined, s: r.score, h: r.shapes, r: r.res, m: r.mut || undefined, me: r.pid === p || undefined }));
  return json({ top, me, total: tot, cc: ccOf(req) || undefined }, 200, { 'Cache-Control': 'no-store' });
}

// a Turnstile token, checked with Cloudflare (no IP sent along): true, false, or null if Cloudflare
// could not be asked. Only for the action 'post' and, if TS_HOSTS is set, a page on one of them
async function human(env, ts) {
  if (!env.TS_SECRET) throw new Error('TS_SECRET not set');
  if (typeof ts !== 'string' || !ts || ts.length > 2048) return false;
  const f = new FormData();
  f.append('secret', env.TS_SECRET); f.append('response', ts);
  const v = await fetch(SITEVERIFY, { method: 'POST', body: f }).then(r => r.json()).catch(e => { log('turnstile siteverify', e); return null; });
  if (!v) return null;
  const hosts = (env.TS_HOSTS || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean);
  return !!v.success && (!v.action || v.action === 'post') && (!hosts.length || hosts.includes(String(v.hostname || '').toLowerCase()));
}

async function start(env, req) {
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  let m = 0;
  try { const t = await req.text(); const q = t.length <= 1000 && JSON.parse(t); if (q && mutOk(q.m)) m = q.m; } catch (e) { }
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  return json({ seed, tok: await sign(env, seed, Math.floor(Date.now()), m) });
}

// Endless: keep the better of the stored and the new score, with its flag, spread and mutators; name and
// country follow the latest post. Nothing to write if nothing changes (old: the row as read before;
// the batch itself does not depend on it, so a stale read costs nothing but a needless write).
function best(db, board, p, n, cc, run, flag, at, old, mu) {
  if (old && run.score <= old.score && old.name === n && old.cc === cc) return [];
  const better = c => `${c}=CASE WHEN excluded.score>score THEN excluded.${c} ELSE ${c} END`;
  return [...histRow(db, board, p, -1),
    db.prepare(`INSERT INTO scores (board,pid,name,cc,score,shapes,res,at,flag,spread,mut) VALUES (?1,?2,?3,?4,?5,?6,'',?7,?8,?9,?10)
      ON CONFLICT(board,pid) DO UPDATE SET name=excluded.name, cc=excluded.cc,
        ${['shapes', 'at', 'flag', 'spread', 'mut'].map(better).join(', ')},
        score=MAX(score, excluded.score)`).bind(board, p, n, cc, run.score, run.shapes, at, flag, run.spread, mu),
    ...histRow(db, board, p, 1)];
}
// w writes off today's budget (UTC day): false if they don't fit under LB_WRITES; must: take them
// anyway (/forget, and the sweep, which has already checked)
const maxW = env => +env.LB_WRITES || WRITES;
async function spend(env, now, w, must = false) {
  const day = Math.floor(now / 864e5);
  return !!(await env.DB.prepare('INSERT INTO budget (day,n) SELECT ?1, ?3 WHERE ?3<=?2 OR ?4 ON CONFLICT(day) DO UPDATE SET n=n+?3 WHERE n+?3<=?2 OR ?4 RETURNING n')
    .bind(day, maxW(env), w, must ? 1 : 0).first());
}

async function post(env, req) {
  if (+(req.headers.get('content-length') || 0) > 200000) return err('size', 413);
  let q;
  try { const t = await req.text(); if (t.length > 200000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return err('json');
  const p = typeof q.p === 'string' ? q.p : '', n = typeof q.n === 'string' ? q.n.normalize('NFC').trim().replace(/\s+/g, ' ') : '', cc = ccOf(req);
  if (!PID.test(p)) return err('player');
  if (!NAME.test(n) || blocked(env, n)) return err('name');
  if (await slow(env.RLI, ipOf(req)) || await slow(env.RLP, ipOf(req)) || await slow(env.RL, p)) return err('slow down', 429);
  let seed;
  if (q.k === 'daily') {
    const d = q.d, now = dayNow();
    if (!Number.isInteger(d) || d < now - 1 || d > now + 1 || d < 1) return err('day');   // time zones: yesterday to tomorrow (UTC)
    seed = seedOf(d);
  } else if (q.k === 'endless') {
    if (!seedOk(q.seed)) return err('seed');
    seed = q.seed;
  } else return err('kind');
  const mu = q.k === 'endless' && q.m !== undefined ? q.m : 0;   // mutators: Endless only
  if (!mutOk(mu) || q.k === 'daily' && q.m !== undefined && q.m !== 0) return err('mutators');
  const run = replay(q.k, seed, q.taps, mu);
  if (typeof run === 'string') return err('run: ' + run);
  if (run.score !== q.s) return err('score mismatch');   // the game and the server disagree: never store
  const h = await human(env, q.ts);
  if (h === null) return err('server', 500);
  if (!h) return err('human', 403);
  const at = Date.now(), db = env.DB, get = b => db.prepare('SELECT score, at, name, cc, flag FROM scores WHERE board=? AND pid=?').bind(b, p).first();
  let flag = (run.exact > Math.max(5, run.hits / 4) ? F_EXACT : 0) | (run.spread !== null && run.spread < SPREAD ? F_STEADY : 0);
  let t0 = null;
  if (q.k === 'endless') {
    t0 = await issued(env, q.tok, seed, mu);
    if (t0 === null || at - t0 > RUN_TTL) return err('token');
    if (at - t0 < run.dur * 1000 - SLACK) flag |= F_FAST;
  }
  if (await db.prepare('SELECT 1 FROM ban WHERE pid=?').bind(p).first()) flag |= F_BAN;
  if (!(await spend(env, at, q.k === 'daily' ? W_DAILY : W_ENDLESS))) return err('busy', 503);
  if (q.k === 'daily') {
    const b = 'd' + q.d, bk = bucket(b, run.score);
    // first post of the day only: hist counts the player only if there is no row yet, and if shown
    const add = c => db.prepare('INSERT INTO hist (board,cc,b,n) SELECT ?1, ?2, ?3, 1 WHERE ?5=0 AND NOT EXISTS (SELECT 1 FROM scores WHERE board=?1 AND pid=?4) ON CONFLICT(board,cc,b) DO UPDATE SET n=n+1').bind(b, c, bk, p, flag);
    await db.batch([add(''), ...(cc ? [add(cc)] : []),
      db.prepare('INSERT OR IGNORE INTO scores (board,pid,name,cc,score,shapes,res,at,flag,spread) VALUES (?,?,?,?,?,0,?,?,?,?)').bind(b, p, n, cc, run.score, run.res.join(''), at, flag, run.spread)]);
    bust(b);
    const row = await get(b);
    return json({ ...(await rank(db, b, row.score, row.at, '', null, row.flag)), s: row.score });
  }
  const week = weekNow(t0), wb = 'w' + week;   // the week the run started in
  const q2 = [...best(db, 'e', p, n, cc, run, flag, at, await get('e'), mu), ...best(db, wb, p, n, cc, run, flag, at, await get(wb), mu)];
  if (q2.length) { await db.batch(q2); bust('e'); bust(wb); }
  const [ra, rw] = [await get('e'), await get(wb)];
  const A = await rank(db, 'e', ra.score, ra.at, '', null, ra.flag), Wk = await rank(db, wb, rw.score, rw.at, '', null, rw.flag);
  return json({ ...A, s: ra.score, week, wrank: Wk.rank, wpct: Wk.pct, wtotal: Wk.total, ws: rw.score });
}

// a player deletes everything they posted: each shown row leaves hist first, in the same batch
async function forget(env, req) {
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  let q;
  try { q = JSON.parse(await req.text()); } catch (e) { return err('json'); }
  const p = q && typeof q.p === 'string' ? q.p : '';
  if (!PID.test(p)) return err('player');
  const db = env.DB, { results } = await db.prepare('SELECT board FROM scores WHERE pid=?').bind(p).all();
  if (results.length) {
    await db.batch([...results.flatMap(r => histRow(db, r.board, p, -1)), db.prepare('DELETE FROM scores WHERE pid=?').bind(p)]);
    for (const r of results) bust(r.board);
    await spend(env, Date.now(), results.length * (W_ROW + 2 * W_HIST), true);
  }
  return json({ gone: results.length });
}

// retention: drop old Daily and weekly boards, SWEEP_DAYS back in case runs of the cron were missed
// or a backlog is left. Boards by their key (primary key prefix), so no query reads a whole table.
// Deletes at most SWEEP rows, and only as many as today's write budget still holds; a board's hist
// goes once its last row has. One batch of three statements, never empty (D1 refuses an empty batch;
// in the first KEEP_D days the list of old boards is), so the cron stays within D1's queries per run.
async function sweep(env, now = Date.now()) {
  const db = env.DB, day = Math.floor(now / 864e5), boards = [];
  for (let i = 0; i < SWEEP_DAYS; i++) boards.push('d' + (dayNow(now) - KEEP_D - i), 'w' + (weekNow(now) - KEEP_W - Math.floor(i / 7)));
  const list = [...new Set(boards)].filter(b => +b.slice(1) >= 1), old = JSON.stringify(list);
  const used = (await db.prepare('SELECT n FROM budget WHERE day=?').bind(day).first())?.n || 0;
  const rows = Math.max(0, Math.min(SWEEP, Math.floor((maxW(env) - used) / W_ROW) - 100));   // leave a little for hist
  const OLD = 'SELECT value FROM json_each(?1)';
  const [s, h] = await db.batch([
    db.prepare(`DELETE FROM scores WHERE rowid IN (SELECT rowid FROM scores WHERE board IN (${OLD}) LIMIT ?2)`).bind(old, rows),
    db.prepare(`DELETE FROM hist WHERE board IN (${OLD}) AND board NOT IN (SELECT board FROM scores WHERE board IN (${OLD}))`).bind(old),
    db.prepare('DELETE FROM budget WHERE day<?').bind(day - 7)]);
  const gone = s.meta.changes || 0, w = gone * W_ROW + (h.meta.changes || 0) * W_HIST;
  if (w) await spend(env, now, w, true);
  if (rows && gone >= rows) console.warn('sweep: more old rows than one run deletes; the rest goes on the next days');
  if (gone) for (const b of list) bust(b);
}

export default {
  // a failed sweep is logged and still fails, so the cron run shows as an exception in Cloudflare
  async scheduled(ev, env, ctx) { ctx.waitUntil(sweep(env).catch(e => { log('cron sweep', e); throw e; })); },
  sweep,
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const on = env.LB_OFF !== '1';
      if (req.method === 'GET' && url.pathname === '/ping') return json({ on }, 200, { 'Cache-Control': 'no-store' });
      if (!on) return err('off', 503);
      if (req.method === 'GET' && url.pathname === '/top') return await top(env, req, { b: url.searchParams.get('b'), c: url.searchParams.get('c') });
      if (req.method === 'POST' && url.pathname === '/top') {
        let q;
        try { const t = await req.text(); if (t.length > 1000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
        if (!q || typeof q !== 'object' || Array.isArray(q)) return err('json');
        return await top(env, req, q);
      }
      if (req.method === 'POST' && url.pathname === '/start') return await start(env, req);
      if (req.method === 'POST' && url.pathname === '/post') return await post(env, req);
      if (req.method === 'POST' && url.pathname === '/forget') return await forget(env, req);
      return err('not found', 404);
    } catch (e) { log(req.method + ' ' + url.pathname, e); return err('server', 500); }
  },
};
