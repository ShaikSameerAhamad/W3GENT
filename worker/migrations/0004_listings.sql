-- Plan 4: public listings in W3GENT's open index. A row exists only after its owner's workspace
-- proved control of the site and the Worker's files check passed; a daily recheck keeps it honest.
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  base TEXT NOT NULL,
  network_name TEXT NOT NULL,
  network_url TEXT NOT NULL,
  origin TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  owner_workspace_id TEXT NOT NULL,
  status TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  files_check TEXT NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (base, network_name)
);
CREATE INDEX IF NOT EXISTS listings_by_status ON listings(status);
CREATE INDEX IF NOT EXISTS listings_by_owner ON listings(owner_workspace_id);
