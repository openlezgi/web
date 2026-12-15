
CREATE TABLE IF NOT EXISTS contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    source_language VARCHAR(3) NOT NULL,
    target_language VARCHAR(3) NOT NULL,

    source_text TEXT NOT NULL,
    target_text TEXT NOT NULL,

    normalized_source TEXT NOT NULL,
    normalized_target TEXT NOT NULL,

    dialect VARCHAR(64),

    status VARCHAR(16) NOT NULL DEFAULT 'pending',

    license VARCHAR(32) NOT NULL DEFAULT 'CC0-1.0',

    rights_confirmed BOOLEAN NOT NULL,
    training_consent BOOLEAN NOT NULL,
    consent_version VARCHAR(16) NOT NULL,
    consent_text TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,

    review_notes TEXT,

    CHECK (source_language IN ('lez', 'ru', 'az', 'en')),
    CHECK (target_language IN ('lez', 'ru', 'az', 'en')),
    CHECK (source_language <> target_language),

    CHECK (
        source_language = 'lez'
        OR target_language = 'lez'
    ),

    CHECK (
        status IN (
            'pending',
            'approved',
            'rejected'
        )
    ),

    CHECK (rights_confirmed = TRUE),
    CHECK (training_consent = TRUE),
    CHECK (license = 'CC0-1.0'),

    CHECK (char_length(source_text) BETWEEN 1 AND 1000),
    CHECK (char_length(target_text) BETWEEN 1 AND 1000)
);

CREATE INDEX IF NOT EXISTS contributions_status_idx
ON contributions (status, created_at);

CREATE INDEX IF NOT EXISTS contributions_language_idx
ON contributions (source_language, target_language);

CREATE UNIQUE INDEX IF NOT EXISTS contributions_unique_idx
ON contributions (
    source_language,
    target_language,
    md5(normalized_source),
    md5(normalized_target)
);

