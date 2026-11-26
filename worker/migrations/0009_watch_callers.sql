-- Plan 7: who asked for a watch started from another site's window (an exact origin, or NULL).
ALTER TABLE watches ADD COLUMN requested_by TEXT;
