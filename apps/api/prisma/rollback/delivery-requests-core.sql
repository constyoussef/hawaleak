-- Rollback of the delivery request core (ADR-056, delivery-plan phase 1).
--
-- Deploy the reverted code first (and keep RIDERS off), then run this. It
-- DELETES every delivery request, offer and request event. Tasks keep their
-- rows: only the link to the request (requestId, attempt, assignedAt,
-- pickedUpAt, deliveredAt, releasedReason, releasedByKind) is dropped.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/prisma/rollback/delivery-requests-core.sql
--
-- Also delete the _prisma_migrations rows for 20261227120100_delivery_requests_core
-- (and 20261227120000_delivery_enum_values if you also want that gone). The enum
-- values RELEASED (DeliveryTaskStatus), BUSINESS (DeliveryTaskSource and
-- DeliveryActorKind) are NOT removed: Postgres cannot drop an enum value, and
-- leaving them is harmless to the reverted code. Rows that already use them stay valid.
-- Safe to run again.

BEGIN;

ALTER TABLE "DeliveryTask" DROP CONSTRAINT IF EXISTS "delivery_task_active_has_rider";
DROP INDEX IF EXISTS "delivery_task_one_active_per_rider";
DROP INDEX IF EXISTS "delivery_task_one_live_per_request";

DROP TABLE IF EXISTS "DeliveryRequestEvent";
DROP TABLE IF EXISTS "DeliveryOffer";

ALTER TABLE "DeliveryTask" DROP CONSTRAINT IF EXISTS "DeliveryTask_requestId_fkey";
DROP INDEX IF EXISTS "DeliveryTask_requestId_status_idx";
ALTER TABLE "DeliveryTask"
  DROP COLUMN IF EXISTS "requestId",
  DROP COLUMN IF EXISTS "attempt",
  DROP COLUMN IF EXISTS "assignedAt",
  DROP COLUMN IF EXISTS "pickedUpAt",
  DROP COLUMN IF EXISTS "deliveredAt",
  DROP COLUMN IF EXISTS "releasedReason",
  DROP COLUMN IF EXISTS "releasedByKind";

DROP TABLE IF EXISTS "DeliveryRequest";

DROP TYPE IF EXISTS "DeliveryOfferStatus";
DROP TYPE IF EXISTS "DeliveryOfferAcceptedBy";
DROP TYPE IF EXISTS "DeliveryRequestStatus";
DROP TYPE IF EXISTS "DeliveryRequestSource";
DROP TYPE IF EXISTS "DeliveryFeePayer";
DROP TYPE IF EXISTS "DeliverySizeClass";

COMMIT;
