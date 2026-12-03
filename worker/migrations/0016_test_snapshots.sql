-- Hardening (3 Dec): each test keeps the files it ran against, so a shared report never joins an old
-- test with a newer snapshot.
ALTER TABLE tests ADD COLUMN snapshot TEXT;
-- Older tests get the site's snapshot only when the site hasn't been read again since.
UPDATE tests SET snapshot=(SELECT s.snapshot FROM sites s WHERE s.id=tests.site_id AND s.workspace_id=tests.workspace_id AND s.fetched_at<=tests.started_at);
