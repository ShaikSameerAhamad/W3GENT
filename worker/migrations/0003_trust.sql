-- Plan 3: proof that a workspace controls a site (a code published at the site's own
-- .well-known path, checked by the Worker) and public, revocable links to test reports.
CREATE TABLE IF NOT EXISTS site_verifications (
  site_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  base TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  checked_at TEXT,
  verified_at TEXT,
  last_reason TEXT
);
CREATE INDEX IF NOT EXISTS site_verifications_by_workspace ON site_verifications(workspace_id);
CREATE TABLE IF NOT EXISTS report_shares (
  token_hash TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS report_shares_by_workspace ON report_shares(workspace_id);
CREATE INDEX IF NOT EXISTS report_shares_by_test ON report_shares(test_id);
