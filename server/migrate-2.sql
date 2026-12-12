-- Once, on a leaderboard database made before 2026-12-13 (mutators); then run schema.sql. Not needed
-- on a new database: schema.sql alone makes everything (running this on one fails with "duplicate
-- column", harmlessly). Run it before deploying the worker that writes mut.
ALTER TABLE scores ADD COLUMN mut INTEGER NOT NULL DEFAULT 0;
