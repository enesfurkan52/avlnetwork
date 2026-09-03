import "server-only";

import { Prisma } from "@/generated/prisma/client";

import { getDatabase } from "../db";
import { HttpProblem } from "../http";
import type { AirportMapBounds } from "./bounds";
import { normalizeIcao } from "./icao";

type GeoJsonGeometry = Readonly<{
  type: string;
  coordinates: unknown;
}>;

type AirportRow = Readonly<{
  icao: string;
  iata: string | null;
  name: string;
  elevationFt: number | null;
  airportType: string | null;
  municipality: string | null;
  countryCode: string | null;
  aptIdentifier: string | null;
  hasOurAirportsData: boolean;
  hasXPlaneData: boolean;
  ourAirportsDataStatus: "ACTIVE" | "PREVIEW" | null;
  xPlaneDataStatus: "ACTIVE" | "PREVIEW" | null;
  location: GeoJsonGeometry | null;
}>;

type FrequencyRow = Readonly<{
  id: string;
  type: string;
  description: string | null;
  frequencyMhz: number;
}>;

type RunwayRow = Readonly<{
  sequence: number;
  lowIdent: string;
  highIdent: string;
  widthM: number;
  surfaceCode: number | null;
  details: Readonly<Record<string, unknown>>;
  geometry: GeoJsonGeometry;
}>;

type TaxiwayRow = Readonly<{
  sequence: number;
  name: string | null;
  featureKind: string;
  surfaceCode: number | null;
  widthClass: string | null;
  details: Readonly<Record<string, unknown>>;
  geometry: GeoJsonGeometry;
}>;

type ApronRow = Readonly<{
  sequence: number;
  name: string | null;
  surfaceCode: number | null;
  details: Readonly<Record<string, unknown>>;
  geometry: GeoJsonGeometry;
}>;

type GateRow = Readonly<{
  sequence: number;
  name: string;
  headingDeg: number;
  gateType: string;
  aircraftTypes: string[];
  airlines: string[];
  details: Readonly<Record<string, unknown>>;
  geometry: GeoJsonGeometry;
}>;

type ViewportAirportRow = Readonly<{
  icao: string;
  name: string;
  elevationFt: number | null;
  dataStatus: "ACTIVE" | "PREVIEW";
  geometry: GeoJsonGeometry;
}>;

type ViewportRunwayRow = RunwayRow & Readonly<{ airportIcao: string }>;
type ViewportTaxiwayRow = TaxiwayRow & Readonly<{ airportIcao: string }>;
type ViewportApronRow = ApronRow & Readonly<{ airportIcao: string }>;
type ViewportGateRow = GateRow & Readonly<{ airportIcao: string }>;

const viewportLimits = {
  airports: 250,
  runways: 2_000,
  taxiways: 5_000,
  aprons: 2_500,
  gates: 5_000,
} as const;

function boundedResult<T>(items: readonly T[], limit: number) {
  return {
    items: items.slice(0, limit),
    truncated: items.length > limit,
  };
}

async function requireAirport(icaoInput: string): Promise<AirportRow> {
  const icao = normalizeIcao(icaoInput);
  const rows = await getDatabase().$queryRaw<AirportRow[]>(Prisma.sql`
    SELECT
      airport."icao",
      airport."iata",
      airport."name",
      airport."elevationFt",
      airport."airportType",
      airport."municipality",
      airport."countryCode",
      airport."aptIdentifier",
      airport."hasOurAirportsData",
      airport."hasXPlaneData",
      airport."ourAirportsDataStatus",
      airport."xPlaneDataStatus",
      CASE
        WHEN airport."location" IS NULL THEN NULL
        ELSE ST_AsGeoJSON(airport."location", 7)::jsonb
      END AS "location"
    FROM "AirportCurrent" airport
    WHERE airport."icao" = ${icao}
    LIMIT 1
  `);
  const airport = rows[0];
  if (!airport) {
    throw new HttpProblem(
      404,
      "Airport not found",
      `No active airport record exists for ${icao}.`,
    );
  }
  return airport;
}

