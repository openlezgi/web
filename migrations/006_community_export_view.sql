CREATE OR REPLACE VIEW community_export_records AS
SELECT id,source_language,target_language,normalized_source,normalized_target,dialect,license,consent_version,created_at,reviewed_at
FROM contributions
WHERE status='approved' AND license='CC0-1.0' AND rights_confirmed=TRUE
    AND training_consent=TRUE AND reviewed_at IS NOT NULL AND is_test=FALSE;
