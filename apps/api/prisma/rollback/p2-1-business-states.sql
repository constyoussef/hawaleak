-- Rollback of P2.1 only: drop the business and branch state columns.
--
-- Only for a revert before P2.2 ships. Once later code writes these columns
-- (hide, suspend, verify, branch closures) dropping them loses data and the
-- public filter would show hidden places again:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/p2-1-business-states.sql
--
-- Deploy the reverted code first, then run this. Also delete the
-- _prisma_migrations row for 20261216120000_business_states. Safe to run again.

DROP INDEX IF EXISTS "Place_branchStatus_idx";
DROP INDEX IF EXISTS "Business_status_idx";

ALTER TABLE "Place" DROP COLUMN IF EXISTS "branchStatus", DROP COLUMN IF EXISTS "reopensAt";

ALTER TABLE "Business"
  DROP COLUMN IF EXISTS "verification",
  DROP COLUMN IF EXISTS "verifiedAt",
  DROP COLUMN IF EXISTS "hiddenAt",
  DROP COLUMN IF EXISTS "hiddenBy",
  DROP COLUMN IF EXISTS "suspendedFrom",
  DROP COLUMN IF EXISTS "version";

DROP TYPE IF EXISTS "BranchStatus";
DROP TYPE IF EXISTS "VerificationStatus";
