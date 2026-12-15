CREATE TABLE IF NOT EXISTS request_limits (
    key VARCHAR(128) PRIMARY KEY,
    hits INTEGER NOT NULL CHECK (hits >= 0),
    reset_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS request_limits_expiry_idx ON request_limits (reset_at);

-- Set explicitly when provisioning a fresh environment. Runtime may only read it.
CREATE TABLE IF NOT EXISTS deployment_environment (
    singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
    name TEXT NOT NULL CHECK (name IN ('development', 'staging', 'production'))
);
