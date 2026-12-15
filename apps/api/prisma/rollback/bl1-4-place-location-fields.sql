-- Rollback of BL1.4: drop the Place location columns, the Area name columns,
-- the index, the foreign key and the two enums. Nothing to keep: the columns
-- are new and the old code never reads them. Deploy the reverted code first,
-- then run:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/bl1-4-place-location-fields.sql
--
-- Also delete the _prisma_migrations row for 20261224120000_place_location_fields.
-- Safe to run again.

ALTER TABLE "Place" DROP CONSTRAINT IF EXISTS "Place_locationVerifiedById_fkey";
DROP INDEX IF EXISTS "Place_locationStatus_idx";

ALTER TABLE "Place"
  DROP COLUMN IF EXISTS "street",
  DROP COLUMN IF EXISTS "streetAr",
  DROP COLUMN IF EXISTS "buildingNumber",
  DROP COLUMN IF EXISTS "landmark",
  DROP COLUMN IF EXISTS "landmarkAr",
  DROP COLUMN IF EXISTS "accessNotes",
  DROP COLUMN IF EXISTS "accessNotesAr",
  DROP COLUMN IF EXISTS "locationSource",
  DROP COLUMN IF EXISTS "locationAccuracyM",
  DROP COLUMN IF EXISTS "locationStatus",
  DROP COLUMN IF EXISTS "locationVerifiedAt",
  DROP COLUMN IF EXISTS "locationVerifiedById",
  DROP COLUMN IF EXISTS "locationVersion";

ALTER TABLE "Area"
  DROP COLUMN IF EXISTS "governorateAr",
  DROP COLUMN IF EXISTS "governorateEn",
  DROP COLUMN IF EXISTS "cityAr",
  DROP COLUMN IF EXISTS "cityEn";

DROP TYPE IF EXISTS "LocationStatus";
DROP TYPE IF EXISTS "LocationSource";
