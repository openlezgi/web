
CREATE TABLE IF NOT EXISTS admin_sessions (
    sid VARCHAR PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS admin_sessions_expire_idx
ON admin_sessions (expire);

