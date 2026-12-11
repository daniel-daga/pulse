-- One row per player and board. board: 'd<N>' (Daily #N), 'w<N>' (Endless, week N, weeks start
-- Monday 00:00 UTC, week 1 = 2026-12-07) or 'e' (Endless, all time). cc: country Cloudflare reads
-- from the request (ISO 3166 alpha-2), '' if unknown. pid is a random id the game makes on its
-- first post; no IP, no account.
CREATE TABLE IF NOT EXISTS scores (
  board TEXT NOT NULL,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  cc TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL,
  shapes INTEGER NOT NULL DEFAULT 0,
  res TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  PRIMARY KEY (board, pid)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (board, score DESC, at);
CREATE INDEX IF NOT EXISTS scores_cc ON scores (board, cc, score DESC, at);

-- Score histogram per board and country (cc '' = world): n players whose score falls in bucket b
-- (Daily: score/10, Endless: score/50, at most 400). Gives totals and "top N %" without reading a
-- whole board (D1 Free: 5 million rows read a day). The worker keeps it in step with scores.
CREATE TABLE IF NOT EXISTS hist (
  board TEXT NOT NULL,
  cc TEXT NOT NULL,
  b INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (board, cc, b)
);

-- Banned players: their posts are refused (403 'banned'). See README, Moderation.
CREATE TABLE IF NOT EXISTS ban (
  pid TEXT PRIMARY KEY,
  at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Rebuild hist from scores (safe to run again at any time; this file is idempotent).
DELETE FROM hist;
INSERT INTO hist (board, cc, b, n)
  SELECT board, '', CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END AS bk, COUNT(*) FROM scores GROUP BY board, bk;
INSERT INTO hist (board, cc, b, n)
  SELECT board, cc, CASE WHEN board LIKE 'd%' THEN score / 10 ELSE MIN(score / 50, 400) END AS bk, COUNT(*) FROM scores WHERE cc <> '' GROUP BY board, cc, bk;
