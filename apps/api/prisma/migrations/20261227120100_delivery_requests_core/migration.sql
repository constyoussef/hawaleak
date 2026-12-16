-- Delivery requests, step 2 of 2 (delivery-plan 8.2 to 8.4, ADR-056): the
-- request, offer and request-event tables, the new DeliveryTask columns, and
-- the database guarantees Prisma cannot express (partial unique indexes and
-- check constraints). Additive only; money is phase 6, so there is no ledger.

-- Pre-flight (8.4): stop here, changing nothing, if existing rows would break
-- the new rules. A person fixes the data and runs the migration again.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "DeliveryTask"
    WHERE "riderId" IS NOT NULL AND "status" IN ('ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF')
    GROUP BY "riderId" HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'delivery pre-flight: a rider has more than one active task; fix it before migrating';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "DeliveryTask"
    WHERE "riderId" IS NULL AND "status" IN ('ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF')
  ) THEN
    RAISE EXCEPTION 'delivery pre-flight: an active task has no rider; fix it before migrating';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "DeliveryRequestSource" AS ENUM ('ADMIN', 'BUSINESS_MANUAL', 'BUSINESS_ORDER', 'CUSTOMER_REQUEST');

-- CreateEnum
CREATE TYPE "DeliveryRequestStatus" AS ENUM ('PENDING', 'OFFERING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'UNFULFILLED', 'FAILED_RETURNED');

-- CreateEnum
CREATE TYPE "DeliveryOfferStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN', 'RELEASED');

-- CreateEnum
CREATE TYPE "DeliveryOfferAcceptedBy" AS ENUM ('RIDER', 'STAFF_OVERRIDE');

-- CreateEnum
CREATE TYPE "DeliveryFeePayer" AS ENUM ('CUSTOMER_CASH', 'BUSINESS');

-- CreateEnum
CREATE TYPE "DeliverySizeClass" AS ENUM ('SMALL', 'MEDIUM', 'LARGE');

-- AlterTable
ALTER TABLE "DeliveryTask" ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "attempt" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "pickedUpAt" TIMESTAMP(3),
ADD COLUMN     "releasedByKind" "DeliveryActorKind",
ADD COLUMN     "releasedReason" TEXT,
ADD COLUMN     "requestId" TEXT;

-- CreateTable
CREATE TABLE "DeliveryRequest" (
    "id" TEXT NOT NULL,
    "source" "DeliveryRequestSource" NOT NULL,
    "requesterUserId" TEXT NOT NULL,
    "requesterBusinessId" TEXT,
    "requesterPlaceId" TEXT,
    "orderId" TEXT,
    "idempotencyKey" TEXT,
    "idempotencyHash" TEXT,
    "pickupPlaceId" TEXT NOT NULL,
    "pickupLabel" TEXT NOT NULL,
    "pickupLat" DOUBLE PRECISION NOT NULL,
    "pickupLng" DOUBLE PRECISION NOT NULL,
    "pickupPhone" TEXT,
    "dropoffLabel" TEXT NOT NULL,
    "dropoffLat" DOUBLE PRECISION NOT NULL,
    "dropoffLng" DOUBLE PRECISION NOT NULL,
    "dropoffAddressText" TEXT,
    "dropoffNote" TEXT,
    "recipientName" TEXT,
    "recipientPhone" TEXT,
    "recipientMaskedAt" TIMESTAMP(3),
    "cargoDescription" TEXT NOT NULL,
    "sizeClass" "DeliverySizeClass" NOT NULL DEFAULT 'SMALL',
    "feeGrossPiasters" INTEGER NOT NULL DEFAULT 0,
    "commissionBps" INTEGER NOT NULL DEFAULT 0,
    "commissionPiasters" INTEGER NOT NULL DEFAULT 0,
    "pricingRuleId" TEXT,
    "feePayer" "DeliveryFeePayer" NOT NULL DEFAULT 'CUSTOMER_CASH',
    "goodsCashPiasters" INTEGER NOT NULL DEFAULT 0,
    "cashToCollectPiasters" INTEGER NOT NULL DEFAULT 0,
    "status" "DeliveryRequestStatus" NOT NULL DEFAULT 'PENDING',
    "round" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "cancelledByKind" "DeliveryActorKind",
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryOffer" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "status" "DeliveryOfferStatus" NOT NULL DEFAULT 'OFFERED',
    "offeredById" TEXT,
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "acceptedBy" "DeliveryOfferAcceptedBy",

    CONSTRAINT "DeliveryOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryRequestEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "from" "DeliveryRequestStatus",
    "to" "DeliveryRequestStatus" NOT NULL,
    "action" TEXT NOT NULL,
    "actorKind" "DeliveryActorKind" NOT NULL,
    "actorId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "idempotencyKey" TEXT,

    CONSTRAINT "DeliveryRequestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeliveryRequest_status_createdAt_idx" ON "DeliveryRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryRequest_requesterBusinessId_createdAt_idx" ON "DeliveryRequest"("requesterBusinessId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryRequest_requesterPlaceId_idx" ON "DeliveryRequest"("requesterPlaceId");

-- CreateIndex
CREATE INDEX "DeliveryRequest_pickupPlaceId_idx" ON "DeliveryRequest"("pickupPlaceId");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRequest_requesterUserId_idempotencyKey_key" ON "DeliveryRequest"("requesterUserId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "DeliveryOffer_riderId_status_idx" ON "DeliveryOffer"("riderId", "status");

-- CreateIndex
CREATE INDEX "DeliveryOffer_status_expiresAt_idx" ON "DeliveryOffer"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "DeliveryOffer_requestId_status_idx" ON "DeliveryOffer"("requestId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryOffer_requestId_riderId_round_key" ON "DeliveryOffer"("requestId", "riderId", "round");

-- CreateIndex
CREATE INDEX "DeliveryRequestEvent_requestId_at_idx" ON "DeliveryRequestEvent"("requestId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRequestEvent_requestId_idempotencyKey_key" ON "DeliveryRequestEvent"("requestId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "DeliveryTask_requestId_status_idx" ON "DeliveryTask"("requestId", "status");

-- AddForeignKey
ALTER TABLE "DeliveryTask" ADD CONSTRAINT "DeliveryTask_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "DeliveryRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "DeliveryRequest_requesterUserId_fkey" FOREIGN KEY ("requesterUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "DeliveryRequest_requesterBusinessId_fkey" FOREIGN KEY ("requesterBusinessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "DeliveryRequest_pickupPlaceId_fkey" FOREIGN KEY ("pickupPlaceId") REFERENCES "Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryOffer" ADD CONSTRAINT "DeliveryOffer_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "DeliveryRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryOffer" ADD CONSTRAINT "DeliveryOffer_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "RiderProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequestEvent" ADD CONSTRAINT "DeliveryRequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "DeliveryRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Database guarantees (8.4). Partial unique indexes: one active task per rider.
CREATE UNIQUE INDEX "delivery_task_one_active_per_rider"
  ON "DeliveryTask" ("riderId")
  WHERE "riderId" IS NOT NULL
    AND "status" IN ('ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF');

-- One live task per request.
CREATE UNIQUE INDEX "delivery_task_one_live_per_request"
  ON "DeliveryTask" ("requestId")
  WHERE "requestId" IS NOT NULL
    AND "status" NOT IN ('DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED', 'RELEASED');

-- One accepted offer per request.
CREATE UNIQUE INDEX "delivery_offer_one_accepted"
  ON "DeliveryOffer" ("requestId") WHERE "status" = 'ACCEPTED';

-- One open offer per (request, rider).
CREATE UNIQUE INDEX "delivery_offer_one_open_per_rider"
  ON "DeliveryOffer" ("requestId", "riderId") WHERE "status" = 'OFFERED';

-- (The request idempotency index, one per requester and key, is the Prisma
-- unique "DeliveryRequest_requesterUserId_idempotencyKey_key" above.)

-- Check constraints (8.4).
ALTER TABLE "DeliveryTask" ADD CONSTRAINT "delivery_task_active_has_rider"
  CHECK ("status" NOT IN ('ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF') OR "riderId" IS NOT NULL);

ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "delivery_request_money"
  CHECK (
    "feeGrossPiasters" >= 0
    AND "commissionPiasters" BETWEEN 0 AND "feeGrossPiasters"
    AND "commissionBps" BETWEEN 0 AND 10000
    AND "goodsCashPiasters" >= 0
    AND "cashToCollectPiasters" >= "goodsCashPiasters"
  );

ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "delivery_request_requester_per_source"
  CHECK (
    (
      ("source" = 'ADMIN' AND "requesterBusinessId" IS NULL AND "requesterPlaceId" IS NULL)
      OR ("source" IN ('BUSINESS_MANUAL', 'BUSINESS_ORDER') AND "requesterBusinessId" IS NOT NULL AND "requesterPlaceId" IS NOT NULL)
      OR ("source" = 'CUSTOMER_REQUEST' AND "requesterBusinessId" IS NULL)
    )
    AND ("source" <> 'BUSINESS_ORDER' OR "orderId" IS NOT NULL)
  );

ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "delivery_request_masked_recipient"
  CHECK ("recipientMaskedAt" IS NULL OR ("recipientName" IS NULL AND "recipientPhone" IS NULL));

ALTER TABLE "DeliveryOffer" ADD CONSTRAINT "delivery_offer_expires_after_offered"
  CHECK ("expiresAt" > "offeredAt");
