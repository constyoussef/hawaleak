-- CreateTable
CREATE TABLE "PlaceOwner" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "claimCodeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaceOwner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlaceOwner_claimCodeId_key" ON "PlaceOwner"("claimCodeId");

-- CreateIndex
CREATE INDEX "PlaceOwner_userId_idx" ON "PlaceOwner"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PlaceOwner_placeId_userId_key" ON "PlaceOwner"("placeId", "userId");

-- AddForeignKey
ALTER TABLE "PlaceOwner" ADD CONSTRAINT "PlaceOwner_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceOwner" ADD CONSTRAINT "PlaceOwner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceOwner" ADD CONSTRAINT "PlaceOwner_claimCodeId_fkey" FOREIGN KEY ("claimCodeId") REFERENCES "ClaimCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data copy: every existing single owner becomes a PlaceOwner row (must run
-- before the column is dropped). Link the claim code that granted ownership
-- when it is unambiguous (the code used by this owner for this place).
INSERT INTO "PlaceOwner" ("id", "placeId", "userId", "claimCodeId", "createdAt")
SELECT gen_random_uuid()::text, p."id", p."ownerId",
       (SELECT c."id" FROM "ClaimCode" c
         WHERE c."placeId" = p."id" AND c."usedById" = p."ownerId" AND c."usedAt" IS NOT NULL
         ORDER BY c."usedAt" DESC LIMIT 1),
       COALESCE((SELECT MAX(c."usedAt") FROM "ClaimCode" c WHERE c."placeId" = p."id" AND c."usedById" = p."ownerId"), CURRENT_TIMESTAMP)
FROM "Place" p
WHERE p."ownerId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "Place" DROP CONSTRAINT "Place_ownerId_fkey";

-- AlterTable
ALTER TABLE "Place" DROP COLUMN "ownerId";
