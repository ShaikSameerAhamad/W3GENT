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
