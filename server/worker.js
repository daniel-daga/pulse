// Pulse leaderboard: a Cloudflare Worker with a D1 database (see server/README.md).
//   GET  /ping -> {on} (health check; the game does not call it). LB_OFF="1" (wrangler.toml [vars]):
//        on is false and the other routes answer 503 {error:'off'}
//   GET  /top?b=d12|w3|e[&c=AT][&p=<pid>]  -> {top:[{n,c,s,h,r,me}], me:{rank,pct,s,c}|null, total, cc}
//        c filters to one country; cc is the caller's country as Cloudflare sees it
//   POST /start {seed} -> {tok}: an opted-in game asks at the start of every Endless run. tok signs
//        the seed and the time; a post of that run must carry it, arrive no sooner than the run can
//        have taken and within RUN_TTL, and counts for the week the run started in.
//   POST /post {p, n, k:'daily'|'endless', d?, seed?, tok?, taps, s}
//        daily -> {rank, pct, total, s}; endless -> {rank, pct, total, s, week, wrank, wpct, wtotal, ws}
//   rank is exact up to EXACT; beyond it rank is null and pct says "top pct %" (from the hist table).
// Kept cheap for D1 Free (5 million rows read a day): no query reads a whole board. Totals and
// "top %" come from hist, exact ranks count at most EXACT rows, top lists are cached TTL ms per
// isolate, and every route is rate-limited per IP (counted by Cloudflare, never stored).
// The server never trusts a score: it replays the tap times against the same rules as the game and
// stores what it computes. Daily: the first post per player counts. Endless: best post per player,
// all time ('e') and this week ('w<N>'). Runs whose taps are machine-exact are refused, players in
// the ban table and names containing an LB_BLOCK word too.
import { replay, seedOf, dayNow } from './replay.js';

const TOP = 50, EXACT = 100, TTL = 20000, MAXC = 500;
const RUN_TTL = 6 * 36e5;   // an Endless run must be posted within 6 h of its start
const SLACK = 7000;         // ms: the /start request may arrive up to 6 s after the run started
const NAME = /^(?!.*\p{M}{3})[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]{1,13}$/u;
const PID = /^[0-9a-f]{32}$/;
const WEEK0 = Date.UTC(2026, 11, 7);   // Monday; week 1
const weekNow = (now = Date.now()) => Math.floor((now - WEEK0) / 6048e5) + 1;
// country of the request; T1 (Tor) and XX (unknown) count as none
const ccOf = req => { const c = req.cf && req.cf.country; return /^[A-Z]{2}$/.test(c || '') && c !== 'T1' && c !== 'XX' ? c : ''; };
const ipOf = req => req.headers.get('cf-connecting-ip') || '';
// rate limits (wrangler.toml): RLI per IP for every route, RL per player for posts
const slow = async (lim, key) => !!(lim && key) && !(await lim.limit({ key })).success;
// LB_BLOCK (a secret, comma-separated words): names containing one, ignoring case, accents,
// spaces and punctuation, are refused
const flat = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const blocked = (env, n) => { const f = flat(n); return (env.LB_BLOCK || '').split(',').map(flat).some(w => w && f.includes(w)); };

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200, extra = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json', ...cors, ...extra } });
const err = (m, st = 400) => json({ error: m }, st);

