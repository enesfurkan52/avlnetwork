CREATE TABLE "AirportDataPreviewImport" (
    "source" TEXT NOT NULL,
    "importId" UUID NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AirportDataPreviewImport_pkey" PRIMARY KEY ("source"),
    CONSTRAINT "AirportDataPreviewImport_source_check" CHECK ("source" IN ('OURAIRPORTS', 'XPLANE_APT')),
    CONSTRAINT "AirportDataPreviewImport_importId_fkey" FOREIGN KEY ("importId")
        REFERENCES "AirportDataImport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Make already downloaded rows readable without falsely marking the interrupted
-- import as complete. A completed active import always wins over this preview.
INSERT INTO "AirportDataPreviewImport" ("source", "importId", "updatedAt")
SELECT DISTINCT ON (import_data."source")
    import_data."source",
    import_data."id",
    CURRENT_TIMESTAMP
FROM "AirportDataImport" import_data
LEFT JOIN "AirportDataActiveImport" active
  ON active."source" = import_data."source"
WHERE active."source" IS NULL
  AND import_data."status" IN ('RUNNING', 'FAILED')
ORDER BY import_data."source", import_data."startedAt" DESC;

CREATE VIEW "AirportDataReadableImport" AS
SELECT
    active."source",
    active."importId",
    'ACTIVE'::TEXT AS "availability"
FROM "AirportDataActiveImport" active
UNION ALL
SELECT
    preview."source",
    preview."importId",
    'PREVIEW'::TEXT AS "availability"
FROM "AirportDataPreviewImport" preview
WHERE NOT EXISTS (
    SELECT 1
    FROM "AirportDataActiveImport" active
    WHERE active."source" = preview."source"
);

DROP VIEW "AirportCurrent";

CREATE VIEW "AirportCurrent" AS
WITH readable_ourairports AS (
    SELECT airport.*, readable."availability"
    FROM "AirportOurAirports" airport
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'OURAIRPORTS'
     AND readable."importId" = airport."importId"
),
readable_xplane AS (
    SELECT airport.*, readable."availability"
    FROM "AirportXPlane" airport
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'XPLANE_APT'
     AND readable."importId" = airport."importId"
)
SELECT
    COALESCE(ourairports."icao", xplane."icao") AS "icao",
    ourairports."iata" AS "iata",
    COALESCE(ourairports."name", xplane."name") AS "name",
    COALESCE(ourairports."elevationFt", xplane."elevationFt") AS "elevationFt",
    COALESCE(ourairports."location", xplane."location") AS "location",
    ourairports."airportType" AS "airportType",
    ourairports."municipality" AS "municipality",
    ourairports."countryCode" AS "countryCode",
    ourairports."ourAirportsId" AS "ourAirportsId",
    xplane."aptIdentifier" AS "aptIdentifier",
    (ourairports."icao" IS NOT NULL) AS "hasOurAirportsData",
    (xplane."icao" IS NOT NULL) AS "hasXPlaneData",
    ourairports."availability" AS "ourAirportsDataStatus",
    xplane."availability" AS "xPlaneDataStatus"
FROM readable_ourairports ourairports
FULL OUTER JOIN readable_xplane xplane ON xplane."icao" = ourairports."icao";
