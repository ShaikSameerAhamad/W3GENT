-- Differentiator 4: two watches that only alert together.
ALTER TABLE watches ADD COLUMN pair_id TEXT;
ALTER TABLE watches ADD COLUMN pair_met INTEGER NOT NULL DEFAULT 0;
-- The two events of one pair alert point at each other; the second is silent.
ALTER TABLE watch_events ADD COLUMN pair_event TEXT;
ALTER TABLE watch_events ADD COLUMN pair_secondary INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS watches_by_pair ON watches(pair_id);
