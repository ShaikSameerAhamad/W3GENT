-- Foundation (23 Nov 2026). Additive only.
-- One counter table for the free-AI limits and the admin login limit.
CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY(bucket, key));
-- Owner-blocked repair slots (used by Mendwell; empty elsewhere).
CREATE TABLE IF NOT EXISTS blocked_slots(slot_at TEXT PRIMARY KEY, created_at TEXT NOT NULL);
-- Who changed stock: 'reservation' (existing rows) or 'admin'.
ALTER TABLE stock_events ADD COLUMN source TEXT DEFAULT 'reservation';
