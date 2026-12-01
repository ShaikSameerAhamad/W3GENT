-- O1: the owner workspace. Each added site keeps the server's latest file check, and a verified
-- owner can turn on a public, read-only dashboard link for it (only a hash of its token is stored).
ALTER TABLE sites ADD COLUMN files_check TEXT;
ALTER TABLE sites ADD COLUMN files_checked_at TEXT;
CREATE TABLE IF NOT EXISTS dashboard_tokens (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  UNIQUE (workspace_id, site_id)
);
