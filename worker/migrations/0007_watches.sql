-- Plan 6: watches. Push subscriptions (endpoint and keys encrypted at rest; the endpoint's hash
-- finds duplicates), watches on providers' declared public feeds, and their match events.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  endpoint_hash TEXT NOT NULL UNIQUE,
  endpoint_enc TEXT NOT NULL,
  keys_enc TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_ok_at TEXT
);
CREATE INDEX IF NOT EXISTS push_subscriptions_by_workspace ON push_subscriptions(workspace_id);
CREATE TABLE IF NOT EXISTS watches (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  capability_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  action_name TEXT NOT NULL,
  followup_action TEXT,
  feed_url TEXT NOT NULL,
  item_key TEXT NOT NULL,
  item_value TEXT NOT NULL,
  field TEXT NOT NULL,
  op TEXT NOT NULL,
  value REAL NOT NULL,
  cadence INTEGER NOT NULL,
  status TEXT NOT NULL,
  last_match INTEGER NOT NULL DEFAULT 0,
  last_value REAL,
  last_revision TEXT,
  last_source_time TEXT,
  last_checked_at TEXT,
  last_ok_at TEXT,
  failures INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  due_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS watches_due ON watches(status, due_at);
CREATE INDEX IF NOT EXISTS watches_by_workspace ON watches(workspace_id);
CREATE TABLE IF NOT EXISTS watch_events (
  id TEXT PRIMARY KEY,
  watch_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  observed REAL NOT NULL,
  revision TEXT,
  source_time TEXT,
  dedupe_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  pushed_at TEXT,
  seen_at TEXT,
  UNIQUE (watch_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS watch_events_by_watch ON watch_events(watch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS watch_events_unpushed ON watch_events(pushed_at, created_at);
ALTER TABLE action_attempts ADD COLUMN watch_event_id TEXT;
ALTER TABLE listings ADD COLUMN hidden_at TEXT;
