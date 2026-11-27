CREATE TYPE "DeliveryAcceptanceOutcome" AS ENUM ('ACCEPTED_WITHOUT_RESERVATION', 'ACCEPTED_WITH_RESERVATION');

ALTER TABLE "DeliveryNote"
ADD COLUMN "acceptanceOutcome" "DeliveryAcceptanceOutcome";
