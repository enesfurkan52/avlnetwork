import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
} from "geojson";

export type AirportSurfaceMapBounds = Readonly<{
  west: number;
  south: number;
  east: number;
  north: number;
}>;

type GeometryRow = Readonly<{
  geometry: Geometry;
}>;

type AirportRow = GeometryRow &
  Readonly<{
    icao: string;
    name: string;
    elevationFt: number | null;
    dataStatus: "ACTIVE" | "PREVIEW";
  }>;

type RunwayRow = GeometryRow &
  Readonly<{
    airportIcao: string;
    sequence: number;
    lowIdent: string;
    highIdent: string;
    widthM: number;
    surfaceCode: number | null;
  }>;

type TaxiwayRow = GeometryRow &
  Readonly<{
    airportIcao: string;
    sequence: number;
    name: string | null;
    featureKind: string;
    surfaceCode: number | null;
    widthClass: string | null;
  }>;

type ApronRow = GeometryRow &
  Readonly<{
    airportIcao: string;
    sequence: number;
    name: string | null;
    surfaceCode: number | null;
  }>;

type GateRow = GeometryRow &
  Readonly<{
    airportIcao: string;
    sequence: number;
    name: string;
    headingDeg: number;
    gateType: string;
  }>;

type BoundedItems<T> = Readonly<{
  items: readonly T[];
  truncated: boolean;
}>;

export type AirportSurfaceViewportResponse = Readonly<{
  airports: BoundedItems<AirportRow>;
  runways: BoundedItems<RunwayRow>;
  taxiways: BoundedItems<TaxiwayRow>;
  aprons: BoundedItems<ApronRow>;
  gates: BoundedItems<GateRow>;
}>;

export type AirportSurfaceCollections = Readonly<{
  airports: FeatureCollection<Geometry>;
  runways: FeatureCollection<Geometry>;
  taxiways: FeatureCollection<Geometry>;
  aprons: FeatureCollection<Geometry>;
  gates: FeatureCollection<Geometry>;
  truncated: boolean;
}>;

function collection(
  rows: readonly GeometryRow[],
  properties: (row: GeometryRow) => GeoJsonProperties,
): FeatureCollection<Geometry> {
  return {
    type: "FeatureCollection",
    features: rows.map((row): Feature<Geometry> => ({
      type: "Feature",
      properties: properties(row),
      geometry: row.geometry,
    })),
  };
}

export function emptyAirportSurfaceCollections(): AirportSurfaceCollections {
  const empty = (): FeatureCollection<Geometry> => ({
    type: "FeatureCollection",
    features: [],
  });
  return {
    airports: empty(),
    runways: empty(),
    taxiways: empty(),
    aprons: empty(),
    gates: empty(),
    truncated: false,
  };
}

export function toAirportSurfaceCollections(
  response: AirportSurfaceViewportResponse,
): AirportSurfaceCollections {
  return {
    airports: collection(response.airports.items, (value) => {
      const row = value as AirportRow;
      return {
        icao: row.icao,
        name: row.name,
        elevationFt: row.elevationFt,
        dataStatus: row.dataStatus,
      };
    }),
    runways: collection(response.runways.items, (value) => {
      const row = value as RunwayRow;
      return {
        airportIcao: row.airportIcao,
        sequence: row.sequence,
        lowIdent: row.lowIdent,
        highIdent: row.highIdent,
        widthM: row.widthM,
        surfaceCode: row.surfaceCode,
      };
    }),
    taxiways: collection(response.taxiways.items, (value) => {
      const row = value as TaxiwayRow;
      return {
        airportIcao: row.airportIcao,
        sequence: row.sequence,
        name: row.name,
        featureKind: row.featureKind,
        surfaceCode: row.surfaceCode,
        widthClass: row.widthClass,
      };
    }),
    aprons: collection(response.aprons.items, (value) => {
      const row = value as ApronRow;
      return {
        airportIcao: row.airportIcao,
        sequence: row.sequence,
        name: row.name,
        surfaceCode: row.surfaceCode,
      };
    }),
    gates: collection(response.gates.items, (value) => {
      const row = value as GateRow;
      return {
        airportIcao: row.airportIcao,
        sequence: row.sequence,
        name: row.name,
        headingDeg: row.headingDeg,
        gateType: row.gateType,
      };
    }),
    truncated: [
      response.airports,
      response.runways,
      response.taxiways,
      response.aprons,
      response.gates,
    ].some((group) => group.truncated),
  };
}

export async function fetchAirportSurfaceViewport(
  bounds: AirportSurfaceMapBounds,
  zoom: number,
  signal: AbortSignal,
): Promise<AirportSurfaceCollections> {
  const query = new URLSearchParams({
    bbox: [bounds.west, bounds.south, bounds.east, bounds.north]
      .map((value) => value.toFixed(6))
      .join(","),
    zoom: zoom.toFixed(2),
  });
  const response = await fetch(`/api/airports/surfaces?${query}`, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(
      `Airport surface request failed with HTTP ${response.status}.`,
    );
  }
  return toAirportSurfaceCollections(
    (await response.json()) as AirportSurfaceViewportResponse,
  );
}
