-- One row per player and board. board: 'd<N>' (Daily #N) or 'e' (Endless, all time).
-- pid is a random id the game makes on its first post; no IP, no account.
CREATE TABLE IF NOT EXISTS scores (
  board TEXT NOT NULL,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  shapes INTEGER NOT NULL DEFAULT 0,
  res TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  PRIMARY KEY (board, pid)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (board, score DESC, at);
