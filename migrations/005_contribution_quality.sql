ALTER TABLE contributions ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
-- A pair is one observation regardless of submission direction or casing.
-- Existing duplicates must be reviewed before applying this unique index.
CREATE UNIQUE INDEX IF NOT EXISTS contributions_canonical_pair_idx ON contributions (
    LEAST(source_language,target_language), GREATEST(source_language,target_language),
    md5(lower(CASE WHEN source_language < target_language THEN normalized_source ELSE normalized_target END)),
    md5(lower(CASE WHEN source_language < target_language THEN normalized_target ELSE normalized_source END))
);
