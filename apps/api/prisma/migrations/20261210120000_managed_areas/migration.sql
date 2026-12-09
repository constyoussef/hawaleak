-- M1.3 Managed areas (ADR-015, 016, 032)

CREATE TYPE "AreaStatus" AS ENUM ('COLLECTING', 'LIVE');

CREATE TABLE "Area" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "slugAr" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "radiusKm" DOUBLE PRECISION NOT NULL,
    "status" "AreaStatus" NOT NULL DEFAULT 'COLLECTING',
    "launchedAt" TIMESTAMP(3),
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Area_slug_key" ON "Area"("slug");
CREATE UNIQUE INDEX "Area_slugAr_key" ON "Area"("slugAr");

-- The pilot area, LIVE, with the values the API used as PILOT_AREA_* defaults.
INSERT INTO "Area" ("id", "slug", "slugAr", "nameAr", "nameEn", "lat", "lng", "radiusKm", "status", "launchedAt", "sort", "updatedAt")
VALUES ('area_faqous', 'faqous', 'فاقوس', 'فاقوس', 'Faqous', 30.7283, 31.797, 12, 'LIVE', CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

-- Every existing place is in the pilot area (plan: backfill all to Faqous).
ALTER TABLE "Place" ADD COLUMN "areaId" TEXT;
UPDATE "Place" SET "areaId" = 'area_faqous' WHERE "areaId" IS NULL;

-- Places farther than the 12 km radius (e.g. Cairo demo rows) are now in
-- Faqous too, and browse lists by area, not radius: say how many so the
-- deployer can move or remove them (seed:demo re-run moves the demo set).
DO $$
DECLARE outside INTEGER;
BEGIN
  SELECT count(*) INTO outside FROM "Place"
  WHERE 6371 * acos(least(1, cos(radians(30.7283)) * cos(radians(lat)) * cos(radians(lng) - radians(31.797))
        + sin(radians(30.7283)) * sin(radians(lat)))) > 12;
  IF outside > 0 THEN
    RAISE NOTICE 'M1.3: % place(s) outside the Faqous radius were assigned to Faqous', outside;
  END IF;
END $$;
ALTER TABLE "Place" ALTER COLUMN "areaId" SET NOT NULL;

CREATE INDEX "Place_areaId_idx" ON "Place"("areaId");
ALTER TABLE "Place" ADD CONSTRAINT "Place_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
