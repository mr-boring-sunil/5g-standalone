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

SELECT NOT EXISTS (SELECT FROM schema_migrations WHERE version = '002') AS apply_002 \gset
\if :apply_002
\ir 002_auth.sql
INSERT INTO schema_migrations (version) VALUES ('002');
\endif

SELECT NOT EXISTS (SELECT FROM schema_migrations WHERE version = '003') AS apply_003 \gset
\if :apply_003
\ir 003_jobs.sql
INSERT INTO schema_migrations (version) VALUES ('003');
\endif

SELECT NOT EXISTS (SELECT FROM schema_migrations WHERE version = '004') AS apply_004 \gset
\if :apply_004
\ir 004_linux_config.sql
INSERT INTO schema_migrations (version) VALUES ('004');
\endif

SELECT NOT EXISTS (SELECT FROM schema_migrations WHERE version = '005') AS apply_005 \gset
\if :apply_005
\ir 005_performance.sql
INSERT INTO schema_migrations (version) VALUES ('005');
\endif

COMMIT;
