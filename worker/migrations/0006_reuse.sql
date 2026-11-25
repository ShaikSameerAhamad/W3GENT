-- Plan 5: reuse. Capability records (what a site's bridge shares, read in this browser, and the
-- reuse its provider's declaration allows), public shares of one capability, and the outcomes of
-- writes a viewer made from a share in their own browser.
CREATE TABLE IF NOT EXISTS capabilities (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  action_name TEXT NOT NULL,
  description TEXT NOT NULL,
  effect TEXT NOT NULL,
  availability TEXT NOT NULL,
  input_schema TEXT NOT NULL,
  bridge_url TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  reuse TEXT NOT NULL,
  embed_origins TEXT NOT NULL,
  basis TEXT NOT NULL,
  watch TEXT,
  read_at TEXT NOT NULL,
  UNIQUE (workspace_id, site_id, action_name)
);
CREATE INDEX IF NOT EXISTS capabilities_by_workspace ON capabilities(workspace_id);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  workspace_id TEXT NOT NULL,
  capability_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  site_base TEXT NOT NULL,
  network_url TEXT NOT NULL,
  origin TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  action_name TEXT NOT NULL,
  description TEXT NOT NULL,
  effect TEXT NOT NULL,
  input_schema TEXT NOT NULL,
  bridge_url TEXT NOT NULL,
  embed_origins TEXT NOT NULL,
  args TEXT NOT NULL,
  status TEXT NOT NULL,
  paused_by TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  opened INTEGER NOT NULL DEFAULT 0,
  write_opened INTEGER NOT NULL DEFAULT 0,
  confirmed INTEGER NOT NULL DEFAULT 0,
  cancelled INTEGER NOT NULL DEFAULT 0,
  unknown INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS shares_by_workspace ON shares(workspace_id);
CREATE INDEX IF NOT EXISTS shares_by_base ON shares(site_base);
CREATE TABLE IF NOT EXISTS action_attempts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  share_id TEXT,
  origin TEXT NOT NULL,
  action_name TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_reference TEXT,
  summary TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS action_attempts_by_workspace ON action_attempts(workspace_id, created_at DESC);
