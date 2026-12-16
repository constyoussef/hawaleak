-- Verification queries of database-design.md section 10. Read-only; raises on the first
-- failure, so `psql -v ON_ERROR_STOP=1` exits non-zero. Run as the same owner as roles.sql,
-- AFTER `alembic upgrade head` (the last check needs ai.alembic_version).
--
--   psql "$OWNER_DIRECT_URL" -v ON_ERROR_STOP=1 -v owner_role=neondb_owner \
--     -f services/ai/db/verify_roles.sql
--
-- The public."User" checks apply only when the core schema exists (it does on Neon).
\set ON_ERROR_STOP on
\if :{?owner_role}
\else
  \set owner_role neondb_owner
\endif

SELECT set_config('hawaleak.owner_role', :'owner_role', false);

DO $$
DECLARE
  owner_role text := current_setting('hawaleak.owner_role');
  has_user_table boolean := to_regclass('public."User"') IS NOT NULL;
  version_oid oid;
BEGIN
  IF has_schema_privilege('ai_app', 'ai', 'CREATE') THEN RAISE EXCEPTION 'ai_app can CREATE in ai'; END IF;
  IF NOT has_schema_privilege('ai_app', 'ai', 'USAGE') THEN RAISE EXCEPTION 'ai_app has no USAGE on ai'; END IF;
  IF has_schema_privilege('ai_app', 'public', 'CREATE') THEN RAISE EXCEPTION 'ai_app can CREATE in public'; END IF;
  IF has_schema_privilege('ai_migrator', 'public', 'CREATE') THEN RAISE EXCEPTION 'ai_migrator can CREATE in public'; END IF;
  IF NOT has_schema_privilege('ai_migrator', 'ai', 'CREATE') THEN RAISE EXCEPTION 'ai_migrator cannot CREATE in ai'; END IF;
  IF has_schema_privilege(owner_role, 'ai', 'USAGE') THEN RAISE EXCEPTION '% can USE ai', owner_role; END IF;
  IF has_user_table THEN
    IF has_table_privilege('ai_app', 'public."User"', 'SELECT') THEN RAISE EXCEPTION 'ai_app can SELECT public."User"'; END IF;
    IF has_table_privilege('ai_migrator', 'public."User"', 'SELECT') THEN RAISE EXCEPTION 'ai_migrator can SELECT public."User"'; END IF;
  END IF;
  -- By oid: the owner role has no USAGE on ai, so a name lookup 'ai.alembic_version' would fail.
  SELECT c.oid INTO version_oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'ai' AND c.relname = 'alembic_version';
  IF version_oid IS NOT NULL THEN
    IF has_table_privilege('ai_app', version_oid, 'UPDATE') THEN RAISE EXCEPTION 'ai_app can UPDATE ai.alembic_version'; END IF;
  END IF;
  RAISE NOTICE 'roles verified';
END $$;
