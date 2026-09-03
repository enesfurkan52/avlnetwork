import { Pool, type PoolClient } from "pg";

import type {
  AirportDataSource,
  AirportDataWriter,
  ImportRecordCounts,
  ImportRun,
  OurAirportsAirportRecord,
  OurAirportsFrequencyRecord,
  XPlaneAirportRecord,
} from "./types";

function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(
    0,
    2_000,
  );
}

const GEOMETRY_BATCH_SIZE = 12;

function batches<T>(records: readonly T[]): readonly (readonly T[])[] {
  const result: T[][] = [];
  for (let index = 0; index < records.length; index += GEOMETRY_BATCH_SIZE) {
    result.push(records.slice(index, index + GEOMETRY_BATCH_SIZE));
  }
  return result;
}

export class PostgisAirportDataWriter implements AirportDataWriter {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl, max: 3 });
    this.pool.on("error", (error) => {
      // A PostgreSQL backend can be terminated independently of the importer.
      // Handling the pool event prevents an idle-client error from becoming an
      // unhandled process exception; the in-flight item remains resumable.
      console.error("Airport importer database connection failed", {
        error: errorMessage(error),
      });
    });
  }

  async beginImport(
    source: AirportDataSource,
    sourceUri: string,
    formatVersion: string,
  ): Promise<ImportRun> {
    const result = await this.pool.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO "AirportDataImport" ("source", "sourceUri", "formatVersion")
         VALUES ($1, $2, $3)
         RETURNING "id", "source"
       )
       INSERT INTO "AirportDataPreviewImport" ("source", "importId", "updatedAt")
       SELECT "source", "id", CURRENT_TIMESTAMP FROM created
       ON CONFLICT ("source") DO UPDATE SET
         "importId" = EXCLUDED."importId", "updatedAt" = EXCLUDED."updatedAt"
       RETURNING "importId"::text AS "id"`,
      [source, sourceUri, formatVersion],
    );
    return { id: result.rows[0]!.id, source };
  }

  async resumeImport(
    id: string,
    source: AirportDataSource,
  ): Promise<ImportRun> {
    const result = await this.pool.query<{ id: string }>(
      `UPDATE "AirportDataImport"
       SET "status" = 'RUNNING', "completedAt" = NULL, "error" = NULL
       WHERE "id" = $1::uuid AND "source" = $2 AND "status" IN ('RUNNING', 'FAILED')
       RETURNING "id"::text AS "id"`,
      [id, source],
    );
    if (!result.rows[0]) throw new Error(`Import ${id} cannot be resumed.`);
    await this.pool.query(
      `INSERT INTO "AirportDataPreviewImport" ("source", "importId", "updatedAt")
       VALUES ($1, $2::uuid, CURRENT_TIMESTAMP)
       ON CONFLICT ("source") DO UPDATE SET
         "importId" = EXCLUDED."importId", "updatedAt" = EXCLUDED."updatedAt"`,
      [source, id],
    );
    return { id: result.rows[0].id, source };
  }

  async insertOurAirports(
    run: ImportRun,
    records: readonly OurAirportsAirportRecord[],
  ): Promise<void> {
    if (records.length === 0) return;
    await this.pool.query(
      `INSERT INTO "AirportOurAirports" (
         "importId", "icao", "ourAirportsId", "iata", "name", "airportType",
         "municipality", "countryCode", "elevationFt", "location"
       )
       SELECT
         $1::uuid, record."icao", record."ourAirportsId", record."iata", record."name",
         record."airportType", record."municipality", record."countryCode",
         record."elevationFt",
         ST_SetSRID(ST_MakePoint(record."longitude", record."latitude"), 4326)
       FROM jsonb_to_recordset($2::jsonb) AS record(
         "icao" text, "ourAirportsId" bigint, "iata" text, "name" text,
         "airportType" text, "municipality" text, "countryCode" text,
         "elevationFt" integer, "longitude" double precision, "latitude" double precision
       )
       ON CONFLICT ("importId", "icao") DO UPDATE SET
         "ourAirportsId" = EXCLUDED."ourAirportsId",
         "iata" = EXCLUDED."iata",
         "name" = EXCLUDED."name",
         "airportType" = EXCLUDED."airportType",
         "municipality" = EXCLUDED."municipality",
         "countryCode" = EXCLUDED."countryCode",
         "elevationFt" = EXCLUDED."elevationFt",
         "location" = EXCLUDED."location"`,
      [run.id, JSON.stringify(records)],
    );
  }

  async completedItems(run: ImportRun): Promise<ReadonlySet<string>> {
    const result = await this.pool.query<{ itemKey: string }>(
      `SELECT "itemKey" FROM "AirportDataImportItem"
       WHERE "importId" = $1::uuid AND "status" = 'COMPLETED'`,
      [run.id],
    );
    return new Set(result.rows.map((row) => row.itemKey));
  }

  async completeItem(run: ImportRun, itemKey: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO "AirportDataImportItem" (
         "importId", "itemKey", "status", "attempts", "error", "completedAt"
       ) VALUES ($1::uuid, $2, 'COMPLETED', 1, NULL, CURRENT_TIMESTAMP)
       ON CONFLICT ("importId", "itemKey") DO UPDATE SET
         "status" = 'COMPLETED',
         "attempts" = "AirportDataImportItem"."attempts" + 1,
         "error" = NULL,
         "completedAt" = CURRENT_TIMESTAMP`,
      [run.id, itemKey],
    );
  }

  async failItem(
    run: ImportRun,
    itemKey: string,
    error: unknown,
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO "AirportDataImportItem" (
         "importId", "itemKey", "status", "attempts", "error", "completedAt"
       ) VALUES ($1::uuid, $2, 'FAILED', 1, $3, CURRENT_TIMESTAMP)
       ON CONFLICT ("importId", "itemKey") DO UPDATE SET
         "status" = 'FAILED',
         "attempts" = "AirportDataImportItem"."attempts" + 1,
         "error" = EXCLUDED."error",
         "completedAt" = CURRENT_TIMESTAMP`,
      [run.id, itemKey, errorMessage(error)],
    );
  }

  async summarizeImport(run: ImportRun): Promise<ImportRecordCounts> {
    const result = await this.pool.query<{
      airports: string;
      frequencies: string;
      runways: string;
      taxiways: string;
      aprons: string;
      gates: string;
      failures: string;
      sceneryPackages: string;
    }>(
      `SELECT
         CASE WHEN $2 = 'OURAIRPORTS'
           THEN (SELECT count(*)::text FROM "AirportOurAirports" WHERE "importId" = $1::uuid)
           ELSE (SELECT count(*)::text FROM "AirportXPlane" WHERE "importId" = $1::uuid)
         END AS "airports",
         (SELECT count(*)::text FROM "AirportFrequencyOurAirports" WHERE "importId" = $1::uuid) AS "frequencies",
         (SELECT count(*)::text FROM "AirportRunwayXPlane" WHERE "importId" = $1::uuid) AS "runways",
         (SELECT count(*)::text FROM "AirportTaxiwayXPlane" WHERE "importId" = $1::uuid) AS "taxiways",
         (SELECT count(*)::text FROM "AirportApronXPlane" WHERE "importId" = $1::uuid) AS "aprons",
         (SELECT count(*)::text FROM "AirportGateXPlane" WHERE "importId" = $1::uuid) AS "gates",
         (SELECT count(*)::text FROM "AirportDataImportItem" WHERE "importId" = $1::uuid AND "status" = 'FAILED') AS "failures",
         (SELECT count(*)::text FROM "AirportDataImportItem" WHERE "importId" = $1::uuid) AS "sceneryPackages"`,
      [run.id, run.source],
    );
    return Object.fromEntries(
      Object.entries(result.rows[0]!).map(([key, value]) => [
        key,
        Number(value),
      ]),
    );
  }

  async insertOurAirportsFrequencies(
    run: ImportRun,
    records: readonly OurAirportsFrequencyRecord[],
  ): Promise<void> {
    if (records.length === 0) return;
    await this.pool.query(
      `INSERT INTO "AirportFrequencyOurAirports" (
         "importId", "sourceId", "airportIcao", "type", "description", "frequencyMhz"
       )
       SELECT
         $1::uuid, record."sourceId", record."airportIcao", record."type",
         record."description", record."frequencyMhz"
       FROM jsonb_to_recordset($2::jsonb) AS record(
         "sourceId" bigint, "airportIcao" text, "type" text,
         "description" text, "frequencyMhz" numeric
       )
       ON CONFLICT ("importId", "sourceId") DO UPDATE SET
         "airportIcao" = EXCLUDED."airportIcao",
         "type" = EXCLUDED."type",
         "description" = EXCLUDED."description",
         "frequencyMhz" = EXCLUDED."frequencyMhz"`,
      [run.id, JSON.stringify(records)],
    );
  }

  private async replaceRunways(
    client: PoolClient,
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ) {
    if (airport.runways.length === 0) return;
    await client.query(
      `INSERT INTO "AirportRunwayXPlane" (
         "importId", "airportIcao", "sequence", "lowIdent", "highIdent",
         "widthM", "surfaceCode", "details", "geometry"
       )
       SELECT
         $1::uuid, $2, record."sequence", record."lowIdent", record."highIdent",
         record."widthM", record."surfaceCode", record."details",
         ST_SetSRID(ST_MakeLine(
           ST_MakePoint((record."geometry"->0->>0)::double precision, (record."geometry"->0->>1)::double precision),
           ST_MakePoint((record."geometry"->1->>0)::double precision, (record."geometry"->1->>1)::double precision)
         ), 4326)
       FROM jsonb_to_recordset($3::jsonb) AS record(
         "sequence" integer, "lowIdent" text, "highIdent" text,
         "widthM" double precision, "surfaceCode" integer,
         "details" jsonb, "geometry" jsonb
       )`,
      [run.id, airport.icao, JSON.stringify(airport.runways)],
    );
  }

  private async replaceTaxiways(
    client: PoolClient,
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ) {
    if (airport.taxiways.length === 0) return;
    for (const batch of batches(airport.taxiways)) {
      await client.query(
        `INSERT INTO "AirportTaxiwayXPlane" (
         "importId", "airportIcao", "sequence", "name", "featureKind",
         "surfaceCode", "widthClass", "details", "geometry"
       )
       SELECT
         $1::uuid, $2, record."sequence", record."name", record."featureKind",
         record."surfaceCode", record."widthClass", record."details",
         CASE
           WHEN record."featureKind" = 'PAVEMENT' THEN
             ST_Multi(ST_CollectionExtract(ST_MakeValid(
               ST_RemoveRepeatedPoints(ST_SnapToGrid(
                 ST_SetSRID(ST_GeomFromGeoJSON(record."geometry"::text), 4326),
                 0.0000001
               ))
             ), 3))
           ELSE ST_RemoveRepeatedPoints(ST_SetSRID(
             ST_GeomFromGeoJSON(record."geometry"::text), 4326
           ))
         END
       FROM jsonb_to_recordset($3::jsonb) AS record(
         "sequence" integer, "name" text, "featureKind" text,
         "surfaceCode" integer, "widthClass" text, "details" jsonb, "geometry" jsonb
       )`,
        [run.id, airport.icao, JSON.stringify(batch)],
      );
    }
  }

  private async replaceAprons(
    client: PoolClient,
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ) {
    if (airport.aprons.length === 0) return;
    for (const batch of batches(airport.aprons)) {
      await client.query(
        `INSERT INTO "AirportApronXPlane" (
         "importId", "airportIcao", "sequence", "name", "surfaceCode", "details", "geometry"
       )
       SELECT
         $1::uuid, $2, record."sequence", record."name", record."surfaceCode", record."details",
         ST_Multi(ST_CollectionExtract(ST_MakeValid(
           ST_RemoveRepeatedPoints(ST_SnapToGrid(
             ST_SetSRID(ST_GeomFromGeoJSON(record."geometry"::text), 4326),
             0.0000001
           ))
         ), 3))
       FROM jsonb_to_recordset($3::jsonb) AS record(
         "sequence" integer, "name" text, "surfaceCode" integer,
         "details" jsonb, "geometry" jsonb
       )`,
        [run.id, airport.icao, JSON.stringify(batch)],
      );
    }
  }

  private async replaceGates(
    client: PoolClient,
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ) {
    if (airport.gates.length === 0) return;
    await client.query(
      `INSERT INTO "AirportGateXPlane" (
         "importId", "airportIcao", "sequence", "name", "headingDeg", "gateType",
         "aircraftTypes", "airlines", "details", "geometry"
       )
       SELECT
         $1::uuid, $2, record."sequence", record."name", record."headingDeg",
         record."gateType", record."aircraftTypes", record."airlines", record."details",
         ST_SetSRID(ST_MakePoint(
           (record."coordinate"->>0)::double precision,
           (record."coordinate"->>1)::double precision
         ), 4326)
       FROM jsonb_to_recordset($3::jsonb) AS record(
         "sequence" integer, "name" text, "headingDeg" double precision,
         "gateType" text, "aircraftTypes" text[], "airlines" text[],
         "details" jsonb, "coordinate" jsonb
       )`,
      [run.id, airport.icao, JSON.stringify(airport.gates)],
    );
  }

  async insertXPlaneAirport(
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout = '90s'");
      await client.query("SET LOCAL lock_timeout = '10s'");
      await client.query("SET LOCAL work_mem = '16MB'");
      await client.query(
        `INSERT INTO "AirportXPlane" (
           "importId", "icao", "aptIdentifier", "name", "facilityType", "elevationFt", "location"
         ) VALUES (
           $1::uuid, $2, $3, $4, $5, $6,
           CASE WHEN $7::double precision IS NULL OR $8::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($7, $8), 4326) END
         )
         ON CONFLICT ("importId", "icao") DO UPDATE SET
           "aptIdentifier" = EXCLUDED."aptIdentifier",
           "name" = EXCLUDED."name",
           "facilityType" = EXCLUDED."facilityType",
           "elevationFt" = EXCLUDED."elevationFt",
           "location" = EXCLUDED."location"`,
        [
          run.id,
          airport.icao,
          airport.aptIdentifier,
          airport.name,
          airport.facilityType,
          airport.elevationFt,
          airport.location?.[0] ?? null,
          airport.location?.[1] ?? null,
        ],
      );
      for (const table of [
        "AirportRunwayXPlane",
        "AirportTaxiwayXPlane",
        "AirportApronXPlane",
        "AirportGateXPlane",
      ]) {
        await client.query(
          `DELETE FROM "${table}" WHERE "importId" = $1::uuid AND "airportIcao" = $2`,
          [run.id, airport.icao],
        );
      }
      await this.replaceRunways(client, run, airport);
      await this.replaceTaxiways(client, run, airport);
      await this.replaceAprons(client, run, airport);
      await this.replaceGates(client, run, airport);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async activateImport(
    run: ImportRun,
    counts: ImportRecordCounts,
  ): Promise<void> {
    if ((counts.airports ?? 0) < 1) {
      throw new Error(
        `${run.source} import produced no airports; activation refused.`,
      );
    }
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE "AirportDataImport"
         SET "status" = 'COMPLETED', "recordCounts" = $2::jsonb,
             "completedAt" = CURRENT_TIMESTAMP, "error" = NULL
         WHERE "id" = $1::uuid AND "status" = 'RUNNING'`,
        [run.id, JSON.stringify(counts)],
      );
      await client.query(
        `INSERT INTO "AirportDataActiveImport" ("source", "importId", "activatedAt")
         VALUES ($1, $2::uuid, CURRENT_TIMESTAMP)
         ON CONFLICT ("source") DO UPDATE SET
           "importId" = EXCLUDED."importId", "activatedAt" = EXCLUDED."activatedAt"`,
        [run.source, run.id],
      );
      await client.query(
        `DELETE FROM "AirportDataPreviewImport"
         WHERE "source" = $1 AND "importId" = $2::uuid`,
        [run.source, run.id],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async failImport(run: ImportRun, error: unknown): Promise<void> {
    await this.pool.query(
      `UPDATE "AirportDataImport"
       SET "status" = 'FAILED', "completedAt" = CURRENT_TIMESTAMP, "error" = $2
       WHERE "id" = $1::uuid AND "status" = 'RUNNING'`,
      [run.id, errorMessage(error)],
    );
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
