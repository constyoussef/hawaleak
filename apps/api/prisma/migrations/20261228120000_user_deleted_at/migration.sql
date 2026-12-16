-- ADR-061: account deletion anonymises the User row in place (tombstone).
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);
