// Pulse leaderboard: a Cloudflare Worker with a D1 database (see server/README.md).
//   GET  /ping -> {on} (health check; the game does not call it). LB_OFF="1" (wrangler.toml [vars]):
//        on is false and the other routes answer 503 {error:'off'}
//   GET  /top?b=d12|w3|e|c<id>[&c=AT]  -> {top:[{n,c,s,h,r,me,k,x,o,m}], me:null, total, cc}. Endless
//        rows that can be challenged carry k (the row's key for /chal) and, once challengers took it
//        on, x: [tried, beat]; on a challenge board o marks the run challenged. m: the mutators of an
//        Endless row's best run (left out if none).
//   POST /top {b, c?, p} -> the same with the player's own row (me:{rank,pct,s,c}, top[].me). The
//        player id goes in the body, never in a URL (URLs end up in logs, and the id is the key to
//        /forget); a p in the query string is ignored. c filters to one country; cc is the caller's
//        country as Cloudflare sees it. me carries k, x and m as well.
//   POST /chal {b, r, p?}, {p, seed} or {id, p?} -> {id, n, c, s, h, seed, m, tried, beat, mine}: a
//        challenge. With b and r (an Endless board and a row's k from /top) the challenge of the run
//        that row holds, with p and seed that of the player's own posted run with that seed,
//        made on first use (a copy of the run as it is now, its board 'c<id>' starts with that row);
//        with id the challenge itself (the link ?c=<id>). mine: p is the player challenged. A row
//        hidden from others (flag) can only be challenged by its own player, and its challenge is theirs
//        alone: to anyone else /chal, /start {c}, /post and its board in /top answer 404 'gone', as if
//        it were not there (so a hidden score can't be spread by its link). 404 'gone' too if the row
//        or the challenge is not there (any more).
//   Challenges: everyone plays the same shapes (the run's seed and mutators m), the first post per
//        player counts (like the Daily), the run challenged can't be beaten by its own player. Challenge
//        runs never count for the Endless boards: the seed is known, so they can be practised.
//   POST /start {m?} -> {seed, tok}: the seed of an Endless run, picked here at random (never by the game,
//        so nobody can choose a seed or play the same one again to learn it), and tok, which signs the
//        seed, the time and the run's mutators m (bits, see MB in index.html; missing or invalid = none).
//        An opted-in game asks ahead of its next Endless run. A post of that run must carry tok and the
//        same m, arrive no sooner than the run can have taken after it was issued and within RUN_TTL,
//        and counts for the week it was issued in. With {c: id} in the body: the seed of that
//        challenge and a token for it (signed 'c|', so it can't post to the Endless boards).
//   POST /post {p, n, ts, k:'daily'|'endless'|'chal', d?, seed?, c?, tok?, m?, taps, s}: ts is a fresh Cloudflare
//        Turnstile token (single use, 5 min), checked with the secret TS_SECRET: every post needs a
//        browser that passed the check just before, so a bot can't post on its own. 403 {error:'human'}
//        if it fails; the game keeps the run and tries again with a new token. The token must come from
//        a page on one of the TS_HOSTS (wrangler.toml; empty = any, for local tests with the dummy keys).
//        daily -> {rank, pct, total, s}; endless -> {rank, pct, total, s, week, wrank, wpct, wtotal, ws};
//        chal (c: the challenge's id, tok from /start {c}) -> {rank, pct, total, s, os, tried, beat}:
//        os is the score challenged
//   rank is exact up to EXACT; beyond it rank is null and pct says "top pct %" (from the hist table).
//   503 {error:'busy'}: today's write budget (LB_WRITES) is spent; the game keeps the run and retries.
//   POST /forget {p} -> {gone}: deletes every row of that player (GDPR Art. 17, the game's "Delete my
//        scores"). The player id is the only key: it never leaves the player's browser except to here
//        and is never in an answer, so knowing it is the proof.
//   POST /stat {k:'d'|'e', v, n, lv?, end?, s:{kind:[taps, Perfect, Great, Okay, Miss, timed, ms, ams]}}
//        -> {ok}: opt-in play statistics (the game's switch "Share anonymous stats", off by default, not
//        tied to the leaderboard name). One finished run without mutators, summed per kind of shape
//        (the game's ST.k for that run). Added to the stat table: sums per UTC day, mode, v (Endless: the
//        run's rules bits; Daily: its number) and kind, never a row per run; no player id, name or
//        country. 'busy' like a post. No Turnstile: nothing here is shown to anyone, the sums are only
//        read by the owner (README, Statistics), and the rate limits and write budget hold a flood.
// Retention (scheduled(), cron in wrangler.toml, daily): Daily boards older than KEEP_D days,
// weekly Endless boards older than KEEP_W weeks and challenges older than KEEP_C days are deleted
// with their boards and hist rows; the all-time board
// stays until its player deletes it. Statistics (stat) go after KEEP_S days. The ban table is kept (it holds no name).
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
const KEEP_D = 90, KEEP_W = 13, KEEP_C = 90, KEEP_S = 400;   // retention: Daily boards (days), weekly boards (weeks), challenges, statistics (days)
const WRITES = 90000;       // rows written a UTC day (LB_WRITES overrides), under D1 Free's 100,000
// rows written per scores row (table, primary key, 3 indexes) and per hist row (table, primary key);
// a Daily post: budget + 2 hist + 1 score, an Endless post: budget + 2 boards of (1 score + 4 hist)
// a challenge: budget + chal row (table, primary key, 2 indexes) + its board's first row; a challenge
// post: budget + 1 score + 2 hist + the counters
const W_ROW = 5, W_HIST = 2, W_DAILY = 1 + 2 * W_HIST + W_ROW, W_ENDLESS = 1 + 2 * (W_ROW + 4 * W_HIST);
const W_CHROW = 4, W_CHAL = 1 + W_CHROW + W_ROW + 2 * W_HIST, W_CPOST = 1 + W_ROW + 2 * W_HIST + 1;
// a /stat post: budget + per row of stat (one per kind, the run's '*', an Endless run's level) W_STAT
const W_STAT = 2;
const SWEEP = 4000;         // most scores rows one sweep deletes; a bigger backlog goes on the next days
const SWEEP_DAYS = 28;      // how far back past KEEP_D/KEEP_W the sweep looks for boards left over
const NAME = /^(?!.*\p{M}{3})[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]{1,13}$/u;
const PID = /^[0-9a-f]{32}$/;
const CID = /^[\w-]{8}$/;   // a challenge's id: 6 random bytes, base64url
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
// A challenge run's token signs 'c|<id>|seed|ms' instead: it is for that challenge only, never for
// the Endless boards (its seed is known to everyone who opens the challenge; its mutators are the
// challenge's, so the token need not sign them).
const msg = (seed, t, m, c) => enc.encode(c ? 'c|' + c + '|' + seed + '|' + t : 'r|' + seed + '|' + t + (m ? '|' + m : ''));
const sign = async (env, seed, t, m = 0, c = '') => t + '.' + b64(await crypto.subtle.sign('HMAC', await key(env), msg(seed, t, m, c)));
// issue time of a valid token for this seed and these mutators (or this challenge), else null
async function issued(env, tok, seed, mu = 0, c = '') {
  const m = /^(\d{13})\.([\w-]{43})$/.exec(typeof tok === 'string' ? tok : '');
  if (!m) return null;
  return await crypto.subtle.verify('HMAC', await key(env), unb64(m[2]), msg(seed, m[1], mu, c)) ? +m[1] : null;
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
// a row as /top reads it, with its challenge counters if it has a challenge; link(): what an answer
// shows of that (k: the key /chal takes, for an Endless row with a seed; x: [tried, beat])
const ROW = 's.name, s.cc, s.score, s.shapes, s.res, s.pid, s.at, s.rowid AS k, s.seed, s.mut, x.tried, x.beat';
// k, x: see above; m: the row's mutators (of its best run), left out if none
const link = r => ({ k: r.seed != null && r.k != null ? r.k : undefined, x: r.tried ? [r.tried, r.beat] : undefined, m: r.mut || undefined });
// top lists per isolate, so a busy leaderboard does not read the same 50 rows again and again
const CACHE = new Map();
const bust = board => { for (const k of CACHE.keys()) if (k.startsWith(board + '|')) CACHE.delete(k); };

// q: {b, c, p} from the query string (GET, no p) or the body (POST)
async function top(env, req, q) {
  const str = v => typeof v === 'string' ? v : '', b = str(q.b), p = str(q.p), c = str(q.c);
  const m = /^([dw])([1-9]\d{0,5})$/.exec(b), ch = b[0] === 'c' && CID.test(b.slice(1));
  if (b !== 'e' && !ch && (!m || +m[2] > (m[1] === 'd' ? dayNow() + 1 : weekNow()))) return err('board');
  if (c && !/^[A-Z]{2}$/.test(c)) return err('country');
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  const key = b + '|' + c, now = Date.now();
  let hit = CACHE.get(key);
  if (!hit || now - hit.t > TTL) {
    const f = c ? ' AND cc=?' : '', args = c ? [b, c, TOP] : [b, TOP];
    const { results } = await env.DB.prepare(`SELECT ${ROW} FROM scores s LEFT JOIN chal x ON x.pid=s.pid AND x.seed=s.seed WHERE s.board=?${f.replace('cc', 's.cc')} AND s.flag=0 ORDER BY s.score DESC, s.at LIMIT ?`).bind(...args).all();
    const x = ch ? await env.DB.prepare('SELECT pid, flag FROM chal WHERE id=?').bind(b.slice(1)).first() : null;
    hit = { t: now, rows: results, own: x ? x.pid : null, hid: !!(x && x.flag), total: await total(env.DB, b, c) };
    if (CACHE.size >= MAXC) for (const [k, v] of CACHE) if (now - v.t > TTL) CACHE.delete(k);
    if (CACHE.size >= MAXC) CACHE.clear();
    CACHE.set(key, hit);
  }
  if (hit.hid && p !== hit.own) return err('gone', 404);   // a hidden run's challenge: its player's alone (shown())
  let me = null, tot = Math.max(hit.total, hit.rows.length), rows = hit.rows;
  if (PID.test(p)) {
    const i = rows.findIndex(r => r.pid === p);   // in the top list: the rank is its place there
    if (i >= 0) me = { rank: i + 1, pct: null, s: rows[i].score, c: rows[i].cc, ...link(rows[i]) };
    else {
      const row = await env.DB.prepare(`SELECT ${ROW}, s.flag FROM scores s LEFT JOIN chal x ON x.pid=s.pid AND x.seed=s.seed WHERE s.board=? AND s.pid=?`).bind(b, p).first();
      if (row && (!c || row.cc === c)) {
        if (row.flag) {   // hidden: its player alone sees it, in the top list at the place it would have
          let j = rows.findIndex(r => r.score < row.score || (r.score === row.score && r.at > row.at));
          if (j < 0 && rows.length < TOP) j = rows.length;
          if (j >= 0) { rows = [...rows.slice(0, j), { ...row, pid: p }, ...rows.slice(j)].slice(0, TOP); me = { rank: j + 1, pct: null, s: row.score, c: row.cc, ...link(row) }; tot = Math.max(hit.total + 1, rows.length); }
        }
        if (!me) { const r = await rank(env.DB, b, row.score, row.at, c, hit.total, row.flag); me = { rank: r.rank, pct: r.pct, s: row.score, c: row.cc, ...link(row) }; tot = r.total; }
      }
    }
  }
  const top = rows.map(r => ({ n: r.name, c: r.cc || undefined, s: r.score, h: r.shapes, r: r.res, me: r.pid === p || undefined, o: (hit.own && r.pid === hit.own) || undefined, ...link(r) }));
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
  let q = null;
  try { const t = await req.text(); if (t.length <= 1000) q = JSON.parse(t); } catch (e) { q = null; }
  if (q && typeof q === 'object' && typeof q.c === 'string') {   // a challenge: its seed, a token for it alone
    if (!CID.test(q.c)) return err('gone', 404);
    const x = await env.DB.prepare('SELECT seed, flag FROM chal WHERE id=?').bind(q.c).first();
    if (!x || x.flag) return err('gone', 404);   // hidden: its own player can't play it, nobody else sees it
    return json({ seed: x.seed, tok: await sign(env, x.seed, Math.floor(Date.now()), 0, q.c) });
  }
  const m = q && mutOk(q.m) ? q.m : 0;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  return json({ seed, tok: await sign(env, seed, Math.floor(Date.now()), m) });
}

// a challenge as the game shows it
const chalOut = (x, p) => ({ id: x.id, n: x.name, c: x.cc || undefined, s: x.score, h: x.shapes, seed: x.seed, m: x.mut || undefined, tried: x.tried, beat: x.beat, mine: (PID.test(p) && p === x.pid) || undefined });
// a challenge of a hidden run (flag, copied from the row; moderation sets it too) exists for its player only
const shown = (x, p) => !x.flag || x.pid === p;
async function chal(env, req) {
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  let q;
  try { const t = await req.text(); if (t.length > 1000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return err('json');
  const p = typeof q.p === 'string' ? q.p : '', db = env.DB, get = id => db.prepare('SELECT * FROM chal WHERE id=?').bind(id).first();
  if (q.id !== undefined) {
    const x = typeof q.id === 'string' && CID.test(q.id) ? await get(q.id) : null;
    return x && shown(x, p) ? json(chalOut(x, p)) : err('gone', 404);
  }
  let row;
  if (q.seed !== undefined) {
    // the player's own run, by its seed (the end screen's "Challenge friends"): their row of it on the
    // all-time board or of this or last week; the player id is the proof it is theirs
    if (!PID.test(p) || !seedOk(q.seed)) return err('gone', 404);
    const w = weekNow();
    row = await db.prepare("SELECT pid, name, cc, score, shapes, flag, seed, mut FROM scores WHERE board IN ('e', ?3, ?4) AND pid=?1 AND seed=?2 LIMIT 1").bind(p, q.seed, 'w' + w, 'w' + (w - 1)).first();
  } else {
    const b = typeof q.b === 'string' ? q.b : '', r = q.r;
    const m = /^w([1-9]\d{0,5})$/.exec(b);
    if (b !== 'e' && (!m || +m[1] > weekNow())) return err('board');
    if (!Number.isInteger(r) || r < 1) return err('gone', 404);
    row = await db.prepare('SELECT pid, name, cc, score, shapes, flag, seed, mut FROM scores WHERE rowid=? AND board=?').bind(r, b).first();
  }
  // a hidden row: only its own player sees it, so only they can challenge it (others: as if not there)
  if (!row || row.seed == null || (row.flag && row.pid !== p)) return err('gone', 404);
  let x = await db.prepare('SELECT * FROM chal WHERE pid=? AND seed=?').bind(row.pid, row.seed).first();
  if (!x) {
    if (await slow(env.RLP, ipOf(req))) return err('slow down', 429);
    const at = Date.now();
    if (!(await spend(env, at, W_CHAL))) return err('busy', 503);
    const id = b64(crypto.getRandomValues(new Uint8Array(6))), cb = 'c' + id;
    // two players making the same challenge at once: the unique (pid, seed) keeps one, and its board
    // gets the run challenged only if this insert won (the row is read from chal itself)
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO chal (id,pid,seed,name,cc,score,shapes,flag,at,mut) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, row.pid, row.seed, row.name, row.cc, row.score, row.shapes, row.flag, at, row.mut),
      db.prepare("INSERT OR IGNORE INTO scores (board,pid,name,cc,score,shapes,res,at,flag) SELECT ?1, pid, name, cc, score, shapes, '', at, flag FROM chal WHERE id=?2").bind(cb, id),
      ...histRow(db, cb, row.pid, 1)]);
    x = await db.prepare('SELECT * FROM chal WHERE pid=? AND seed=?').bind(row.pid, row.seed).first();
  }
  return shown(x, p) ? json(chalOut(x, p)) : err('gone', 404);
}

