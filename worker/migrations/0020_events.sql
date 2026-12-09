-- W3GENT Events (MCP Events, SEP-3415): one shared change log per declared feed that someone is
-- listening to, API keys and OAuth connections that identify a workspace, and webhook subscriptions.

CREATE TABLE IF NOT EXISTS event_feeds (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  description TEXT NOT NULL,
  action_name TEXT NOT NULL,
  feed_url TEXT NOT NULL,
  item_key TEXT NOT NULL,
  safe_fields_json TEXT NOT NULL,
  min_poll INTEGER NOT NULL,
  declaration_sha256 TEXT,
  listen_until TEXT,
  due_at TEXT NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0,
  last_ok_at TEXT,
  last_error TEXT,
  baseline_done INTEGER NOT NULL DEFAULT 0,
  next_seq INTEGER NOT NULL DEFAULT 1,
  -- The first seq after the feed was last rebuilt; cursors from before it are truncated.
  reset_seq INTEGER NOT NULL DEFAULT 0,
  -- The first of two bad declaration reads in a row (one bad read never ends a feed).
  decl_bad_at TEXT,
  ended_at TEXT,
  ended_reason TEXT,
  synced_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (origin, action_name)
);
CREATE INDEX IF NOT EXISTS event_feeds_due ON event_feeds(listen_until, due_at);

CREATE TABLE IF NOT EXISTS event_items (
  feed_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  hash TEXT NOT NULL,
  values_json TEXT NOT NULL,
  PRIMARY KEY (feed_id, item_key)
);

CREATE TABLE IF NOT EXISTS feed_events (
  feed_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  item_key TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (feed_id, seq)
);
CREATE INDEX IF NOT EXISTS feed_events_created ON feed_events(created_at);

CREATE TABLE IF NOT EXISTS event_credentials (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('key', 'oauth')),
  name TEXT NOT NULL,
  token_hash TEXT UNIQUE,
  refresh_hash TEXT UNIQUE,
  prev_refresh_hash TEXT,
  -- When the refresh token last rotated: a retry of that refresh within a minute isn't theft.
  rotated_at TEXT,
  client_id TEXT,
  expires_at TEXT,
  refresh_expires_at TEXT,
  created_at TEXT NOT NULL,
  last_used_day TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS event_credentials_ws ON event_credentials(workspace_id);

CREATE TABLE IF NOT EXISTS oauth_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  redirect_uris_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_subscriptions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  feed_id TEXT NOT NULL,
  name TEXT NOT NULL,
  params_json TEXT NOT NULL,
  url_enc TEXT NOT NULL,
  url_hash TEXT NOT NULL,
  url_host TEXT NOT NULL,
  secret_enc TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_result TEXT,
  last_at TEXT,
  ended_reason TEXT,
  UNIQUE (workspace_id, url_hash, name, params_json)
);
CREATE INDEX IF NOT EXISTS event_subscriptions_feed ON event_subscriptions(feed_id);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  subscription_id TEXT NOT NULL,
  feed_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  event_created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at TEXT,
  claimed_at TEXT,
  done_at TEXT,
  PRIMARY KEY (subscription_id, seq)
);
CREATE INDEX IF NOT EXISTS webhook_deliveries_due ON webhook_deliveries(done_at, next_at);
