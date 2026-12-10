-- Business invites (P1.4).

-- CreateTable
CREATE TABLE "BusinessInvite" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "role" "BusinessRole" NOT NULL,
    "placeIds" TEXT[],
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "usedById" TEXT,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "BusinessInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessInvite_codeHash_key" ON "BusinessInvite"("codeHash");

-- CreateIndex
CREATE INDEX "BusinessInvite_businessId_idx" ON "BusinessInvite"("businessId");

-- AddForeignKey
ALTER TABLE "BusinessInvite" ADD CONSTRAINT "BusinessInvite_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessInvite" ADD CONSTRAINT "BusinessInvite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessInvite" ADD CONSTRAINT "BusinessInvite_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Backfill re-run (P1.4) ─────────────────────────────────────────────────
-- The P1.3 backfill, unchanged except for the audit reason. It catches card
-- claims made between the P1.3 and P1.4 deploys (they still wrote PlaceOwner)
-- and places created without a business (e.g. by the demo seed). It only
-- touches places without a business and owners without a membership, so it
-- is safe to run again (P1.7 re-runs it).

-- 1. One Business per Place without one, named and categorised like it.
CREATE TEMP TABLE "_p14_place_business" AS
SELECT p."id" AS "placeId", gen_random_uuid()::text AS "businessId"
FROM "Place" p
WHERE p."businessId" IS NULL;

INSERT INTO "Business" ("id", "name", "nameAr", "primaryCategoryId", "status", "createdAt", "updatedAt")
SELECT m."businessId", p."name", p."nameAr", p."categoryId", 'ACTIVE', p."createdAt", CURRENT_TIMESTAMP
FROM "_p14_place_business" m
JOIN "Place" p ON p."id" = m."placeId";

-- 2. Link each place to its business.
UPDATE "Place" p
SET "businessId" = m."businessId"
FROM "_p14_place_business" m
WHERE p."id" = m."placeId";

DROP TABLE "_p14_place_business";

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
       'P1.4 re-run of the P1.3 backfill'
FROM created c;