export async function getAirport(icaoInput: string) {
  const airport = await requireAirport(icaoInput);
  const frequencies = await getDatabase().$queryRaw<FrequencyRow[]>(Prisma.sql`
    SELECT
      frequency."sourceId"::text AS "id",
      frequency."type",
      frequency."description",
      frequency."frequencyMhz"::double precision AS "frequencyMhz"
    FROM "AirportFrequencyOurAirports" frequency
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'OURAIRPORTS'
     AND readable."importId" = frequency."importId"
    WHERE frequency."airportIcao" = ${airport.icao}
    ORDER BY frequency."type", frequency."frequencyMhz"
  `);
  return { ...airport, frequencies };
}

export async function getAirportRunways(icaoInput: string) {
  const airport = await requireAirport(icaoInput);
  const items = await getDatabase().$queryRaw<RunwayRow[]>(Prisma.sql`
    SELECT
      runway."sequence",
      runway."lowIdent",
      runway."highIdent",
      runway."widthM",
      runway."surfaceCode",
      runway."details",
      ST_AsGeoJSON(runway."geometry", 7)::jsonb AS "geometry"
    FROM "AirportRunwayXPlane" runway
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'XPLANE_APT'
     AND readable."importId" = runway."importId"
    WHERE runway."airportIcao" = ${airport.icao}
    ORDER BY runway."sequence"
  `);
  return { icao: airport.icao, items };
}

export async function getAirportTaxiways(icaoInput: string) {
  const airport = await requireAirport(icaoInput);
  const items = await getDatabase().$queryRaw<TaxiwayRow[]>(Prisma.sql`
    SELECT
      taxiway."sequence",
      taxiway."name",
      taxiway."featureKind",
      taxiway."surfaceCode",
      taxiway."widthClass",
      taxiway."details",
      ST_AsGeoJSON(taxiway."geometry", 7)::jsonb AS "geometry"
    FROM "AirportTaxiwayXPlane" taxiway
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'XPLANE_APT'
     AND readable."importId" = taxiway."importId"
    WHERE taxiway."airportIcao" = ${airport.icao}
    ORDER BY taxiway."sequence"
  `);
  return { icao: airport.icao, items };
}

export async function getAirportAprons(icaoInput: string) {
  const airport = await requireAirport(icaoInput);
  const items = await getDatabase().$queryRaw<ApronRow[]>(Prisma.sql`
    SELECT
      apron."sequence",
      apron."name",
      apron."surfaceCode",
      apron."details",
      ST_AsGeoJSON(apron."geometry", 7)::jsonb AS "geometry"
    FROM "AirportApronXPlane" apron
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'XPLANE_APT'
     AND readable."importId" = apron."importId"
    WHERE apron."airportIcao" = ${airport.icao}
    ORDER BY apron."sequence"
  `);
  return { icao: airport.icao, items };
}

export async function getAirportGates(icaoInput: string) {
  const airport = await requireAirport(icaoInput);
  const items = await getDatabase().$queryRaw<GateRow[]>(Prisma.sql`
    SELECT
      gate."sequence",
      gate."name",
      gate."headingDeg",
      gate."gateType",
      gate."aircraftTypes",
      gate."airlines",
      gate."details",
      ST_AsGeoJSON(gate."geometry", 7)::jsonb AS "geometry"
    FROM "AirportGateXPlane" gate
    JOIN "AirportDataReadableImport" readable
      ON readable."source" = 'XPLANE_APT'
     AND readable."importId" = gate."importId"
    WHERE gate."airportIcao" = ${airport.icao}
    ORDER BY gate."sequence"
  `);
  return { icao: airport.icao, items };
}