// Endless: keep the better of the stored and the new score, with its flag and spread; name and
// country follow the latest post. Nothing to write if nothing changes (old: the row as read before;
// the batch itself does not depend on it, so a stale read costs nothing but a needless write).
function best(db, board, p, n, cc, run, flag, at, old) {
  if (old && run.score <= old.score && old.name === n && old.cc === cc) return [];
  const better = c => `${c}=CASE WHEN excluded.score>score THEN excluded.${c} ELSE ${c} END`;
  return [...histRow(db, board, p, -1),
    db.prepare(`INSERT INTO scores (board,pid,name,cc,score,shapes,res,at,flag,spread,seed,mut) VALUES (?1,?2,?3,?4,?5,?6,'',?7,?8,?9,?10,?11)
      ON CONFLICT(board,pid) DO UPDATE SET name=excluded.name, cc=excluded.cc,
        ${['shapes', 'at', 'flag', 'spread', 'seed', 'mut'].map(better).join(', ')},
        score=MAX(score, excluded.score)`).bind(board, p, n, cc, run.score, run.shapes, at, flag, run.spread, run.seed, run.mut),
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
  let seed, x = null;
  if (q.k === 'chal') {
    x = typeof q.c === 'string' && CID.test(q.c) ? await env.DB.prepare('SELECT * FROM chal WHERE id=?').bind(q.c).first() : null;
    if (!x || x.flag) return err('gone');   // hidden: as if not there (shown())
    seed = x.seed;
  } else if (q.k === 'daily') {
    const d = q.d, now = dayNow();
    if (!Number.isInteger(d) || d < now - 1 || d > now + 1 || d < 1) return err('day');   // time zones: yesterday to tomorrow (UTC)
    seed = seedOf(d);
  } else if (q.k === 'endless') {
    if (!seedOk(q.seed)) return err('seed');
    seed = q.seed;
  } else return err('kind');
  // mutators: Endless only; a challenge plays the ones of the run challenged
  const mu = x ? x.mut : q.k === 'endless' && q.m !== undefined ? q.m : 0;
  if (!mutOk(mu) || q.k === 'daily' && q.m !== undefined && q.m !== 0) return err('mutators');
  const run = replay(q.k === 'chal' ? 'endless' : q.k, seed, q.taps, mu);
  if (typeof run === 'string') return err('run: ' + run);
  if (run.score !== q.s) return err('score mismatch');   // the game and the server disagree: never store
  const h = await human(env, q.ts);
  if (h === null) return err('server', 500);
  if (!h) return err('human', 403);
  const at = Date.now(), db = env.DB, get = b => db.prepare('SELECT score, at, name, cc, flag FROM scores WHERE board=? AND pid=?').bind(b, p).first();
  let flag = (run.exact > Math.max(5, run.hits / 4) ? F_EXACT : 0) | (run.spread !== null && run.spread < SPREAD ? F_STEADY : 0);
  let t0 = null;
  if (q.k !== 'daily') {
    t0 = await issued(env, q.tok, seed, mu, x ? x.id : '');
    if (t0 === null || at - t0 > RUN_TTL) return err('token');
    if (at - t0 < run.dur * 1000 - SLACK) flag |= F_FAST;
  }
  if (await db.prepare('SELECT 1 FROM ban WHERE pid=?').bind(p).first()) flag |= F_BAN;
  if (!(await spend(env, at, q.k === 'daily' ? W_DAILY : x ? W_CPOST : W_ENDLESS))) return err('busy', 503);
  if (x) {
    // first post per player only, as in the Daily (the run challenged is its player's row already).
    // Counters and hist count it only if there is no row yet and it is shown; all read before the
    // insert, in the same batch
    const b = 'c' + x.id, bk = bucket(b, run.score), first = 'NOT EXISTS (SELECT 1 FROM scores WHERE board=?1 AND pid=?2)';
    const add = c => db.prepare(`INSERT INTO hist (board,cc,b,n) SELECT ?1, ?3, ?4, 1 WHERE ?5=0 AND ${first} ON CONFLICT(board,cc,b) DO UPDATE SET n=n+1`).bind(b, p, c, bk, flag);
    await db.batch([add(''), ...(cc ? [add(cc)] : []),
      db.prepare(`UPDATE chal SET tried=tried+1, beat=beat+(?3>score) WHERE id=?4 AND ?5=0 AND ${first}`).bind(b, p, run.score, x.id, flag),
      db.prepare('INSERT OR IGNORE INTO scores (board,pid,name,cc,score,shapes,res,at,flag,spread) VALUES (?,?,?,?,?,?,\'\',?,?,?)').bind(b, p, n, cc, run.score, run.shapes, at, flag, run.spread)]);
    bust(b);
    const [row, y] = [await get(b), await db.prepare('SELECT tried, beat FROM chal WHERE id=?').bind(x.id).first()];
    return json({ ...(await rank(db, b, row.score, row.at, '', null, row.flag)), s: row.score, os: x.score, tried: y ? y.tried : 0, beat: y ? y.beat : 0 });
  }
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
  run.seed = seed; run.mut = mu;
  const week = weekNow(t0), wb = 'w' + week;   // the week the run started in
  const q2 = [...best(db, 'e', p, n, cc, run, flag, at, await get('e')), ...best(db, wb, p, n, cc, run, flag, at, await get(wb))];
  if (q2.length) { await db.batch(q2); bust('e'); bust(wb); }
  const [ra, rw] = [await get('e'), await get(wb)];
  const A = await rank(db, 'e', ra.score, ra.at, '', null, ra.flag), Wk = await rank(db, wb, rw.score, rw.at, '', null, rw.flag);
  return json({ ...A, s: ra.score, week, wrank: Wk.rank, wpct: Wk.pct, wtotal: Wk.total, ws: rw.score });
}

// a player deletes everything they posted: each shown row leaves hist first, in the same batch. With
// it go their challenges (copies of their runs) and those challenges' boards; a first try of theirs on
// someone else's challenge leaves its counters first.
async function forget(env, req) {
  if (await slow(env.RLI, ipOf(req))) return err('slow down', 429);
  let q;
  try { q = JSON.parse(await req.text()); } catch (e) { return err('json'); }
  const p = q && typeof q.p === 'string' ? q.p : '';
  if (!PID.test(p)) return err('player');
  const db = env.DB, { results } = await db.prepare('SELECT board FROM scores WHERE pid=?').bind(p).all();
  const { results: own } = await db.prepare('SELECT id FROM chal WHERE pid=?').bind(p).all();
  const mine = new Set(own.map(x => 'c' + x.id));
  // their first tries on others' challenges, while still shown: out of tried, and of beat if higher
  const tries = results.filter(r => r.board[0] === 'c' && !mine.has(r.board)).map(r => db.prepare(
    'UPDATE chal SET tried=tried-1, beat=beat-((SELECT score FROM scores WHERE board=?1 AND pid=?2)>score) WHERE id=?3 AND pid<>?2 AND EXISTS (SELECT 1 FROM scores WHERE board=?1 AND pid=?2 AND flag=0)').bind(r.board, p, r.board.slice(1)));
  if (results.length || own.length) {
    const out = await db.batch([...tries, ...results.flatMap(r => histRow(db, r.board, p, -1)), db.prepare('DELETE FROM scores WHERE pid=?').bind(p),
      ...[...mine].flatMap(b => [db.prepare('DELETE FROM scores WHERE board=?').bind(b), db.prepare('DELETE FROM hist WHERE board=?').bind(b)]),
      db.prepare('DELETE FROM chal WHERE pid=?').bind(p)]);
    for (const r of results) bust(r.board);
    for (const b of mine) bust(b);
    const others = out.slice(-1 - 2 * mine.size, -1).filter((_, i) => i % 2 === 0).reduce((a, o) => a + (o.meta.changes || 0), 0);
    await spend(env, Date.now(), (results.length + others) * (W_ROW + 2 * W_HIST) + own.length * W_CHROW + tries.length, true);
  }
  return json({ gone: results.length });
}

// /stat: kinds of shape (the game's kOf(): the PT keys, 'in' plain, 'wob' the old Wobble)
const KINDS = new Set(['in', 'out', 'wob', 'tick', 'ghost', 'salvo', 'sp', 'no', 'lock', 'bnc', 'br']);
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
// a kind's sums for one run: taps = Perfect + Great + Okay + Miss, timed taps at most taps, ms off
// (signed, then absolute) within 2 s a timed tap
const sumOk = a => Array.isArray(a) && a.length === 8 && a.slice(0, 6).every(v => int(v, 5000)) && a[1] + a[2] + a[3] + a[4] === a[0] && a[0] > 0 && a[5] <= a[0] &&
  [a[6], a[7]].every(Number.isFinite) && Math.abs(a[6]) <= a[7] + 1e-6 && a[7] <= a[5] * 2000;
async function stat(env, req) {
  if (await slow(env.RLI, ipOf(req)) || await slow(env.RLP, ipOf(req))) return err('slow down', 429);
  let q;
  try { const t = await req.text(); if (t.length > 4000) return err('size', 413); q = JSON.parse(t); } catch (e) { return err('json'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return err('json');
  const { k, v, n, lv, end, s } = q, e = k === 'e';
  if ((k !== 'd' && !e) || !int(v, 2 ** 31) || !int(n, 5000) || !s || typeof s !== 'object' || Array.isArray(s)) return err('stat');
  const ks = Object.keys(s);
  if (!ks.length || ks.some(x => !KINDS.has(x) || !sumOk(s[x]))) return err('stat');
  if (e ? !int(lv, 500) || lv < 1 || (end !== undefined && !KINDS.has(end)) : lv !== undefined || end !== undefined) return err('stat');
  const now = Date.now(), day = Math.floor(now / 864e5), rows = ks.length + 1 + (e ? 1 : 0);
  if (!await spend(env, now, 1 + rows * W_STAT)) return err('busy', 503);
  const db = env.DB, up = (kind, a, ends = 0) => db.prepare(`INSERT INTO stat (day,mode,v,kind,runs,taps,p,g,o,miss,timed,ms,ams,ends) VALUES (?1,?2,?3,?4,1,?5,?6,?7,?8,?9,?10,?11,?12,?13)
    ON CONFLICT(day,mode,v,kind) DO UPDATE SET runs=runs+1, taps=taps+?5, p=p+?6, g=g+?7, o=o+?8, miss=miss+?9, timed=timed+?10, ms=ms+?11, ams=ams+?12, ends=ends+?13`)
    .bind(day, k, v, kind, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], ends);
  // the whole run ('*'): taps = its shapes (n), the grades of all its taps; an Endless run's level ('lv<N>')
  const all = [n, 1, 2, 3, 4, 5, 6, 7].map((_, i) => i ? ks.reduce((t, x) => t + s[x][i], 0) : n);
  await db.batch([...ks.map(x => up(x, s[x], +(x === end))), up('*', all), ...(e ? [up('lv' + lv, [0, 0, 0, 0, 0, 0, 0, 0])] : [])]);
  return json({ ok: 1 });
}

// retention: drop old Daily and weekly boards, SWEEP_DAYS back in case runs of the cron were missed
// or a backlog is left, and challenges older than KEEP_C days with their boards. Boards by their key
// (primary key prefix), challenges by chal_at, so no query reads a whole table. Deletes at most SWEEP
// rows, and only as many as today's write budget still holds; a board's hist goes once its last row
// has, a challenge once its board is empty. One batch of five statements, never empty (D1 refuses an empty batch;
// in the first KEEP_D days the list of old boards is), so the cron stays within D1's queries per run.
async function sweep(env, now = Date.now()) {
  const db = env.DB, day = Math.floor(now / 864e5), boards = [];
  for (let i = 0; i < SWEEP_DAYS; i++) boards.push('d' + (dayNow(now) - KEEP_D - i), 'w' + (weekNow(now) - KEEP_W - Math.floor(i / 7)));
  const list = [...new Set(boards)].filter(b => +b.slice(1) >= 1), old = JSON.stringify(list), cut = now - KEEP_C * 864e5;
  const used = (await db.prepare('SELECT n FROM budget WHERE day=?').bind(day).first())?.n || 0;
  const rows = Math.max(0, Math.min(SWEEP, Math.floor((maxW(env) - used) / W_ROW) - 100));   // leave a little for hist
  // old boards: the Daily and weekly ones by name, and those of challenges made before cut (chal_at);
  // a challenge goes once its board is empty
  const OLD = `SELECT value FROM json_each(?1) UNION ALL SELECT 'c' || id FROM chal WHERE at<?3`;
  const [s, h, c, , st] = await db.batch([
    db.prepare(`DELETE FROM scores WHERE rowid IN (SELECT rowid FROM scores WHERE board IN (${OLD}) LIMIT ?2)`).bind(old, rows, cut),
    db.prepare(`DELETE FROM hist WHERE board IN (${OLD}) AND board NOT IN (SELECT board FROM scores WHERE board IN (${OLD}))`).bind(old, null, cut),
    db.prepare("DELETE FROM chal WHERE at<?1 AND NOT EXISTS (SELECT 1 FROM scores WHERE board='c' || chal.id)").bind(cut),
    db.prepare('DELETE FROM budget WHERE day<?').bind(day - 7),
    db.prepare('DELETE FROM stat WHERE day<?').bind(day - KEEP_S)]);
  const gone = s.meta.changes || 0, w = gone * W_ROW + (h.meta.changes || 0) * W_HIST + (c.meta.changes || 0) * W_CHROW + (st.meta.changes || 0) * W_STAT;
  if (w) await spend(env, now, w, true);
  if (rows && gone >= rows) console.warn('sweep: more old rows than one run deletes; the rest goes on the next days');
  if (gone) for (const b of list) bust(b);
  if (c.meta.changes) CACHE.clear();   // challenge boards gone: their names are not in list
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
      if (req.method === 'POST' && url.pathname === '/chal') return await chal(env, req);
      if (req.method === 'POST' && url.pathname === '/post') return await post(env, req);
      if (req.method === 'POST' && url.pathname === '/forget') return await forget(env, req);
      if (req.method === 'POST' && url.pathname === '/stat') return await stat(env, req);
      return err('not found', 404);
    } catch (e) { log(req.method + ' ' + url.pathname, e); return err('server', 500); }
  },
};
