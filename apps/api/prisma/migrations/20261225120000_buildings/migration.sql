-- BL1.5a (ADR-052, ADR-053): buildings, their entrances, floors and units,
-- and four optional links from Place. Additive: every new Place column is
-- nullable, so existing places stay standalone. The two `geo` columns are
-- GENERATED from lat/lng exactly like Place.geo (BL1.2, ADR-050) and are
-- never written by the app. Building and BuildingEntrance carry the BL1.4
-- location-state columns with their defaults only (no transitions: BL2).
-- Needs postgis (already created by BL1.2).

-- CreateEnum
CREATE TYPE "EntranceKind" AS ENUM ('MAIN', 'SIDE', 'BACK', 'SHOP_FRONT', 'OTHER');

-- CreateEnum
CREATE TYPE "UnitKind" AS ENUM ('APARTMENT', 'SHOP', 'OFFICE', 'OTHER');

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "buildingId" TEXT,
ADD COLUMN     "entranceId" TEXT,
ADD COLUMN     "floorId" TEXT,
ADD COLUMN     "unitId" TEXT;

-- CreateTable
CREATE TABLE "Building" (
    "id" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "name" TEXT,
    "nameAr" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "geo" geography(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("lng", "lat"), 4326)::geography) STORED,
    "street" TEXT,
    "streetAr" TEXT,
    "buildingNumber" TEXT,
    "district" TEXT,
    "landmark" TEXT,
    "landmarkAr" TEXT,
    "floorsAbove" INTEGER,
    "floorsBelow" INTEGER,
    "locationSource" "LocationSource" NOT NULL DEFAULT 'ADMIN_PIN',
    "locationAccuracyM" INTEGER,
    "locationStatus" "LocationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "locationVerifiedAt" TIMESTAMP(3),
    "locationVerifiedById" TEXT,
    "locationVersion" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Building_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildingEntrance" (
    "id" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    "kind" "EntranceKind" NOT NULL DEFAULT 'MAIN',
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "geo" geography(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("lng", "lat"), 4326)::geography) STORED,
    "description" TEXT,
    "descriptionAr" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "stepFree" BOOLEAN,
    "locationSource" "LocationSource" NOT NULL DEFAULT 'ADMIN_PIN',
    "locationAccuracyM" INTEGER,
    "locationStatus" "LocationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "locationVerifiedAt" TIMESTAMP(3),
    "locationVerifiedById" TEXT,
    "locationVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuildingEntrance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildingFloor" (
    "id" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "labelAr" TEXT NOT NULL DEFAULT '',
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BuildingFloor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildingUnit" (
    "id" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "kind" "UnitKind" NOT NULL DEFAULT 'OTHER',

    CONSTRAINT "BuildingUnit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Building_areaId_idx" ON "Building"("areaId");

-- CreateIndex
CREATE INDEX "Building_geo_idx" ON "Building" USING GIST ("geo");

-- CreateIndex
CREATE INDEX "BuildingEntrance_buildingId_idx" ON "BuildingEntrance"("buildingId");

-- CreateIndex
CREATE INDEX "BuildingEntrance_geo_idx" ON "BuildingEntrance" USING GIST ("geo");

-- CreateIndex
CREATE UNIQUE INDEX "BuildingFloor_buildingId_level_labelAr_key" ON "BuildingFloor"("buildingId", "level", "labelAr");

-- CreateIndex
CREATE UNIQUE INDEX "BuildingUnit_floorId_label_key" ON "BuildingUnit"("floorId", "label");

-- CreateIndex
CREATE INDEX "Place_buildingId_idx" ON "Place"("buildingId");

-- AddForeignKey
ALTER TABLE "Building" ADD CONSTRAINT "Building_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Building" ADD CONSTRAINT "Building_locationVerifiedById_fkey" FOREIGN KEY ("locationVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Building" ADD CONSTRAINT "Building_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildingEntrance" ADD CONSTRAINT "BuildingEntrance_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildingEntrance" ADD CONSTRAINT "BuildingEntrance_locationVerifiedById_fkey" FOREIGN KEY ("locationVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildingFloor" ADD CONSTRAINT "BuildingFloor_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildingUnit" ADD CONSTRAINT "BuildingUnit_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "BuildingFloor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "BuildingFloor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BuildingUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_entranceId_fkey" FOREIGN KEY ("entranceId") REFERENCES "BuildingEntrance"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- At most one primary entrance per building. A partial unique index cannot be
-- expressed in the Prisma schema, so it lives only here (like the one-owner
-- index on BusinessMembership); the service also clears the old primary.
CREATE UNIQUE INDEX "BuildingEntrance_one_primary_per_building" ON "BuildingEntrance"("buildingId") WHERE "isPrimary";
