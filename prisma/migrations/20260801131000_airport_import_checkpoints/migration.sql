CREATE TABLE "AirportDataImportItem" (
    "importId" UUID NOT NULL,
    "itemKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "error" TEXT,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AirportDataImportItem_pkey" PRIMARY KEY ("importId", "itemKey"),
    CONSTRAINT "AirportDataImportItem_importId_fkey" FOREIGN KEY ("importId")
        REFERENCES "AirportDataImport"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AirportDataImportItem_status_check" CHECK ("status" IN ('COMPLETED', 'FAILED'))
);

CREATE INDEX "AirportDataImportItem_import_status_idx"
    ON "AirportDataImportItem" ("importId", "status");

