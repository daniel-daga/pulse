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
