-- Rollback of P2.9 only: drop the ownership transfers table and its enum.
--
-- Dropping the table loses every transfer, including completed ones (the
-- role changes themselves stay: they are memberships and AuditEvent rows).
-- Cancel any open transfer first if you want a record of it:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/p2-9-ownership-transfers.sql
--
-- Deploy the reverted code first, then run this. Also delete the
-- _prisma_migrations row for 20261219120000_ownership_transfers. Safe to run again.

DROP TABLE IF EXISTS "OwnershipTransfer";
DROP TYPE IF EXISTS "TransferStatus";
