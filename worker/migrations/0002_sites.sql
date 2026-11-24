-- Plan 2: agentic sites a workspace imported, their live tests, and the connections between them.
-- Everything is per workspace: the server stores what this browser observed and never vouches for a site.
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  network_url TEXT NOT NULL,
  origin TEXT NOT NULL,
  network_name TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  network_hash TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  last_test_id TEXT,
  UNIQUE (workspace_id, network_url)
);
CREATE INDEX IF NOT EXISTS sites_by_workspace ON sites(workspace_id);
CREATE TABLE IF NOT EXISTS tests (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  reason TEXT,
  steps TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tests_by_workspace ON tests(workspace_id, site_id);
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  from_site_id TEXT NOT NULL,
  to_site_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (workspace_id, from_site_id, to_site_id)
);
CREATE INDEX IF NOT EXISTS connections_by_workspace ON connections(workspace_id);
