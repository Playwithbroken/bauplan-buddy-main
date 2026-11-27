ALTER TABLE "DeliveryNote"
ADD COLUMN "reservationResolvedAt" TIMESTAMP(3),
ADD COLUMN "reservationResolvedBy" TEXT,
ADD COLUMN "reservationResolutionNote" TEXT;
