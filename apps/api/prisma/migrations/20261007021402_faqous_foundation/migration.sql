-- CreateEnum
CREATE TYPE "PlaceSource" AS ENUM ('FIELD', 'ADMIN', 'OWNER', 'DEMO');

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "collectedAt" TIMESTAMP(3),
ADD COLUMN     "collectedById" TEXT,
ADD COLUMN     "source" "PlaceSource" NOT NULL DEFAULT 'ADMIN',
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PlaceHours" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opensMin" INTEGER NOT NULL,
    "closesMin" INTEGER NOT NULL,

    CONSTRAINT "PlaceHours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceHoursException" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "opensMin" INTEGER,
    "closesMin" INTEGER,
    "label" TEXT,

    CONSTRAINT "PlaceHoursException_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlaceHours_placeId_idx" ON "PlaceHours"("placeId");

-- CreateIndex
CREATE INDEX "PlaceHoursException_placeId_idx" ON "PlaceHoursException"("placeId");

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceHours" ADD CONSTRAINT "PlaceHours_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceHoursException" ADD CONSTRAINT "PlaceHoursException_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data: mark existing demo-seed places so they're identifiable by source.
UPDATE "Place" SET "source" = 'DEMO' WHERE "id" LIKE 'demo-%';
