-- BL2a (ADR-017, ADR-019, ADR-053): location evidence and public correction
-- reports, plus three nullable PlaceChange columns (reason, approver, the
-- evidence behind a location change). Additive: no existing column or row
-- changes. LocationEvidence is append-only by convention (the service only
-- ever updates status and review columns); the CHECK below makes "exactly one
-- target, matching targetType" a database rule, not only a service rule.
-- CorrectionReport holds no personal data by design.

-- CreateEnum
CREATE TYPE "EvidenceKind" AS ENUM ('FIELD_GPS_AT_DOOR', 'STOREFRONT_PHOTO', 'OWNER_PIN', 'ADMIN_CHECK', 'PHONE_CONFIRMATION', 'CLAIM_PHOTO', 'CORRECTION_REPORT');

-- CreateEnum
CREATE TYPE "EvidenceSource" AS ENUM ('COLLECTOR', 'OWNER', 'ADMIN', 'COMMUNITY');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "LocationTargetType" AS ENUM ('PLACE', 'BUILDING', 'ENTRANCE');

-- CreateEnum
CREATE TYPE "CorrectionKind" AS ENUM ('WRONG_LOCATION', 'WRONG_ENTRANCE', 'WRONG_ADDRESS', 'WRONG_HOURS', 'WRONG_PHONE', 'PERMANENTLY_CLOSED', 'MOVED', 'OTHER');

-- CreateEnum
CREATE TYPE "CorrectionStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- AlterTable
ALTER TABLE "PlaceChange" ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "evidenceId" TEXT,
ADD COLUMN     "reason" TEXT;

-- CreateTable
CREATE TABLE "LocationEvidence" (
    "id" TEXT NOT NULL,
    "targetType" "LocationTargetType" NOT NULL,
    "placeId" TEXT,
    "buildingId" TEXT,
    "entranceId" TEXT,
    "kind" "EvidenceKind" NOT NULL,
    "source" "EvidenceSource" NOT NULL,
    "submittedById" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "accuracyM" INTEGER,
    "capturedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "photoKey" TEXT,
    "photoUrl" TEXT,
    "photoDeletedAt" TIMESTAMP(3),
    "proposed" JSONB,
    "baseVersion" INTEGER NOT NULL,
    "checks" JSONB,
    "distanceFromPinM" INTEGER,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    "correctionId" TEXT,

    CONSTRAINT "LocationEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectionReport" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "kind" "CorrectionKind" NOT NULL,
    "note" TEXT,
    "proposedLat" DOUBLE PRECISION,
    "proposedLng" DOUBLE PRECISION,
    "status" "CorrectionStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledById" TEXT,
    "handledAt" TIMESTAMP(3),
    "resolution" TEXT,

    CONSTRAINT "CorrectionReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LocationEvidence_status_createdAt_idx" ON "LocationEvidence"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LocationEvidence_placeId_createdAt_idx" ON "LocationEvidence"("placeId", "createdAt");

-- CreateIndex
CREATE INDEX "LocationEvidence_buildingId_createdAt_idx" ON "LocationEvidence"("buildingId", "createdAt");

-- CreateIndex
CREATE INDEX "LocationEvidence_entranceId_createdAt_idx" ON "LocationEvidence"("entranceId", "createdAt");

-- CreateIndex
CREATE INDEX "LocationEvidence_correctionId_idx" ON "LocationEvidence"("correctionId");

-- CreateIndex
CREATE INDEX "CorrectionReport_status_createdAt_idx" ON "CorrectionReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CorrectionReport_placeId_idx" ON "CorrectionReport"("placeId");

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "LocationEvidence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_entranceId_fkey" FOREIGN KEY ("entranceId") REFERENCES "BuildingEntrance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_correctionId_fkey" FOREIGN KEY ("correctionId") REFERENCES "CorrectionReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectionReport" ADD CONSTRAINT "CorrectionReport_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectionReport" ADD CONSTRAINT "CorrectionReport_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Exactly one target, and it is the one targetType names.
ALTER TABLE "LocationEvidence" ADD CONSTRAINT "LocationEvidence_one_target_check" CHECK (
  ("targetType" = 'PLACE' AND "placeId" IS NOT NULL AND "buildingId" IS NULL AND "entranceId" IS NULL)
  OR ("targetType" = 'BUILDING' AND "buildingId" IS NOT NULL AND "placeId" IS NULL AND "entranceId" IS NULL)
  OR ("targetType" = 'ENTRANCE' AND "entranceId" IS NOT NULL AND "placeId" IS NULL AND "buildingId" IS NULL)
);
