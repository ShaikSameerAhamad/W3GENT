-- Plan 7b final review: the signed index's published content is stored and served as is (one
-- version, one content), and the activity chain's "latest hash" lookup has its own index.
ALTER TABLE index_meta ADD COLUMN content_json TEXT;
CREATE INDEX IF NOT EXISTS activity_chain ON activity(workspace_id, id);