// run tokens: "<ms>.<HMAC-SHA256 of 'e|seed|ms', base64url>", key = secret LB_KEY
const enc = new TextEncoder();
let KEY = null;
const key = env => { if (!env.LB_KEY) throw new Error('LB_KEY not set'); return KEY ||= crypto.subtle.importKey('raw', enc.encode(env.LB_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
const sign = async (env, seed, t) => t + '.' + b64(await crypto.subtle.sign('HMAC', await key(env), enc.encode('e|' + seed + '|' + t)));
// issue time of a valid token for this seed, else null
async function issued(env, tok, seed) {
  const m = /^(\d{13})\.([\w-]{43})$/.exec(typeof tok === 'string' ? tok : '');
  if (!m) return null;
  return await crypto.subtle.verify('HMAC', await key(env), unb64(m[2]), enc.encode('e|' + seed + '|' + m[1])) ? +m[1] : null;
}
const seedOk = s => Number.isInteger(s) && s >= 1 && s <= 0xffffffff;

const bucket = (board, s) => board[0] === 'd' ? Math.floor(s / 10) : Math.min(Math.floor(s / 50), 400);
const BK = "CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END";   // bucket() in SQL
const total = async (db, board, cc = '') => (await db.prepare('SELECT COALESCE(SUM(n),0) AS n FROM hist WHERE board=? AND cc=?').bind(board, cc).first()).n;
// place of a score on a board (ties: earlier first), optionally within one country: exact rank up to
// EXACT, else pct = top % from the histogram. tot: the board's total if already known
async function rank(db, board, score, at, cc = '', tot = null) {
  const f = cc ? ' AND cc=?4' : '', args = cc ? [board, score, at, cc] : [board, score, at];
  const k = (await db.prepare(`SELECT COUNT(*) AS k FROM (SELECT 1 FROM scores WHERE board=?1${f} AND (score>?2 OR (score=?2 AND at<?3)) LIMIT ${EXACT})`).bind(...args).first()).k;
  const t = Math.max(tot ?? await total(db, board, cc), k + 1);
  if (k < EXACT) return { rank: k + 1, pct: null, total: t };
  const above = (await db.prepare('SELECT COALESCE(SUM(n),0) AS n FROM hist WHERE board=? AND cc=? AND b>?').bind(board, cc, bucket(board, score)).first()).n;
  return { rank: null, pct: Math.min(100, Math.max(1, Math.ceil((Math.max(above, EXACT) + 1) / t * 100))), total: t };
}
// hist from the row a player has on a board right now: d = -1 takes it out, +1 puts it in (world,
// and the country if known). Read from scores inside the same batch, so it stays right however
// posts interleave.
const histRow = (db, board, p, d) => [
  db.prepare(`INSERT INTO hist (board,cc,b,n) SELECT board, '', ${BK}, ?3 FROM scores WHERE board=?1 AND pid=?2 ON CONFLICT(board,cc,b) DO UPDATE SET n=n+excluded.n`).bind(board, p, d),
  db.prepare(`INSERT INTO hist (board,cc,b,n) SELECT board, cc, ${BK}, ?3 FROM scores WHERE board=?1 AND pid=?2 AND cc<>'' ON CONFLICT(board,cc,b) DO UPDATE SET n=n+excluded.n`).bind(board, p, d),
];
// top lists per isolate, so a busy leaderboard does not read the same 50 rows again and again
const CACHE = new Map();
const bust = board => { for (const k of CACHE.keys()) if (k.startsWith(board + '|')) CACHE.delete(k); };

async function top(env, req, url) {
  const b = url.searchParams.get('b') || '', p = url.searchParams.get('p') || '', c = url.searchParams.get('c') || '';
  const m = /^([dw])([1-9]\d{0,5})$/.exec(b);
  if (b !== 'e' && (!m || +m[2] > (m[1] === 'd' ? dayNow() + 1 : weekNow()))) return err('board');
  if (c && !/^[A-Z]{2}$/.test(c)) return err('country');
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  const key = b + '|' + c, now = Date.now();
  let hit = CACHE.get(key);
  if (!hit || now - hit.t > TTL) {
    const f = c ? ' AND cc=?' : '', args = c ? [b, c, TOP] : [b, TOP];
    const { results } = await env.DB.prepare(`SELECT name, cc, score, shapes, res, pid FROM scores WHERE board=?${f} ORDER BY score DESC, at LIMIT ?`).bind(...args).all();
    hit = { t: now, rows: results, total: await total(env.DB, b, c) };
    if (CACHE.size >= MAXC) for (const [k, v] of CACHE) if (now - v.t > TTL) CACHE.delete(k);
    if (CACHE.size >= MAXC) CACHE.clear();
    CACHE.set(key, hit);
  }
  let me = null, tot = Math.max(hit.total, hit.rows.length);
  if (PID.test(p)) {
    const i = hit.rows.findIndex(r => r.pid === p);   // in the top list: the rank is its place there
    if (i >= 0) me = { rank: i + 1, pct: null, s: hit.rows[i].score, c: hit.rows[i].cc };
    else {
      const row = await env.DB.prepare('SELECT score, at, cc FROM scores WHERE board=? AND pid=?').bind(b, p).first();
      if (row && (!c || row.cc === c)) { const r = await rank(env.DB, b, row.score, row.at, c, hit.total); me = { rank: r.rank, pct: r.pct, s: row.score, c: row.cc }; tot = r.total; }
    }
  }
  const top = hit.rows.map(r => ({ n: r.name, c: r.cc || undefined, s: r.score, h: r.shapes, r: r.res, me: r.pid === p || undefined }));
  return json({ top, me, total: tot, cc: ccOf(req) || undefined }, 200, { 'Cache-Control': 'no-store' });
}

async function start(env, req) {
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  let q;
  try { q = JSON.parse(await req.text()); } catch (e) { return err('json'); }
  if (!q || !seedOk(q.seed)) return err('seed');
  return json({ tok: await sign(env, q.seed, Math.floor(Date.now())) });
}

// Endless: keep the better of the stored and the new score; name and country follow the latest
// post. Nothing to write if nothing changes (old: the row as read before; the batch itself does
// not depend on it, so a stale read costs nothing but a needless write).
function best(db, board, p, n, cc, run, at, old) {
  if (old && run.score <= old.score && old.name === n && old.cc === cc) return [];
  return [...histRow(db, board, p, -1),
    db.prepare(`INSERT INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?1,?2,?3,?4,?5,?6,'',?7)
      ON CONFLICT(board,pid) DO UPDATE SET name=excluded.name, cc=excluded.cc,
        shapes=CASE WHEN excluded.score>score THEN excluded.shapes ELSE shapes END,
        at=CASE WHEN excluded.score>score THEN excluded.at ELSE at END,
        score=MAX(score, excluded.score)`).bind(board, p, n, cc, run.score, run.shapes, at),
    ...histRow(db, board, p, 1)];
}

async function post(env, req) {
  if (+(req.headers.get('content-length') || 0) > 200000) return err('size', 413);
  let q;
  try { const t = await req.text(); if (t.length > 200000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return err('json');
  const p = typeof q.p === 'string' ? q.p : '', n = typeof q.n === 'string' ? q.n.normalize('NFC').trim().replace(/\s+/g, ' ') : '', cc = ccOf(req);
  if (!PID.test(p)) return err('player');
  if (!NAME.test(n) || blocked(env, n)) return err('name');
  if (await slow(env.RLI, ipOf(req)) || await slow(env.RL, p)) return err('slow down', 429);
  let seed;
  if (q.k === 'daily') {
    const d = q.d, now = dayNow();
    if (!Number.isInteger(d) || d < now - 1 || d > now + 1 || d < 1) return err('day');   // time zones: yesterday to tomorrow (UTC)
    seed = seedOf(d);
  } else if (q.k === 'endless') {
    if (!seedOk(q.seed)) return err('seed');
    seed = q.seed;
  } else return err('kind');
  const run = replay(q.k, seed, q.taps);
  if (typeof run === 'string') return err('run: ' + run);
  if (run.score !== q.s) return err('score mismatch');   // the game and the server disagree: never store
  if (run.exact > Math.max(5, run.hits / 4)) return err('run: machine');   // taps computed, not tapped
  const at = Date.now(), db = env.DB, get = b => db.prepare('SELECT score, at, name, cc FROM scores WHERE board=? AND pid=?').bind(b, p).first();
  let t0 = null;
  if (q.k === 'endless') {
    t0 = await issued(env, q.tok, seed);
    if (t0 === null || at - t0 > RUN_TTL) return err('token');
    if (at - t0 < run.dur * 1000 - SLACK) return err('too fast');
  }
  if (await db.prepare('SELECT 1 FROM ban WHERE pid=?').bind(p).first()) return err('banned', 403);
  if (q.k === 'daily') {
    const b = 'd' + q.d, bk = bucket(b, run.score);
    // first post of the day only: hist counts the player only if there is no row yet
    const add = c => db.prepare('INSERT INTO hist (board,cc,b,n) SELECT ?1, ?2, ?3, 1 WHERE NOT EXISTS (SELECT 1 FROM scores WHERE board=?1 AND pid=?4) ON CONFLICT(board,cc,b) DO UPDATE SET n=n+1').bind(b, c, bk, p);
    await db.batch([add(''), ...(cc ? [add(cc)] : []),
      db.prepare('INSERT OR IGNORE INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?,?,?,?,?,0,?,?)').bind(b, p, n, cc, run.score, run.res.join(''), at)]);
    bust(b);
    const row = await get(b);
    return json({ ...(await rank(db, b, row.score, row.at)), s: row.score });
  }
  const week = weekNow(t0), wb = 'w' + week;   // the week the run started in
  const q2 = [...best(db, 'e', p, n, cc, run, at, await get('e')), ...best(db, wb, p, n, cc, run, at, await get(wb))];
  if (q2.length) { await db.batch(q2); bust('e'); bust(wb); }
  const [ra, rw] = [await get('e'), await get(wb)];
  const A = await rank(db, 'e', ra.score, ra.at), Wk = await rank(db, wb, rw.score, rw.at);
  return json({ ...A, s: ra.score, week, wrank: Wk.rank, wpct: Wk.pct, wtotal: Wk.total, ws: rw.score });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const on = env.LB_OFF !== '1';
      if (req.method === 'GET' && url.pathname === '/ping') return json({ on }, 200, { 'Cache-Control': 'no-store' });
      if (!on) return err('off', 503);
      if (req.method === 'GET' && url.pathname === '/top') return await top(env, req, url);
      if (req.method === 'POST' && url.pathname === '/start') return await start(env, req);
      if (req.method === 'POST' && url.pathname === '/post') return await post(env, req);
      return err('not found', 404);
    } catch (e) { return err('server', 500); }
  },
};
