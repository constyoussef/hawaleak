-- Rollback of BL1.5a: drop the Place building links, the four building
-- tables and the two enums. Building data is new, so there is nothing to
-- keep; the Place rows themselves are untouched (their link columns are
-- dropped). PostGIS stays. Deploy the reverted code first, then run:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/bl1-5-buildings.sql
--
-- Also delete the _prisma_migrations row for 20261225120000_buildings.
-- Safe to run again.

ALTER TABLE "Place"
  DROP CONSTRAINT IF EXISTS "Place_buildingId_fkey",
  DROP CONSTRAINT IF EXISTS "Place_floorId_fkey",
  DROP CONSTRAINT IF EXISTS "Place_unitId_fkey",
  DROP CONSTRAINT IF EXISTS "Place_entranceId_fkey";
DROP INDEX IF EXISTS "Place_buildingId_idx";
ALTER TABLE "Place"
  DROP COLUMN IF EXISTS "buildingId",
  DROP COLUMN IF EXISTS "floorId",
  DROP COLUMN IF EXISTS "unitId",
  DROP COLUMN IF EXISTS "entranceId";

DROP TABLE IF EXISTS "BuildingUnit";
DROP TABLE IF EXISTS "BuildingFloor";
DROP TABLE IF EXISTS "BuildingEntrance";
DROP TABLE IF EXISTS "Building";

DROP TYPE IF EXISTS "EntranceKind";
DROP TYPE IF EXISTS "UnitKind";
