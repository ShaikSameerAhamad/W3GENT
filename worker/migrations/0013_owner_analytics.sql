-- O2: owner analytics and the watcher area (design 7.15).
-- Who's waiting: one demand key per verified site (only its SHA-256 is stored).
CREATE TABLE IF NOT EXISTS demand_keys (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL UNIQUE,
  origin TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS watches_by_origin ON watches(origin, status);
-- Receipts: the provider's check link, its last answer, and what was true when the visitor confirmed.
ALTER TABLE action_attempts ADD COLUMN verify_url TEXT;
ALTER TABLE action_attempts ADD COLUMN check_result TEXT;
ALTER TABLE action_attempts ADD COLUMN provider_status TEXT;
ALTER TABLE action_attempts ADD COLUMN checked_at TEXT;
ALTER TABLE action_attempts ADD COLUMN evidence TEXT;
-- The inbox's "Not now".
ALTER TABLE watch_events ADD COLUMN dismissed_at TEXT;
-- Drift Guard: the provider's file fingerprints when the watch started.
ALTER TABLE watches ADD COLUMN drift TEXT;
-- Calls through W3GENT, as daily totals per site base (never one row per call).
CREATE TABLE IF NOT EXISTS call_totals (
  base TEXT NOT NULL,
  day TEXT NOT NULL,
  caller TEXT NOT NULL,
  action_name TEXT NOT NULL,
  channel TEXT NOT NULL,
  outcome TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (base, day, caller, action_name, channel, outcome)
);
CREATE TABLE IF NOT EXISTS site_callers (
  base TEXT NOT NULL,
  caller TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (base, caller)
);
-- What happened on a site since the owner last looked, and what owner alerts bundle.
CREATE TABLE IF NOT EXISTS site_events (
  id TEXT PRIMARY KEY,
  base TEXT NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  dedupe TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (base, kind, dedupe)
);
CREATE INDEX IF NOT EXISTS site_events_by_base ON site_events(base, at);
CREATE TABLE IF NOT EXISTS demand_marks (
  origin TEXT NOT NULL,
  action_name TEXT NOT NULL,
  item TEXT NOT NULL,
  mark INTEGER NOT NULL,
  PRIMARY KEY (origin, action_name, item)
);
ALTER TABLE sites ADD COLUMN owner_alerts INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sites ADD COLUMN owner_pushed_at TEXT;
ALTER TABLE sites ADD COLUMN files_hashes TEXT;
ALTER TABLE sites ADD COLUMN added_at TEXT;
-- The owner pass's last try and how many tries in a row the site didn't answer.
ALTER TABLE sites ADD COLUMN files_tried_at TEXT;
ALTER TABLE sites ADD COLUMN files_tries INTEGER NOT NULL DEFAULT 0;
-- Operations: a listing hidden by the ops console stays hidden; a site's call hook can be paused (O3 reads it).
ALTER TABLE listings ADD COLUMN ops_hidden_at TEXT;
CREATE TABLE IF NOT EXISTS hook_pauses (
  base TEXT PRIMARY KEY,
  at TEXT NOT NULL
);
-- Measurement: daily totals, and capped samples for medians.
CREATE TABLE IF NOT EXISTS product_stats (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric)
);
CREATE TABLE IF NOT EXISTS product_samples (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  value INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS product_samples_by_day ON product_samples(metric, day);
CREATE TABLE IF NOT EXISTS ops_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_actions (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL
);
