-- Rollback of P2.3 only: drop the claim requests table and its enums.
--
-- Only for a revert before the online claim flow (P2.4/P2.5) ships. Dropping
-- the table loses every claim request, including the ones written when cards
-- were redeemed; the backfill in the migration can rebuild the card ones:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/p2-3-claim-requests.sql
--
-- Deploy the reverted code first, then run this. Also delete the
-- _prisma_migrations row for 20261217120000_claim_requests. Safe to run again.

DROP TABLE IF EXISTS "ClaimRequest";
DROP TYPE IF EXISTS "PhoneCheck";
DROP TYPE IF EXISTS "ClaimStatus";
DROP TYPE IF EXISTS "ClaimChannel";
