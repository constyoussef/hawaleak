-- P1.7 cleanup: the only irreversible step of P1 (ADR-038).
--
-- Take a Neon restore point first (deploy/vps/RUNBOOK.md §11). After this
-- runs, PlaceOwner and the P1.4 rollback path are gone.
--
-- 1. Re-run the P1.3 backfill, so a place created without a business
--    (seed scripts) gets one, and a PlaceOwner row that somehow never got
--    a membership gets one before the table goes. It only touches places
--    without a business and owners with no membership of any status, so a
--    member removed since P1.4 (status REMOVED) is never brought back.
-- 2. Place.businessId becomes NOT NULL.
-- 3. PlaceOwner is dropped (frozen since P1.4: no reads or writes).
--
-- One explicit transaction: if any step fails, nothing changes.

BEGIN;

-- ─── Backfill (same as P1.3) ──────────────────────────────────────────────
-- 1. One Business per Place without one, named and categorised like it.
CREATE TEMP TABLE "_p17_place_business" AS
SELECT p."id" AS "placeId", gen_random_uuid()::text AS "businessId"
FROM "Place" p
WHERE p."businessId" IS NULL;

INSERT INTO "Business" ("id", "name", "nameAr", "primaryCategoryId", "status", "createdAt", "updatedAt")
SELECT m."businessId", p."name", p."nameAr", p."categoryId", 'ACTIVE', p."createdAt", CURRENT_TIMESTAMP
FROM "_p17_place_business" m
JOIN "Place" p ON p."id" = m."placeId";

-- 2. Link each place to its business.
UPDATE "Place" p
SET "businessId" = m."businessId"
FROM "_p17_place_business" m
WHERE p."id" = m."placeId";

DROP TABLE "_p17_place_business";

-- 3 + 4. Each PlaceOwner without a membership gets one, ACTIVE, source
-- MIGRATION. Per business, the earliest of these owners is OWNER unless the
-- business already has an active Owner; everyone else is ADMIN. Every
-- membership created here gets an AuditEvent.
-- Unlike P1.3, where each business had one place:
-- - owners are ranked after leaving out those who already have a
--   membership, so a removed earliest owner can't take the Owner slot;
-- - ranking is per business, not per place, so a business with several
--   branches gets at most one Owner;
-- - one row per (business, user), the earliest, for an owner of several
--   branches.
WITH missing AS (
  SELECT DISTINCT ON (p."businessId", po."userId")
         po."id", po."userId", po."createdAt", p."businessId"
  FROM "PlaceOwner" po
  JOIN "Place" p ON p."id" = po."placeId"
  WHERE p."businessId" IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM "BusinessMembership" bm
      WHERE bm."businessId" = p."businessId" AND bm."userId" = po."userId"
    )
  ORDER BY p."businessId", po."userId", po."createdAt", po."id"
),
ranked AS (
  SELECT m.*, ROW_NUMBER() OVER (PARTITION BY m."businessId" ORDER BY m."createdAt", m."id") AS rn
  FROM missing m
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
  FROM ranked m
  RETURNING "id", "businessId", "userId", "role"
)
INSERT INTO "AuditEvent" ("id", "at", "actorId", "actorDomain", "action", "entityType", "entityId", "after", "reason")
SELECT gen_random_uuid()::text, CURRENT_TIMESTAMP, NULL, 'system', 'membership.created',
       'BusinessMembership', c."id",
       jsonb_build_object('businessId', c."businessId", 'userId', c."userId", 'role', c."role", 'status', 'ACTIVE', 'source', 'MIGRATION'),
       'P1.7 backfill from PlaceOwner'
FROM created c;

-- ─── Cleanup ──────────────────────────────────────────────────────────────

-- AlterTable
ALTER TABLE "Place" ALTER COLUMN "businessId" SET NOT NULL;

-- DropForeignKey
ALTER TABLE "PlaceOwner" DROP CONSTRAINT "PlaceOwner_placeId_fkey";

-- DropForeignKey
ALTER TABLE "PlaceOwner" DROP CONSTRAINT "PlaceOwner_userId_fkey";

-- DropForeignKey
ALTER TABLE "PlaceOwner" DROP CONSTRAINT "PlaceOwner_claimCodeId_fkey";

-- DropTable
DROP TABLE "PlaceOwner";

COMMIT;
