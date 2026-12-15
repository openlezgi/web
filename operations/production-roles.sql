-- Run as the migration owner in a NEW, EMPTY production database only.
-- Create LOGIN credentials separately using the provider's secure credential flow.
-- Never run against a development database or copy development submissions.
BEGIN;
CREATE ROLE openlezgi_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE openlezgi_export NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON contributions,admin_sessions,request_limits,deployment_environment FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO openlezgi_runtime,openlezgi_export;
GRANT SELECT ON contributions TO openlezgi_runtime;
GRANT INSERT (source_language,target_language,source_text,target_text,normalized_source,normalized_target,dialect,license,rights_confirmed,training_consent,consent_version,consent_text,turnstile_token_hash) ON contributions TO openlezgi_runtime;
GRANT UPDATE (status,reviewed_at,review_notes) ON contributions TO openlezgi_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON admin_sessions,request_limits TO openlezgi_runtime;
GRANT SELECT ON deployment_environment TO openlezgi_runtime;
GRANT SELECT ON community_export_records TO openlezgi_export;
INSERT INTO deployment_environment(singleton,name) VALUES(TRUE,'production');
COMMIT;
-- Grant CONNECT to the two roles on the production database; revoke PUBLIC
-- CONNECT/TEMP there after checking provider requirements. Do not grant schema
-- CREATE, table ownership, membership of the migration owner or neon_superuser.
-- Configure DATABASE_URL with openlezgi_runtime and sslmode=verify-full.
-- Migration owner remains separate and is never placed in the web environment.
