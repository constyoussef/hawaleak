-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BranchStatus" AS ENUM ('DRAFT', 'ACTIVE', 'TEMPORARILY_CLOSED', 'INACTIVE');

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "hiddenAt" TIMESTAMP(3),
ADD COLUMN     "hiddenBy" TEXT,
ADD COLUMN     "suspendedFrom" "BusinessStatus",
ADD COLUMN     "verification" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "branchStatus" "BranchStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "reopensAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Business_status_idx" ON "Business"("status");

-- CreateIndex
CREATE INDEX "Place_branchStatus_idx" ON "Place"("branchStatus");


-- Backfill (P2.1): a business with an active Owner is VERIFIED from that
-- membership's creation; the rest stay UNVERIFIED. Every place stays ACTIVE
-- (the column default), so the public filter returns the same places.
UPDATE "Business" b SET "verification" = 'VERIFIED', "verifiedAt" = m."createdAt"
FROM "BusinessMembership" m
WHERE m."businessId" = b.id AND m.role = 'OWNER' AND m.status = 'ACTIVE';
