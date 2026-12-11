-- CreateEnum
CREATE TYPE "UsageKind" AS ENUM ('APP_OPEN', 'PLACE_VIEW', 'CALL', 'WHATSAPP', 'DIRECTIONS');

-- CreateTable
CREATE TABLE "UsageEvent" (
    "id" TEXT NOT NULL,
    "kind" "UsageKind" NOT NULL,
    "installId" UUID NOT NULL,
    "placeId" TEXT,
    "areaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageSearch" (
    "id" UUID NOT NULL,
    "words" TEXT NOT NULL,
    "resultCount" INTEGER NOT NULL,
    "areaId" TEXT,
    "day" DATE NOT NULL,

    CONSTRAINT "UsageSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageDaily" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "areaId" TEXT,
    "kind" "UsageKind" NOT NULL,
    "placeId" TEXT,
    "count" INTEGER NOT NULL,
    "uniqueInstalls" INTEGER NOT NULL,

    CONSTRAINT "UsageDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageSearchDaily" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "areaId" TEXT,
    "searches" INTEGER NOT NULL,
    "zeroResults" INTEGER NOT NULL,

    CONSTRAINT "UsageSearchDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageRollup" (
    "day" DATE NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageRollup_pkey" PRIMARY KEY ("day")
);

-- CreateIndex
CREATE INDEX "UsageEvent_createdAt_kind_idx" ON "UsageEvent"("createdAt", "kind");

-- CreateIndex
CREATE INDEX "UsageEvent_placeId_kind_idx" ON "UsageEvent"("placeId", "kind");

-- CreateIndex
CREATE INDEX "UsageSearch_day_idx" ON "UsageSearch"("day");

-- CreateIndex
CREATE INDEX "UsageDaily_day_idx" ON "UsageDaily"("day");

-- CreateIndex
CREATE INDEX "UsageDaily_placeId_kind_day_idx" ON "UsageDaily"("placeId", "kind", "day");

-- CreateIndex
CREATE INDEX "UsageSearchDaily_day_idx" ON "UsageSearchDaily"("day");

-- AddForeignKey
ALTER TABLE "UsageEvent" ADD CONSTRAINT "UsageEvent_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageEvent" ADD CONSTRAINT "UsageEvent_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageSearch" ADD CONSTRAINT "UsageSearch_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageDaily" ADD CONSTRAINT "UsageDaily_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageDaily" ADD CONSTRAINT "UsageDaily_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageSearchDaily" ADD CONSTRAINT "UsageSearchDaily_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

