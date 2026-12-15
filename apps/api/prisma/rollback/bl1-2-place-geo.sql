-- Rollback of BL1.2 only: drop the generated Place.geo column and its index.
--
-- Nothing is lost: the column is derived from lat/lng, which stay. Nothing
-- reads it until BL1.3, so deploy the reverted code first if BL1.3 has
-- shipped, then run this:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/bl1-2-place-geo.sql
--
-- Also delete the _prisma_migrations row for 20261223120000_place_geo.
-- Safe to run again.
--
-- The postgis extension is deliberately NOT dropped: other objects may
-- depend on it later, and dropping it is a separate manual decision.

DROP INDEX IF EXISTS "Place_geo_idx";
ALTER TABLE "Place" DROP COLUMN IF EXISTS "geo";
