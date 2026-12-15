-- BL1.4 (ADR-052, ADR-053): structured address, landmark and access notes on
-- Place, pin provenance/trust columns (stored only; transitions come with
-- BL2) and optional governorate/city names on Area. Additive: every new
-- column is nullable or defaulted, so existing rows become LEGACY /
-- UNVERIFIED / version 0. FIELD_GPS is deliberately not inferred from
-- source = FIELD: we cannot prove those pins were taken at the door.

-- CreateEnum
CREATE TYPE "LocationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('FIELD_GPS', 'OWNER_PIN', 'ADMIN_PIN', 'CORRECTION', 'LEGACY');

-- AlterTable
ALTER TABLE "Area" ADD COLUMN     "cityAr" TEXT,
ADD COLUMN     "cityEn" TEXT,
ADD COLUMN     "governorateAr" TEXT,
ADD COLUMN     "governorateEn" TEXT;

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "accessNotes" TEXT,
ADD COLUMN     "accessNotesAr" TEXT,
ADD COLUMN     "buildingNumber" TEXT,
ADD COLUMN     "landmark" TEXT,
ADD COLUMN     "landmarkAr" TEXT,
ADD COLUMN     "locationAccuracyM" INTEGER,
ADD COLUMN     "locationSource" "LocationSource" NOT NULL DEFAULT 'LEGACY',
ADD COLUMN     "locationStatus" "LocationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "locationVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "locationVerifiedById" TEXT,
ADD COLUMN     "locationVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "street" TEXT,
ADD COLUMN     "streetAr" TEXT;

-- CreateIndex
CREATE INDEX "Place_locationStatus_idx" ON "Place"("locationStatus");

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_locationVerifiedById_fkey" FOREIGN KEY ("locationVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
