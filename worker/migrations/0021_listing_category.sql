-- SaaS refine §7.1: Discover's owner-chosen category and the capability tags read from a listed
-- site's own declaration (JSON array of at most 6 strings).
ALTER TABLE listings ADD COLUMN category TEXT;
ALTER TABLE listings ADD COLUMN capabilities TEXT NOT NULL DEFAULT '[]';
