CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE "AirportDataImport" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "source" TEXT NOT NULL,
    "sourceUri" TEXT NOT NULL,
    "formatVersion" TEXT,
    "etag" TEXT,
    "lastModified" TEXT,
    "contentSha256" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "recordCounts" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "AirportDataImport_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AirportDataImport_source_check" CHECK ("source" IN ('OURAIRPORTS', 'XPLANE_APT')),
    CONSTRAINT "AirportDataImport_status_check" CHECK ("status" IN ('RUNNING', 'COMPLETED', 'FAILED'))
);

CREATE INDEX "AirportDataImport_source_startedAt_idx"
    ON "AirportDataImport" ("source", "startedAt" DESC);

CREATE TABLE "AirportDataActiveImport" (
    "source" TEXT NOT NULL,
    "importId" UUID NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AirportDataActiveImport_pkey" PRIMARY KEY ("source"),
    CONSTRAINT "AirportDataActiveImport_source_check" CHECK ("source" IN ('OURAIRPORTS', 'XPLANE_APT')),
    CONSTRAINT "AirportDataActiveImport_importId_fkey" FOREIGN KEY ("importId")
        REFERENCES "AirportDataImport"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "AirportOurAirports" (
    "importId" UUID NOT NULL,
    "icao" VARCHAR(4) NOT NULL,
    "ourAirportsId" BIGINT NOT NULL,
    "iata" VARCHAR(3),
    "name" TEXT NOT NULL,
    "airportType" TEXT,
    "municipality" TEXT,
    "countryCode" VARCHAR(2),
    "elevationFt" INTEGER,
    "location" geometry(Point, 4326) NOT NULL,

    CONSTRAINT "AirportOurAirports_pkey" PRIMARY KEY ("importId", "icao"),
    CONSTRAINT "AirportOurAirports_importId_fkey" FOREIGN KEY ("importId")
        REFERENCES "AirportDataImport"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AirportOurAirports_icao_check" CHECK ("icao" ~ '^[A-Z0-9]{4}$')
);

CREATE UNIQUE INDEX "AirportOurAirports_importId_sourceId_key"
    ON "AirportOurAirports" ("importId", "ourAirportsId");
CREATE INDEX "AirportOurAirports_location_gist"
    ON "AirportOurAirports" USING GIST ("location");

CREATE TABLE "AirportFrequencyOurAirports" (
    "importId" UUID NOT NULL,
    "sourceId" BIGINT NOT NULL,
    "airportIcao" VARCHAR(4) NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT,
    "frequencyMhz" NUMERIC(8, 3) NOT NULL,

    CONSTRAINT "AirportFrequencyOurAirports_pkey" PRIMARY KEY ("importId", "sourceId"),
    CONSTRAINT "AirportFrequencyOurAirports_airport_fkey" FOREIGN KEY ("importId", "airportIcao")
        REFERENCES "AirportOurAirports"("importId", "icao") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AirportFrequencyOurAirports_airport_idx"
    ON "AirportFrequencyOurAirports" ("importId", "airportIcao", "type");

CREATE TABLE "AirportXPlane" (
    "importId" UUID NOT NULL,
    "icao" VARCHAR(4) NOT NULL,
    "aptIdentifier" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "facilityType" TEXT NOT NULL,
    "elevationFt" INTEGER,
    "location" geometry(Point, 4326),

    CONSTRAINT "AirportXPlane_pkey" PRIMARY KEY ("importId", "icao"),
    CONSTRAINT "AirportXPlane_importId_fkey" FOREIGN KEY ("importId")
        REFERENCES "AirportDataImport"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AirportXPlane_icao_check" CHECK ("icao" ~ '^[A-Z0-9]{4}$')
);

CREATE INDEX "AirportXPlane_location_gist"
    ON "AirportXPlane" USING GIST ("location");

CREATE TABLE "AirportRunwayXPlane" (
    "importId" UUID NOT NULL,
    "airportIcao" VARCHAR(4) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "lowIdent" TEXT NOT NULL,
    "highIdent" TEXT NOT NULL,
    "widthM" DOUBLE PRECISION NOT NULL,
    "surfaceCode" INTEGER,
    "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "geometry" geometry(LineString, 4326) NOT NULL,

    CONSTRAINT "AirportRunwayXPlane_pkey" PRIMARY KEY ("importId", "airportIcao", "sequence"),
    CONSTRAINT "AirportRunwayXPlane_airport_fkey" FOREIGN KEY ("importId", "airportIcao")
        REFERENCES "AirportXPlane"("importId", "icao") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AirportRunwayXPlane_airport_idx"
    ON "AirportRunwayXPlane" ("importId", "airportIcao");
CREATE INDEX "AirportRunwayXPlane_geometry_gist"
    ON "AirportRunwayXPlane" USING GIST ("geometry");

CREATE TABLE "AirportTaxiwayXPlane" (
    "importId" UUID NOT NULL,
    "airportIcao" VARCHAR(4) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "name" TEXT,
    "featureKind" TEXT NOT NULL,
    "surfaceCode" INTEGER,
    "widthClass" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "geometry" geometry(Geometry, 4326) NOT NULL,

    CONSTRAINT "AirportTaxiwayXPlane_pkey" PRIMARY KEY ("importId", "airportIcao", "sequence"),
    CONSTRAINT "AirportTaxiwayXPlane_airport_fkey" FOREIGN KEY ("importId", "airportIcao")
        REFERENCES "AirportXPlane"("importId", "icao") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AirportTaxiwayXPlane_airport_idx"
    ON "AirportTaxiwayXPlane" ("importId", "airportIcao");
CREATE INDEX "AirportTaxiwayXPlane_geometry_gist"
    ON "AirportTaxiwayXPlane" USING GIST ("geometry");

CREATE TABLE "AirportApronXPlane" (
    "importId" UUID NOT NULL,
    "airportIcao" VARCHAR(4) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "name" TEXT,
    "surfaceCode" INTEGER,
    "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "geometry" geometry(MultiPolygon, 4326) NOT NULL,

    CONSTRAINT "AirportApronXPlane_pkey" PRIMARY KEY ("importId", "airportIcao", "sequence"),
    CONSTRAINT "AirportApronXPlane_airport_fkey" FOREIGN KEY ("importId", "airportIcao")
        REFERENCES "AirportXPlane"("importId", "icao") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AirportApronXPlane_airport_idx"
    ON "AirportApronXPlane" ("importId", "airportIcao");
CREATE INDEX "AirportApronXPlane_geometry_gist"
    ON "AirportApronXPlane" USING GIST ("geometry");

CREATE TABLE "AirportGateXPlane" (
    "importId" UUID NOT NULL,
    "airportIcao" VARCHAR(4) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "headingDeg" DOUBLE PRECISION NOT NULL,
    "gateType" TEXT NOT NULL,
    "aircraftTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "airlines" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "geometry" geometry(Point, 4326) NOT NULL,

    CONSTRAINT "AirportGateXPlane_pkey" PRIMARY KEY ("importId", "airportIcao", "sequence"),
    CONSTRAINT "AirportGateXPlane_airport_fkey" FOREIGN KEY ("importId", "airportIcao")
        REFERENCES "AirportXPlane"("importId", "icao") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AirportGateXPlane_airport_idx"
    ON "AirportGateXPlane" ("importId", "airportIcao");
CREATE INDEX "AirportGateXPlane_geometry_gist"
    ON "AirportGateXPlane" USING GIST ("geometry");

CREATE VIEW "AirportCurrent" AS
WITH active_ourairports AS (
    SELECT airport.*
    FROM "AirportOurAirports" airport
    JOIN "AirportDataActiveImport" active
      ON active."source" = 'OURAIRPORTS' AND active."importId" = airport."importId"
),
active_xplane AS (
    SELECT airport.*
    FROM "AirportXPlane" airport
    JOIN "AirportDataActiveImport" active
      ON active."source" = 'XPLANE_APT' AND active."importId" = airport."importId"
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
    (xplane."icao" IS NOT NULL) AS "hasXPlaneData"
FROM active_ourairports ourairports
FULL OUTER JOIN active_xplane xplane ON xplane."icao" = ourairports."icao";

