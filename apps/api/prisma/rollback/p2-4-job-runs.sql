-- Rollback of P2.4 only: drop the scheduled-job run log.
--
-- Deploy the reverted code first (or set JOBS=off), then run this. It only
-- loses the history of job runs; no other data depends on it:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/p2-4-job-runs.sql
--
-- Also delete the _prisma_migrations row for 20261218120000_job_runs. Safe to
-- run again. (Evidence already deleted from the bucket by the retention job
-- stays deleted; ClaimRequest.evidenceDeletedAt is part of P2.3 and is kept.)

DROP TABLE IF EXISTS "JobRun";
