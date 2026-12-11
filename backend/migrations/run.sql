\set ON_ERROR_STOP on
BEGIN;

SELECT pg_advisory_xact_lock(505001);
CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

SELECT NOT EXISTS (
    SELECT FROM schema_migrations WHERE version = '001'
) AS apply_001 \gset

\if :apply_001
\ir 001_baseline.sql
INSERT INTO schema_migrations (version) VALUES ('001');
\endif

COMMIT;
