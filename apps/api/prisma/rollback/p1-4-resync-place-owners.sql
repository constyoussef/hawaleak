-- Rollback of P1.4 only: bring PlaceOwner back in line with memberships.
--
-- From P1.4 on, ownership lives in BusinessMembership and PlaceOwner is
-- frozen. If P1.4 is reverted, the old code checks PlaceOwner again, so run
-- this once, right after the revert is deployed (P1.7 drops PlaceOwner; after
-- P1.7 there is nothing to roll back to):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/p1-4-resync-place-owners.sql
--
-- Old ownership was "may edit the place", so a PlaceOwner row stands for an
-- ACTIVE membership whose role may edit branches (Owner, Admin, Branch
-- Manager, Editor) on a place it can reach (no branch limit, or one that
-- includes the place). Staff and Viewers have no equivalent and get none.
-- The 3-owner cap is not re-applied: the old code checks it only on claims.
-- Safe to run again.

BEGIN;

CREATE TEMP TABLE "_p14_editor" ON COMMIT DROP AS
SELECT p."id" AS "placeId", m."userId", MIN(m."createdAt") AS "since"
FROM "BusinessMembership" m
JOIN "Place" p ON p."businessId" = m."businessId"
WHERE m."status" = 'ACTIVE'
  AND m."role" IN ('OWNER', 'ADMIN', 'BRANCH_MANAGER', 'EDITOR')
  AND (
    NOT EXISTS (SELECT 1 FROM "MembershipBranch" b WHERE b."membershipId" = m."id")
    OR EXISTS (SELECT 1 FROM "MembershipBranch" b WHERE b."membershipId" = m."id" AND b."placeId" = p."id")
  )
GROUP BY p."id", m."userId";

-- 1. Members added since P1.4 (cards, invites) can edit again.
INSERT INTO "PlaceOwner" ("id", "placeId", "userId", "createdAt")
SELECT gen_random_uuid()::text, e."placeId", e."userId", e."since"
FROM "_p14_editor" e
ON CONFLICT ("placeId", "userId") DO NOTHING;

-- 2. Members removed (or narrowed) since P1.4 lose the place again.
DELETE FROM "PlaceOwner" po
WHERE NOT EXISTS (
  SELECT 1 FROM "_p14_editor" e WHERE e."placeId" = po."placeId" AND e."userId" = po."userId"
);

COMMIT;
