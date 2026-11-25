-- Plan 4 review: when the verification code was last actually found, so a site isn't kept
-- "verified" through outages for more than 7 days.
ALTER TABLE site_verifications ADD COLUMN found_at TEXT;
UPDATE site_verifications SET found_at = verified_at WHERE status = 'verified';
