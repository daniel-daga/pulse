-- Once, on a leaderboard database made before challenges (2026-12-12): the seed and mutators of each Endless row;
-- then run schema.sql, which adds the chal table and its indexes. Rows from before keep no seed and
-- can't be challenged until their player posts a better run. Not needed on a new database (running
-- this on one fails with "duplicate column", harmlessly).
ALTER TABLE scores ADD COLUMN seed INTEGER;
ALTER TABLE scores ADD COLUMN mut INTEGER NOT NULL DEFAULT 0;
