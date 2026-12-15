-- Rollback of BL2a: drop the evidence and correction tables, the three
-- PlaceChange columns and the six enums. Evidence is new data with nothing
-- else depending on it; the location-state columns on Place, Building and
-- BuildingEntrance (BL1.4/BL1.5) are untouched. Deploy the reverted code
-- first, then run:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/bl2a-location-evidence.sql
--
-- Also delete the _prisma_migrations row for 20261226120000_location_evidence.
-- Safe to run again.

ALTER TABLE "PlaceChange"
  DROP CONSTRAINT IF EXISTS "PlaceChange_approvedById_fkey",
  DROP CONSTRAINT IF EXISTS "PlaceChange_evidenceId_fkey";
ALTER TABLE "PlaceChange"
  DROP COLUMN IF EXISTS "reason",
  DROP COLUMN IF EXISTS "approvedById",
  DROP COLUMN IF EXISTS "evidenceId";

DROP TABLE IF EXISTS "LocationEvidence";
DROP TABLE IF EXISTS "CorrectionReport";

DROP TYPE IF EXISTS "EvidenceKind";
DROP TYPE IF EXISTS "EvidenceSource";
DROP TYPE IF EXISTS "EvidenceStatus";
DROP TYPE IF EXISTS "LocationTargetType";
DROP TYPE IF EXISTS "CorrectionKind";
DROP TYPE IF EXISTS "CorrectionStatus";
