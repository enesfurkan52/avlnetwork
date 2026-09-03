export type AirportDataSource = "OURAIRPORTS" | "XPLANE_APT";

export type Coordinate = readonly [longitude: number, latitude: number];

export type ImportRecordCounts = Readonly<Record<string, number>>;

/**
 * Shared importer seam for future navigation datasets (waypoints, navaids,
 * airways and procedures). Dataset-specific writers keep their own atomic
 * activation rules while the orchestration contract remains unchanged.
 */
export interface DatasetImporter<
  TSource extends string,
  TWriter,
  TRun,
  TCounts extends Readonly<Record<string, number>>,
> {
  readonly source: TSource;
  readonly sourceUri: string;
  readonly formatVersion: string;
  import(writer: TWriter, run: TRun): Promise<TCounts>;
}

export interface ImportRun {
  readonly id: string;
  readonly source: AirportDataSource;
}

export type AirportDatasetImporter = DatasetImporter<
  AirportDataSource,
  AirportDataWriter,
  ImportRun,
  ImportRecordCounts
>;

export interface OurAirportsAirportRecord {
  readonly icao: string;
  readonly ourAirportsId: number;
  readonly iata: string | null;
  readonly name: string;
  readonly airportType: string | null;
  readonly municipality: string | null;
  readonly countryCode: string | null;
  readonly elevationFt: number | null;
  readonly longitude: number;
  readonly latitude: number;
}

export interface OurAirportsFrequencyRecord {
  readonly sourceId: number;
  readonly airportIcao: string;
  readonly type: string;
  readonly description: string | null;
  readonly frequencyMhz: number;
}

export interface XPlaneRunwayRecord {
  readonly sequence: number;
  readonly lowIdent: string;
  readonly highIdent: string;
  readonly widthM: number;
  readonly surfaceCode: number | null;
  readonly geometry: readonly [Coordinate, Coordinate];
  readonly details: Readonly<Record<string, unknown>>;
}

export interface XPlaneTaxiwayRecord {
  readonly sequence: number;
  readonly name: string | null;
  readonly featureKind: "PAVEMENT" | "ROUTE_EDGE";
  readonly surfaceCode: number | null;
  readonly widthClass: string | null;
  readonly geometry:
    | Readonly<{ type: "LineString"; coordinates: readonly Coordinate[] }>
    | Readonly<{
        type: "Polygon";
        coordinates: readonly (readonly Coordinate[])[];
      }>;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface XPlaneApronRecord {
  readonly sequence: number;
  readonly name: string | null;
  readonly surfaceCode: number | null;
  readonly geometry: Readonly<{
    type: "Polygon";
    coordinates: readonly (readonly Coordinate[])[];
  }>;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface XPlaneGateRecord {
  readonly sequence: number;
  readonly name: string;
  readonly headingDeg: number;
  readonly gateType: string;
  readonly aircraftTypes: readonly string[];
  readonly airlines: readonly string[];
  readonly coordinate: Coordinate;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface XPlaneAirportRecord {
  readonly icao: string;
  readonly aptIdentifier: string;
  readonly name: string;
  readonly facilityType: "LAND" | "SEAPLANE" | "HELIPORT";
  readonly elevationFt: number | null;
  readonly location: Coordinate | null;
  readonly runways: readonly XPlaneRunwayRecord[];
  readonly taxiways: readonly XPlaneTaxiwayRecord[];
  readonly aprons: readonly XPlaneApronRecord[];
  readonly gates: readonly XPlaneGateRecord[];
}

export interface AirportDataWriter {
  beginImport(
    source: AirportDataSource,
    sourceUri: string,
    formatVersion: string,
  ): Promise<ImportRun>;
  resumeImport(id: string, source: AirportDataSource): Promise<ImportRun>;
  completedItems(run: ImportRun): Promise<ReadonlySet<string>>;
  completeItem(run: ImportRun, itemKey: string): Promise<void>;
  failItem(run: ImportRun, itemKey: string, error: unknown): Promise<void>;
  summarizeImport(run: ImportRun): Promise<ImportRecordCounts>;
  insertOurAirports(
    run: ImportRun,
    records: readonly OurAirportsAirportRecord[],
  ): Promise<void>;
  insertOurAirportsFrequencies(
    run: ImportRun,
    records: readonly OurAirportsFrequencyRecord[],
  ): Promise<void>;
  insertXPlaneAirport(
    run: ImportRun,
    airport: XPlaneAirportRecord,
  ): Promise<void>;
  activateImport(run: ImportRun, counts: ImportRecordCounts): Promise<void>;
  failImport(run: ImportRun, error: unknown): Promise<void>;
  close(): Promise<void>;
}
