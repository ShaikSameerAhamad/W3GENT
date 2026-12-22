-- Live widgets: a bundle of shares (a read, and optionally its follow-up write, per site; up to two
-- sites) under one public token. Each share keeps its own checks; revoking a widget revokes them.
CREATE TABLE IF NOT EXISTS widgets (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  workspace_id TEXT NOT NULL,
  title TEXT NOT NULL,
  origins TEXT NOT NULL,
  parts TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  opened INTEGER NOT NULL DEFAULT 0,
  book_opened INTEGER NOT NULL DEFAULT 0,
  confirmed INTEGER NOT NULL DEFAULT 0,
  alerts_started INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS widgets_by_workspace ON widgets(workspace_id);
