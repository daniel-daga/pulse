// Pulse leaderboard: a Cloudflare Worker with a D1 database (see server/README.md).
//   GET  /top?b=d12|e[&p=<pid>]  -> {top:[{n,s,r,h}], me:{rank,s}|null, total}
//   POST /post {p, n, k:'daily'|'endless', d?, seed?, taps, s} -> {rank, total, s}
// The server never trusts a score: it replays the tap times against the same rules as the game and
// stores what it computes. Daily: the first post per player counts. Endless: best post per player.
import { replay, seedOf, dayNow } from './replay.js';

const TOP = 50;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,13}$/u;
const PID = /^[0-9a-f]{32}$/;

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200, extra = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json', ...cors, ...extra } });
const err = (m, st = 400) => json({ error: m }, st);

async function rank(db, board, score, at) {
  const r = await db.prepare('SELECT (SELECT COUNT(*) FROM scores WHERE board=?1 AND (score>?2 OR (score=?2 AND at<?3)))+1 AS rank, (SELECT COUNT(*) FROM scores WHERE board=?1) AS total').bind(board, score, at).first();
  return { rank: r.rank, total: r.total };
}

async function top(env, url) {
  const b = url.searchParams.get('b') || '', p = url.searchParams.get('p') || '';
  if (!/^(d[1-9]\d{0,5}|e)$/.test(b)) return err('board');
  const { results } = await env.DB.prepare('SELECT name, score, shapes, res, pid FROM scores WHERE board=? ORDER BY score DESC, at LIMIT ?').bind(b, TOP).all();
  let me = null, total = 0;
  if (PID.test(p)) {
    const row = await env.DB.prepare('SELECT score, at FROM scores WHERE board=? AND pid=?').bind(b, p).first();
    if (row) me = { ...(await rank(env.DB, b, row.score, row.at)), s: row.score };
  }
  if (me) total = me.total; else total = (await env.DB.prepare('SELECT COUNT(*) AS c FROM scores WHERE board=?').bind(b).first()).c;
  if (me) delete me.total;
  const top = results.map(r => ({ n: r.name, s: r.score, h: r.shapes, r: r.res, me: r.pid === p || undefined }));
  return json({ top, me, total }, 200, { 'Cache-Control': 'no-store' });
}

async function post(env, req) {
  let q;
  try { const t = await req.text(); if (t.length > 200000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  const p = q.p, n = typeof q.n === 'string' ? q.n.trim().replace(/\s+/g, ' ') : '';
  if (!PID.test(p || '')) return err('player');
  if (!NAME.test(n)) return err('name');
  if (env.RL) { const { success } = await env.RL.limit({ key: p }); if (!success) return err('slow down', 429); }
  let board, seed;
  if (q.k === 'daily') {
    const d = q.d, now = dayNow();
    if (!Number.isInteger(d) || d < now - 1 || d > now + 1 || d < 1) return err('day');   // time zones: yesterday to tomorrow (UTC)
    board = 'd' + d; seed = seedOf(d);
  } else if (q.k === 'endless') {
    if (!Number.isInteger(q.seed) || q.seed < 1 || q.seed > 0xffffffff) return err('seed');
    board = 'e'; seed = q.seed;
  } else return err('kind');
  const run = replay(q.k, seed, q.taps);
  if (typeof run === 'string') return err('run: ' + run);
  if (run.score !== q.s) return err('score mismatch');   // the game and the server disagree: never store
  const at = Date.now(), db = env.DB, res = q.k === 'daily' ? run.res.join('') : '';
  if (q.k === 'daily') {
    await db.prepare('INSERT OR IGNORE INTO scores (board,pid,name,score,shapes,res,at) VALUES (?,?,?,?,?,?,?)').bind(board, p, n, run.score, 0, res, at).run();
  } else {
    await db.prepare(`INSERT INTO scores (board,pid,name,score,shapes,res,at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(board,pid) DO UPDATE SET name=excluded.name,
        score=CASE WHEN excluded.score>score THEN excluded.score ELSE score END,
        shapes=CASE WHEN excluded.score>score THEN excluded.shapes ELSE shapes END,
        at=CASE WHEN excluded.score>score THEN excluded.at ELSE at END`).bind(board, p, n, run.score, run.shapes, res, at).run();
  }
  const row = await db.prepare('SELECT score, at FROM scores WHERE board=? AND pid=?').bind(board, p).first();
  return json({ ...(await rank(db, board, row.score, row.at)), s: row.score });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method === 'GET' && url.pathname === '/top') return await top(env, url);
      if (req.method === 'POST' && url.pathname === '/post') return await post(env, req);
      return err('not found', 404);
    } catch (e) { return err('server', 500); }
  },
};
