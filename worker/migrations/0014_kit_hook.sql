-- O3: the Export kit and the call hook (owner design 10).
-- The report key is public (it ships in a file on the site), so it is stored as is and the kit can be
-- downloaded again without breaking an installed hook. It is bound to the verified base.
CREATE TABLE IF NOT EXISTS hook_keys (
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  base TEXT NOT NULL,
  report_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  first_report_at TEXT,
  last_report_at TEXT,
  PRIMARY KEY (workspace_id, site_id)
);
CREATE INDEX IF NOT EXISTS hook_keys_by_base ON hook_keys(base);
-- The network file's hash when the kit was last made: Health says when it no longer matches.
CREATE TABLE IF NOT EXISTS kits (
  workspace_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  network_hash TEXT NOT NULL,
  made_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, site_id)
);
-- Days on which a site's reports were dropped over a limit.
CREATE TABLE IF NOT EXISTS hook_drops (
  base TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (base, day)
);
