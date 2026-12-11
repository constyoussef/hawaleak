-- CreateEnum
CREATE TYPE "ClaimChannel" AS ENUM ('CARD', 'ONLINE');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "PhoneCheck" AS ENUM ('NOT_DONE', 'CONFIRMED', 'NO_ANSWER', 'DENIED');

-- CreateTable
CREATE TABLE "ClaimRequest" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "claimantId" TEXT NOT NULL,
    "channel" "ClaimChannel" NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'PENDING',
    "claimCodeId" TEXT,
    "photoKey" TEXT,
    "photoLat" DOUBLE PRECISION,
    "photoLng" DOUBLE PRECISION,
    "photoAccuracyM" DOUBLE PRECISION,
    "photoTakenAt" TIMESTAMP(3),
    "exifLat" DOUBLE PRECISION,
    "exifLng" DOUBLE PRECISION,
    "distanceM" INTEGER,
    "phoneCheck" "PhoneCheck" NOT NULL DEFAULT 'NOT_DONE',
    "note" TEXT,
    "infoRequest" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "reason" TEXT,
    "evidenceDeletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClaimRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClaimRequest_claimCodeId_key" ON "ClaimRequest"("claimCodeId");

-- CreateIndex
CREATE INDEX "ClaimRequest_businessId_status_idx" ON "ClaimRequest"("businessId", "status");

-- CreateIndex
CREATE INDEX "ClaimRequest_claimantId_createdAt_idx" ON "ClaimRequest"("claimantId", "createdAt");

-- CreateIndex
CREATE INDEX "ClaimRequest_placeId_idx" ON "ClaimRequest"("placeId");

-- AddForeignKey
ALTER TABLE "ClaimRequest" ADD CONSTRAINT "ClaimRequest_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimRequest" ADD CONSTRAINT "ClaimRequest_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimRequest" ADD CONSTRAINT "ClaimRequest_claimantId_fkey" FOREIGN KEY ("claimantId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimRequest" ADD CONSTRAINT "ClaimRequest_claimCodeId_fkey" FOREIGN KEY ("claimCodeId") REFERENCES "ClaimCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimRequest" ADD CONSTRAINT "ClaimRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill (P2.3): every card redeemed before P2 becomes an APPROVED CARD
-- claim request, dated when it was used. Codes whose place has no business
-- or whose redeemer's account is gone are skipped.
INSERT INTO "ClaimRequest" ("id","businessId","placeId","claimantId","channel","status","claimCodeId","phoneCheck","decidedAt","createdAt","updatedAt")
SELECT gen_random_uuid()::text, p."businessId", c."placeId", c."usedById", 'CARD', 'APPROVED', c."id", 'NOT_DONE', c."usedAt", c."usedAt", c."usedAt"
FROM "ClaimCode" c JOIN "Place" p ON p."id" = c."placeId"
WHERE c."usedAt" IS NOT NULL AND c."usedById" IS NOT NULL AND p."businessId" IS NOT NULL;
