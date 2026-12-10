-- CreateEnum
CREATE TYPE "BusinessStatus" AS ENUM ('DRAFT', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "BusinessRole" AS ENUM ('OWNER', 'ADMIN', 'BRANCH_MANAGER', 'EDITOR', 'STAFF', 'VIEWER');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED');

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "businessId" TEXT;

-- CreateTable
CREATE TABLE "Business" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "primaryCategoryId" TEXT NOT NULL,
    "status" "BusinessStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessMembership" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "BusinessRole" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "removedAt" TIMESTAMP(3),

    CONSTRAINT "BusinessMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipBranch" (
    "membershipId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,

    CONSTRAINT "MembershipBranch_pkey" PRIMARY KEY ("membershipId","placeId")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "actorDomain" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Business_primaryCategoryId_idx" ON "Business"("primaryCategoryId");

-- CreateIndex
CREATE INDEX "BusinessMembership_userId_idx" ON "BusinessMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessMembership_businessId_userId_key" ON "BusinessMembership"("businessId", "userId");

-- CreateIndex
CREATE INDEX "MembershipBranch_placeId_idx" ON "MembershipBranch"("placeId");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_at_idx" ON "AuditEvent"("entityType", "entityId", "at");

-- CreateIndex
CREATE INDEX "AuditEvent_actorId_at_idx" ON "AuditEvent"("actorId", "at");

-- CreateIndex
CREATE INDEX "Place_businessId_idx" ON "Place"("businessId");

-- AddForeignKey
ALTER TABLE "Business" ADD CONSTRAINT "Business_primaryCategoryId_fkey" FOREIGN KEY ("primaryCategoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessMembership" ADD CONSTRAINT "BusinessMembership_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessMembership" ADD CONSTRAINT "BusinessMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipBranch" ADD CONSTRAINT "MembershipBranch_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "BusinessMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipBranch" ADD CONSTRAINT "MembershipBranch_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One ACTIVE OWNER per business (P1.3). Partial, so Prisma can't express it.
CREATE UNIQUE INDEX "BusinessMembership_one_active_owner"
  ON "BusinessMembership"("businessId")
  WHERE "role" = 'OWNER' AND "status" = 'ACTIVE';

-- ─── Backfill (P1.3) ──────────────────────────────────────────────────────
-- Written to be safe to run again (P1.4 and P1.7 re-run it to catch places
-- and owners added in between): it only touches places without a business
-- and owners without a membership.

-- 1. One Business per Place without one, named and categorised like it.
CREATE TEMP TABLE "_p13_place_business" AS
SELECT p."id" AS "placeId", gen_random_uuid()::text AS "businessId"
FROM "Place" p
WHERE p."businessId" IS NULL;

INSERT INTO "Business" ("id", "name", "nameAr", "primaryCategoryId", "status", "createdAt", "updatedAt")
SELECT m."businessId", p."name", p."nameAr", p."categoryId", 'ACTIVE', p."createdAt", CURRENT_TIMESTAMP
FROM "_p13_place_business" m
JOIN "Place" p ON p."id" = m."placeId";

-- 2. Link each place to its business.
UPDATE "Place" p
SET "businessId" = m."businessId"
FROM "_p13_place_business" m
WHERE p."id" = m."placeId";

DROP TABLE "_p13_place_business";

-- 3 + 4. Each PlaceOwner without a membership gets one, ACTIVE, source
-- MIGRATION. Per place, the earliest owner (by createdAt) is OWNER unless
-- the business already has an active Owner; everyone else is ADMIN. Every
-- membership created here gets an AuditEvent.
WITH ranked AS (
  SELECT po."userId", po."createdAt", p."businessId",
         ROW_NUMBER() OVER (PARTITION BY po."placeId" ORDER BY po."createdAt", po."id") AS rn
  FROM "PlaceOwner" po
  JOIN "Place" p ON p."id" = po."placeId"
  WHERE p."businessId" IS NOT NULL
),
missing AS (
  SELECT r.*
  FROM ranked r
  WHERE NOT EXISTS (
    SELECT 1 FROM "BusinessMembership" bm
    WHERE bm."businessId" = r."businessId" AND bm."userId" = r."userId"
  )
),
created AS (
  INSERT INTO "BusinessMembership" ("id", "businessId", "userId", "role", "status", "version", "source", "createdAt", "updatedAt")
  SELECT gen_random_uuid()::text, m."businessId", m."userId",
         CASE
           WHEN m.rn = 1 AND NOT EXISTS (
             SELECT 1 FROM "BusinessMembership" o
             WHERE o."businessId" = m."businessId" AND o."role" = 'OWNER' AND o."status" = 'ACTIVE'
           ) THEN 'OWNER'::"BusinessRole"
           ELSE 'ADMIN'::"BusinessRole"
         END,
         'ACTIVE', 0, 'MIGRATION', m."createdAt", CURRENT_TIMESTAMP
  FROM missing m
  RETURNING "id", "businessId", "userId", "role"
)
INSERT INTO "AuditEvent" ("id", "at", "actorId", "actorDomain", "action", "entityType", "entityId", "after", "reason")
SELECT gen_random_uuid()::text, CURRENT_TIMESTAMP, NULL, 'system', 'membership.created',
       'BusinessMembership', c."id",
       jsonb_build_object('businessId', c."businessId", 'userId', c."userId", 'role', c."role", 'status', 'ACTIVE', 'source', 'MIGRATION'),
       'P1.3 backfill from PlaceOwner'
FROM created c;
