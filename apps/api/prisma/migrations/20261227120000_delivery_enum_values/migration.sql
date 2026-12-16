-- Delivery requests, step 1 of 2 (delivery-plan 8.2, ADR-056): the new enum
-- values on their own. Postgres will not let a value added in a transaction
-- be used until that transaction has committed, and the next migration uses
-- RELEASED in an index, so they are two migrations.

-- AlterEnum
ALTER TYPE "DeliveryTaskStatus" ADD VALUE 'RELEASED';

-- AlterEnum
ALTER TYPE "DeliveryTaskSource" ADD VALUE 'BUSINESS';

-- AlterEnum
ALTER TYPE "DeliveryActorKind" ADD VALUE 'BUSINESS';
