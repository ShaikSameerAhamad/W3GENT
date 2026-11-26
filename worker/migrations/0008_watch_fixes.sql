-- Plan 6 review: the push queue backs off per event and claims an event before sending it (so a
-- failing workspace can't hold the head of the queue and overlapping runs can't send twice), and
-- each watch remembers when its provider's declaration was last read (the daily recheck rotates).
ALTER TABLE watch_events ADD COLUMN push_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE watch_events ADD COLUMN next_push_at TEXT;
ALTER TABLE watch_events ADD COLUMN push_claim TEXT;
ALTER TABLE watches ADD COLUMN declaration_checked_at TEXT;
