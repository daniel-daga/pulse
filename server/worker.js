// Pulse leaderboard: a Cloudflare Worker with a D1 database (see server/README.md).
//   GET  /ping -> {on} (health check; the game does not call it). LB_OFF="1" (wrangler.toml [vars]):
//        on is false and /top and /post answer 503 {error:'off'}
//   GET  /top?b=d12|w3|e[&c=AT][&p=<pid>]  -> {top:[{n,c,s,h,r,me}], me:{rank,s,c}|null, total, cc}
//        c filters to one country; cc is the caller's country as Cloudflare sees it
//   POST /post {p, n, k:'daily'|'endless', d?, seed?, taps, s}
//        daily -> {rank, total, s}; endless -> {rank, total, s, week, wrank, wtotal, ws}
// The server never trusts a score: it replays the tap times against the same rules as the game and
// stores what it computes. Daily: the first post per player counts. Endless: best post per player,
// all time ('e') and this week ('w<N>').
import { replay, seedOf, dayNow } from './replay.js';

const TOP = 50;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,13}$/u;
const PID = /^[0-9a-f]{32}$/;
const WEEK0 = Date.UTC(2026, 11, 7);   // Monday; week 1
const weekNow = (now = Date.now()) => Math.floor((now - WEEK0) / 6048e5) + 1;
// country of the request; T1 (Tor) and XX (unknown) count as none
const ccOf = req => { const c = req.cf && req.cf.country; return /^[A-Z]{2}$/.test(c || '') && c !== 'T1' && c !== 'XX' ? c : ''; };

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200, extra = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json', ...cors, ...extra } });
const err = (m, st = 400) => json({ error: m }, st);

// rank of a score on a board (ties: earlier first), optionally within one country
async function rank(db, board, score, at, cc = '') {
  const f = cc ? ' AND cc=?4' : '', args = cc ? [board, score, at, cc] : [board, score, at];
  const r = await db.prepare(`SELECT (SELECT COUNT(*) FROM scores WHERE board=?1${f} AND (score>?2 OR (score=?2 AND at<?3)))+1 AS rank, (SELECT COUNT(*) FROM scores WHERE board=?1${f}) AS total`).bind(...args).first();
  return { rank: r.rank, total: r.total };
}

async function top(env, req, url) {
  const b = url.searchParams.get('b') || '', p = url.searchParams.get('p') || '', c = url.searchParams.get('c') || '';
  if (!/^([dw][1-9]\d{0,5}|e)$/.test(b)) return err('board');
  if (c && !/^[A-Z]{2}$/.test(c)) return err('country');
  const f = c ? ' AND cc=?' : '', args = c ? [b, c, TOP] : [b, TOP];
  const { results } = await env.DB.prepare(`SELECT name, cc, score, shapes, res, pid FROM scores WHERE board=?${f} ORDER BY score DESC, at LIMIT ?`).bind(...args).all();
  let me = null, total;
  const row = PID.test(p) ? await env.DB.prepare('SELECT score, at, cc FROM scores WHERE board=? AND pid=?').bind(b, p).first() : null;
  if (row && (!c || row.cc === c)) { const r = await rank(env.DB, b, row.score, row.at, c); me = { rank: r.rank, s: row.score, c: row.cc }; total = r.total; }
  else total = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM scores WHERE board=?${f}`).bind(...args.slice(0, -1)).first()).n;
  const top = results.map(r => ({ n: r.name, c: r.cc || undefined, s: r.score, h: r.shapes, r: r.res, me: r.pid === p || undefined }));
  return json({ top, me, total, cc: ccOf(req) || undefined }, 200, { 'Cache-Control': 'no-store' });
}

// keep the better of the stored and the new Endless score; the name and country always follow the latest post
const BEST = `INSERT INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?,?,?,?,?,?,'',?)
  ON CONFLICT(board,pid) DO UPDATE SET name=excluded.name, cc=excluded.cc,
    shapes=CASE WHEN excluded.score>score THEN excluded.shapes ELSE shapes END,
    at=CASE WHEN excluded.score>score THEN excluded.at ELSE at END,
    score=CASE WHEN excluded.score>score THEN excluded.score ELSE score END`;

async function post(env, req) {
  let q;
  try { const t = await req.text(); if (t.length > 200000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  const p = q.p, n = typeof q.n === 'string' ? q.n.trim().replace(/\s+/g, ' ') : '', cc = ccOf(req);
  if (!PID.test(p || '')) return err('player');
  if (!NAME.test(n)) return err('name');
  if (env.RL) { const { success } = await env.RL.limit({ key: p }); if (!success) return err('slow down', 429); }
  let seed;
  if (q.k === 'daily') {
    const d = q.d, now = dayNow();
    if (!Number.isInteger(d) || d < now - 1 || d > now + 1 || d < 1) return err('day');   // time zones: yesterday to tomorrow (UTC)
    seed = seedOf(d);
  } else if (q.k === 'endless') {
    if (!Number.isInteger(q.seed) || q.seed < 1 || q.seed > 0xffffffff) return err('seed');
    seed = q.seed;
  } else return err('kind');
  const run = replay(q.k, seed, q.taps);
  if (typeof run === 'string') return err('run: ' + run);
  if (run.score !== q.s) return err('score mismatch');   // the game and the server disagree: never store
  const at = Date.now(), db = env.DB, get = b => db.prepare('SELECT score, at FROM scores WHERE board=? AND pid=?').bind(b, p).first();
  if (q.k === 'daily') {
    const b = 'd' + q.d;
    await db.prepare('INSERT OR IGNORE INTO scores (board,pid,name,cc,score,shapes,res,at) VALUES (?,?,?,?,?,0,?,?)').bind(b, p, n, cc, run.score, run.res.join(''), at).run();
    const row = await get(b);
    return json({ ...(await rank(db, b, row.score, row.at)), s: row.score });
  }
  const week = weekNow(), wb = 'w' + week;
  await db.batch([db.prepare(BEST).bind('e', p, n, cc, run.score, run.shapes, at), db.prepare(BEST).bind(wb, p, n, cc, run.score, run.shapes, at)]);
  const [ra, rw] = [await get('e'), await get(wb)];
  const A = await rank(db, 'e', ra.score, ra.at), Wk = await rank(db, wb, rw.score, rw.at);
  return json({ ...A, s: ra.score, week, wrank: Wk.rank, wtotal: Wk.total, ws: rw.score });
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
      if (req.method === 'POST' && url.pathname === '/post') return await post(env, req);
      return err('not found', 404);
    } catch (e) { return err('server', 500); }
  },
};
