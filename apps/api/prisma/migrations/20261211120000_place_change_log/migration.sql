-- M1.4 change log (ADR-022): one row per changed place field. No backfill:
-- history starts when this ships.
-- CreateEnum
CREATE TYPE "ChangeSource" AS ENUM ('OWNER', 'STAFF', 'COLLECTOR', 'SYSTEM');

-- CreateTable
CREATE TABLE "PlaceChange" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "UserRole",
    "source" "ChangeSource" NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revertedAt" TIMESTAMP(3),
    "revertedById" TEXT,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "PlaceChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlaceChange_placeId_createdAt_idx" ON "PlaceChange"("placeId", "createdAt");

-- CreateIndex
CREATE INDEX "PlaceChange_needsReview_createdAt_idx" ON "PlaceChange"("needsReview", "createdAt");

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_revertedById_fkey" FOREIGN KEY ("revertedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceChange" ADD CONSTRAINT "PlaceChange_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