export async function getAirportSurfacesInBounds(
  bounds: AirportMapBounds,
  zoom: number,
) {
  const simplificationTolerance =
    zoom >= 15 ? 0.0000005 : zoom >= 13 ? 0.000002 : 0.00001;
  const envelope = Prisma.sql`ST_MakeEnvelope(
    ${bounds.west}, ${bounds.south}, ${bounds.east}, ${bounds.north}, 4326
  )`;
  const database = getDatabase();
  const [airports, runways, taxiways, aprons, gates] = await Promise.all([
    database.$queryRaw<ViewportAirportRow[]>(Prisma.sql`
      SELECT
        airport."icao",
        airport."name",
        airport."elevationFt",
        airport."xPlaneDataStatus" AS "dataStatus",
        ST_AsGeoJSON(airport."location", 7)::jsonb AS "geometry"
      FROM "AirportCurrent" airport
      WHERE airport."hasXPlaneData" = TRUE
        AND airport."location" IS NOT NULL
        AND airport."location" && ${envelope}
      ORDER BY airport."icao"
      LIMIT ${viewportLimits.airports + 1}
    `),
    database.$queryRaw<ViewportRunwayRow[]>(Prisma.sql`
      SELECT
        runway."airportIcao",
        runway."sequence",
        runway."lowIdent",
        runway."highIdent",
        runway."widthM",
        runway."surfaceCode",
        runway."details",
        ST_AsGeoJSON(runway."geometry", 7)::jsonb AS "geometry"
      FROM "AirportRunwayXPlane" runway
      JOIN "AirportDataReadableImport" readable
        ON readable."source" = 'XPLANE_APT'
       AND readable."importId" = runway."importId"
      WHERE runway."geometry" && ${envelope}
      ORDER BY runway."airportIcao", runway."sequence"
      LIMIT ${viewportLimits.runways + 1}
    `),
    database.$queryRaw<ViewportTaxiwayRow[]>(Prisma.sql`
      SELECT
        taxiway."airportIcao",
        taxiway."sequence",
        taxiway."name",
        taxiway."featureKind",
        taxiway."surfaceCode",
        taxiway."widthClass",
        taxiway."details",
        ST_AsGeoJSON(
          ST_SimplifyPreserveTopology(taxiway."geometry", ${simplificationTolerance}),
          7
        )::jsonb AS "geometry"
      FROM "AirportTaxiwayXPlane" taxiway
      JOIN "AirportDataReadableImport" readable
        ON readable."source" = 'XPLANE_APT'
       AND readable."importId" = taxiway."importId"
      WHERE taxiway."geometry" && ${envelope}
      ORDER BY taxiway."airportIcao", taxiway."sequence"
      LIMIT ${viewportLimits.taxiways + 1}
    `),
    database.$queryRaw<ViewportApronRow[]>(Prisma.sql`
      SELECT
        apron."airportIcao",
        apron."sequence",
        apron."name",
        apron."surfaceCode",
        apron."details",
        ST_AsGeoJSON(
          ST_SimplifyPreserveTopology(apron."geometry", ${simplificationTolerance}),
          7
        )::jsonb AS "geometry"
      FROM "AirportApronXPlane" apron
      JOIN "AirportDataReadableImport" readable
        ON readable."source" = 'XPLANE_APT'
       AND readable."importId" = apron."importId"
      WHERE apron."geometry" && ${envelope}
      ORDER BY apron."airportIcao", apron."sequence"
      LIMIT ${viewportLimits.aprons + 1}
    `),
    database.$queryRaw<ViewportGateRow[]>(Prisma.sql`
      SELECT
        gate."airportIcao",
        gate."sequence",
        gate."name",
        gate."headingDeg",
        gate."gateType",
        gate."aircraftTypes",
        gate."airlines",
        gate."details",
        ST_AsGeoJSON(gate."geometry", 7)::jsonb AS "geometry"
      FROM "AirportGateXPlane" gate
      JOIN "AirportDataReadableImport" readable
        ON readable."source" = 'XPLANE_APT'
       AND readable."importId" = gate."importId"
      WHERE gate."geometry" && ${envelope}
      ORDER BY gate."airportIcao", gate."sequence"
      LIMIT ${viewportLimits.gates + 1}
    `),
  ]);

  return {
    bounds,
    zoom,
    airports: boundedResult(airports, viewportLimits.airports),
    runways: boundedResult(runways, viewportLimits.runways),
    taxiways: boundedResult(taxiways, viewportLimits.taxiways),
    aprons: boundedResult(aprons, viewportLimits.aprons),
    gates: boundedResult(gates, viewportLimits.gates),
  };
}
