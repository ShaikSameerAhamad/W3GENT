-- Differentiator 3: callbacks to the site that started a watch. The endpoint comes from that site's
-- own declaration and the reference is W3GENT's own random value; neither holds anything personal.
ALTER TABLE watches ADD COLUMN callback_url TEXT;
ALTER TABLE watches ADD COLUMN callback_ref TEXT;
ALTER TABLE watch_events ADD COLUMN callback_done_at TEXT;
ALTER TABLE watch_events ADD COLUMN callback_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE watch_events ADD COLUMN callback_next_at TEXT;
-- The every-minute pass looks only at events still to be sent.
CREATE INDEX IF NOT EXISTS watch_events_callbacks ON watch_events(callback_done_at, created_at);
-- Alerts from before callbacks existed are never sent.
UPDATE watch_events SET callback_done_at=created_at WHERE callback_done_at IS NULL;
