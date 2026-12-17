-- One row per player and board. board: 'd<N>' (Daily #N), 'w<N>' (Endless, week N, weeks start
-- Monday 00:00 UTC, week 1 = 2026-12-07) or 'e' (Endless, all time). cc: country Cloudflare reads
-- from the request (ISO 3166 alpha-2), '' if unknown. pid is a random id the game makes on its
-- first post; no IP, no account. flag: 0 = shown; else hidden from everyone but its player (bits:
-- 1 machine-exact taps, 2 taps too steady, 4 posted too fast, 8 banned; see worker.js). spread: how
-- far the run's taps scatter, in ms (replay.js spreadOf; null under 10 taps), kept for review. seed:
-- Endless boards ('w<N>', 'e'): the seed of the run the row holds, so it can be challenged (chal), and mut its mutators.
-- 'c<id>': the boards of challenges (chal below): the run challenged (its player's row) and every
-- challenger's first try.
-- A database made before flag/spread existed: run migrate-1.sql once; one made before seed existed:
-- migrate-2.sql once; then this file.
CREATE TABLE IF NOT EXISTS scores (
  board TEXT NOT NULL,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  cc TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL,
  shapes INTEGER NOT NULL DEFAULT 0,
  res TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  flag INTEGER NOT NULL DEFAULT 0,
  spread REAL,
  seed INTEGER,
  mut INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (board, pid)
);
DROP INDEX IF EXISTS scores_rank;
DROP INDEX IF EXISTS scores_cc;
CREATE INDEX IF NOT EXISTS scores_top ON scores (board, flag, score DESC, at);
CREATE INDEX IF NOT EXISTS scores_top_cc ON scores (board, cc, flag, score DESC, at);
-- a player's rows, for /forget (deleting one's own scores)
CREATE INDEX IF NOT EXISTS scores_pid ON scores (pid);

-- Score histogram per board and country (cc '' = world), shown rows only: n players whose score falls in bucket b
-- (Daily: score/10, Endless: score/50, at most 400). Gives totals and "top N %" without reading a
-- whole board (D1 Free: 5 million rows read a day). The worker keeps it in step with scores.
CREATE TABLE IF NOT EXISTS hist (
  board TEXT NOT NULL,
  cc TEXT NOT NULL,
  b INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (board, cc, b)
);

-- Challenges: one per Endless run someone challenged (from a row of 'w<N>' or 'e'), a copy of that
-- run as it was then (its player's pid, name, country, score, shapes, flag) and its seed, so others
-- play the same shapes. id: random, public (the link ?c=<id>); board 'c<id>' in scores. tried and
-- beat: how many shown challengers took it on and how many scored more, kept by the worker. at: when
-- it was made (ms); after KEEP_C days it goes with its board.
CREATE TABLE IF NOT EXISTS chal (
  id TEXT PRIMARY KEY,
  pid TEXT NOT NULL,
  seed INTEGER NOT NULL,
  name TEXT NOT NULL,
  cc TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL,
  shapes INTEGER NOT NULL DEFAULT 0,
  flag INTEGER NOT NULL DEFAULT 0,
  tried INTEGER NOT NULL DEFAULT 0,
  beat INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  mut INTEGER NOT NULL DEFAULT 0
);
-- one challenge per run; also a player's challenges, for /forget
CREATE UNIQUE INDEX IF NOT EXISTS chal_run ON chal (pid, seed);
CREATE INDEX IF NOT EXISTS chal_at ON chal (at);

-- Banned players: their posts are stored hidden (flag 8). See README, Moderation.
CREATE TABLE IF NOT EXISTS ban (
  pid TEXT PRIMARY KEY,
  at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Rows written per UTC day (day = days since 1970-01-01, n = estimated rows written by posts, /forget
-- and the retention sweep); the worker writes no more than LB_WRITES a day, so a flood of posts can't
-- use up D1's daily writes for everyone.
CREATE TABLE IF NOT EXISTS budget (
  day INTEGER PRIMARY KEY,
  n INTEGER NOT NULL
);

-- Opt-in play statistics (POST /stat; the game's switch "Share anonymous stats", off by default): sums
-- per UTC day (days since 1970-01-01), mode ('d' Daily, 'e' Endless), v (Endless: the run's rules bits,
-- Daily: its number, so a change of the rules can be compared) and kind (the game's kOf() keys: 'in',
-- 'out', 'tick', ...; '*' the whole run, its taps = shapes; 'lv<N>' Endless runs that ended in level N).
-- Never a row per run: no player id, no name, no country. runs: runs that added to the row; taps, p, g,
-- o, miss: taps and their grades; timed, ms, ams: taps with a time and the sums of ms off (signed,
-- absolute); ends: Endless runs whose last Miss was this kind. Kept KEEP_S days (worker.js).
CREATE TABLE IF NOT EXISTS stat (
  day INTEGER NOT NULL,
  mode TEXT NOT NULL,
  v INTEGER NOT NULL,
  kind TEXT NOT NULL,
  runs INTEGER NOT NULL DEFAULT 0,
  taps INTEGER NOT NULL DEFAULT 0,
  p INTEGER NOT NULL DEFAULT 0,
  g INTEGER NOT NULL DEFAULT 0,
  o INTEGER NOT NULL DEFAULT 0,
  miss INTEGER NOT NULL DEFAULT 0,
  timed INTEGER NOT NULL DEFAULT 0,
  ms REAL NOT NULL DEFAULT 0,
  ams REAL NOT NULL DEFAULT 0,
  ends INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, mode, v, kind)
) WITHOUT ROWID;

-- Rebuild hist from scores (safe to run again at any time; this file is idempotent).
DELETE FROM hist;
INSERT INTO hist (board, cc, b, n)
  SELECT board, '', CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END AS bk, COUNT(*) FROM scores WHERE flag = 0 GROUP BY board, bk;
INSERT INTO hist (board, cc, b, n)
  SELECT board, cc, CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END AS bk, COUNT(*) FROM scores WHERE cc <> '' AND flag = 0 GROUP BY board, cc, bk;
-- and the challenge counters from their boards (shown challengers only, not the run challenged)
UPDATE chal SET
  tried = (SELECT COUNT(*) FROM scores WHERE board = 'c' || chal.id AND flag = 0 AND pid <> chal.pid),
  beat = (SELECT COUNT(*) FROM scores WHERE board = 'c' || chal.id AND flag = 0 AND pid <> chal.pid AND score > chal.score);
