ALTER TABLE contributions
    ADD COLUMN IF NOT EXISTS turnstile_token_hash BYTEA;

-- A verified token may commit at most one contribution, across all instances.
-- Older rows and local submissions without a real Turnstile token have no hash.
CREATE UNIQUE INDEX IF NOT EXISTS contributions_turnstile_token_idx
ON contributions (turnstile_token_hash)
WHERE turnstile_token_hash IS NOT NULL;
