-- Differentiator 3: signed events W3GENT sends when a watch Mendwell started fires. Public numbers and
-- W3GENT's random reference only. Used by Mendwell; empty elsewhere.
CREATE TABLE IF NOT EXISTS w3gent_events(id TEXT PRIMARY KEY, ref TEXT NOT NULL, provider TEXT NOT NULL, item TEXT NOT NULL, field TEXT NOT NULL, observed REAL NOT NULL, followup TEXT, sent_at TEXT NOT NULL, received_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS w3gent_events_by_ref ON w3gent_events(ref);
