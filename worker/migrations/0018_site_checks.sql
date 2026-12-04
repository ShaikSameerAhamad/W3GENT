-- Differentiator 7: the last file check of a site, for the check API, the badge and agents.
-- Public facts about a public site only; nothing about who asked.
CREATE TABLE site_checks (
  key TEXT PRIMARY KEY,
  result TEXT NOT NULL,
  checked_at TEXT NOT NULL
);
CREATE INDEX site_checks_at ON site_checks(checked_at);
