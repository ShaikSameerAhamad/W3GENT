-- Plan 7b: WebAgentica interop. Package checks per workspace ('' workspace = a public check of a
-- listed site, for W3GENT's signed index), the activity hash chain, and the signed index's version.
CREATE TABLE IF NOT EXISTS package_checks (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  package_url TEXT NOT NULL,
  status TEXT NOT NULL,
  reason TEXT,
  summary_json TEXT,
  digest TEXT,
  archive_sha256 TEXT,
  signer_fingerprint TEXT,
  checked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS package_checks_by_workspace ON package_checks(workspace_id, checked_at);
ALTER TABLE activity ADD COLUMN prev_hash TEXT;
ALTER TABLE activity ADD COLUMN hash TEXT;
CREATE TABLE IF NOT EXISTS index_meta (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  issued_at TEXT NOT NULL
);
