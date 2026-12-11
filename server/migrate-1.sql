-- Once, on a leaderboard database made before 2026-12-12 (hidden runs, budget); then run schema.sql,
-- which adds the new table and indexes and rebuilds hist. Not needed on a new database: schema.sql
-- alone makes everything (running this on one fails with "duplicate column", harmlessly).
ALTER TABLE scores ADD COLUMN flag INTEGER NOT NULL DEFAULT 0;
ALTER TABLE scores ADD COLUMN spread REAL;
