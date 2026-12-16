-- Hawaleak AI: roles, schema and grants. Reviewed script, applied BY AN OPERATOR, never by the app.
-- Spec: docs/architecture/hawaleak-ai/database-design.md sections 10 and 11.
--
-- Run once per database (Neon "dev" first, then "production"), as the project owner role
-- (neondb_owner) or, locally, as the Postgres superuser. Idempotent: roles are created only
-- when missing (passwords are never changed here; rotate them in the Neon console), everything
-- else is re-asserted.
--
--   psql "$OWNER_DIRECT_URL" -v ON_ERROR_STOP=1 \
--     -v ai_migrator_password="$AI_MIGRATOR_PASSWORD" \
--     -v ai_app_password="$AI_APP_PASSWORD" \
--     -v backup_ro_password="$BACKUP_RO_PASSWORD" \   # optional: omit to skip the backup role
--     -v owner_role=neondb_owner \                     # optional: defaults to neondb_owner
--     -f services/ai/db/roles.sql
--
-- Afterwards run services/ai/db/verify_roles.sql the same way (same -v owner_role).
\set ON_ERROR_STOP on

\if :{?owner_role}
\else
  \set owner_role neondb_owner
\endif

-- Roles. psql does not expand :'var' inside $$ blocks, so create with \gexec.
SELECT format('CREATE ROLE ai_migrator LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'ai_migrator_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_migrator') \gexec
SELECT format('CREATE ROLE ai_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'ai_app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_app') \gexec

-- One transaction: if anything below fails, the temporary membership is rolled back too.
BEGIN;

-- Postgres 16+: a non-superuser (neondb_owner) may only create a schema owned by, or set
-- default privileges for, a role it can SET ROLE to. Creating the role gave it ADMIN
-- OPTION only, so grant ourselves SET + INHERIT for the length of this transaction and
-- take it back before COMMIT (a role never keeps access to what ai_migrator owns).
GRANT ai_migrator TO CURRENT_USER WITH INHERIT TRUE, SET TRUE;

-- Schema owned by the migrator. Nobody else gets in by default.
CREATE SCHEMA IF NOT EXISTS ai AUTHORIZATION ai_migrator;
REVOKE ALL ON SCHEMA ai FROM PUBLIC;
GRANT USAGE ON SCHEMA ai TO ai_app;

-- Everything ai_migrator creates later is usable by ai_app: DML only, no DDL.
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ai_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  GRANT USAGE, SELECT ON SEQUENCES TO ai_app;
-- Tables the migrator creates are never readable by PUBLIC.
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  REVOKE ALL ON TABLES FROM PUBLIC;

-- Keep both roles out of the core schema.
REVOKE ALL ON SCHEMA public FROM ai_app, ai_migrator;
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM ai_app, ai_migrator;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ai_app, ai_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public
  REVOKE ALL ON TABLES FROM ai_app, ai_migrator;

-- Cap runaway queries from the runtime role.
ALTER ROLE ai_app SET statement_timeout = '15s';
ALTER ROLE ai_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE ai_migrator SET statement_timeout = '0';

-- Backup role (database-design.md section 11): read-only on every schema, so the daily
-- pg_dump still works once `ai` exists. Skipped unless -v backup_ro_password=... is given.
-- Still inside the transaction, because the fallback needs SET ROLE ai_migrator for `ai`.
\if :{?backup_ro_password}
SELECT format('CREATE ROLE backup_ro LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'backup_ro_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'backup_ro') \gexec
SELECT set_config('hawaleak.owner_role', :'owner_role', false) \gset
DO $$
BEGIN
  BEGIN
    GRANT pg_read_all_data TO backup_ro;
  EXCEPTION WHEN insufficient_privilege THEN
    -- The owner role may lack ADMIN on pg_read_all_data (seen with a plain CREATEROLE owner
    -- on Postgres 18). Fallback of database-design.md section 11: a NOLOGIN reader role.
    RAISE NOTICE 'cannot grant pg_read_all_data: using the ai_reader fallback';
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_reader') THEN
      CREATE ROLE ai_reader NOLOGIN;
    END IF;
    GRANT USAGE ON SCHEMA public TO ai_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO ai_reader;
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ai_reader;
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT ON TABLES TO ai_reader',
                   current_setting('hawaleak.owner_role'));
    SET LOCAL ROLE ai_migrator;  -- owner of schema ai
    GRANT USAGE ON SCHEMA ai TO ai_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA ai TO ai_reader;
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA ai TO ai_reader;
    ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai GRANT SELECT ON TABLES TO ai_reader;
    RESET ROLE;
    GRANT ai_reader TO backup_ro;
  END;
END $$;
\else
\echo 'backup_ro_password not given: backup_ro role skipped'
\endif

REVOKE ai_migrator FROM CURRENT_USER;
COMMIT;
