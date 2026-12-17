-- ADR-063: rider account deletion tombstones RiderProfile alongside User.
-- AlterEnum
ALTER TYPE "RiderStatus" ADD VALUE 'DELETED';

-- AlterTable
ALTER TABLE "RiderProfile" ADD COLUMN     "deletedAt" TIMESTAMP(3);
