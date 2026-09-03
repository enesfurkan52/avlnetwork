import { isIcao } from "../../src/lib/icao";
import { csvRecord, parseCsvLine } from "./csv";
import { remoteTextLines } from "./remote-text";
import type {
  AirportDataWriter,
  AirportDatasetImporter,
  ImportRun,
  OurAirportsAirportRecord,
  OurAirportsFrequencyRecord,
} from "./types";

const DEFAULT_AIRPORTS_URI =
  "https://davidmegginson.github.io/ourairports-data/airports.csv";
const DEFAULT_FREQUENCIES_URI =
  "https://davidmegginson.github.io/ourairports-data/airport-frequencies.csv";
const BATCH_SIZE = 1_000;

function optional(value: string): string | null {
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function numberOrNull(value: string): number | null {
  const normalized = value.trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function icaoForAirport(
  record: Readonly<Record<string, string>>,
): string | null {
  const gpsCode = record.gps_code?.trim().toUpperCase() ?? "";
  if (isIcao(gpsCode)) return gpsCode;
  const ident = record.ident?.trim().toUpperCase() ?? "";
  return isIcao(ident) ? ident : null;
}

async function flushAirports(
  writer: AirportDataWriter,
  run: ImportRun,
  batch: OurAirportsAirportRecord[],
) {
  if (batch.length === 0) return;
  const uniqueRecords = [
    ...new Map(batch.map((record) => [record.icao, record])).values(),
  ];
  await writer.insertOurAirports(run, uniqueRecords);
  batch.length = 0;
}

async function flushFrequencies(
  writer: AirportDataWriter,
  run: ImportRun,
  batch: OurAirportsFrequencyRecord[],
) {
  if (batch.length === 0) return;
  await writer.insertOurAirportsFrequencies(run, batch);
  batch.length = 0;
}

export class OurAirportsImporter implements AirportDatasetImporter {
  readonly source = "OURAIRPORTS" as const;
  readonly formatVersion = "ourairports-csv-v1";
  readonly sourceUri: string;

  constructor(
    private readonly airportsUri = DEFAULT_AIRPORTS_URI,
    private readonly frequenciesUri = DEFAULT_FREQUENCIES_URI,
  ) {
    this.sourceUri = `${airportsUri};${frequenciesUri}`;
  }

  async import(writer: AirportDataWriter, run: ImportRun) {
    const sourceIdToIcao = new Map<number, string>();
    const airportBatch: OurAirportsAirportRecord[] = [];
    const importedIcaos = new Set<string>();
    let frequencyCount = 0;

    let headers: string[] | null = null;
    for await (const line of remoteTextLines(this.airportsUri)) {
      if (!headers) {
        headers = parseCsvLine(line);
        continue;
      }
      if (!line.trim()) continue;
      const source = csvRecord(headers, parseCsvLine(line));
      const icao = icaoForAirport(source);
      const sourceId = Number(source.id);
      const latitude = Number(source.latitude_deg);
      const longitude = Number(source.longitude_deg);
      if (
        !icao ||
        !Number.isSafeInteger(sourceId) ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !source.name?.trim()
      ) {
        continue;
      }
      sourceIdToIcao.set(sourceId, icao);
      airportBatch.push({
        icao,
        ourAirportsId: sourceId,
        iata: optional(source.iata_code ?? "")?.toUpperCase() ?? null,
        name: source.name.trim(),
        airportType: optional(source.type ?? ""),
        municipality: optional(source.municipality ?? ""),
        countryCode: optional(source.iso_country ?? "")?.toUpperCase() ?? null,
        elevationFt: numberOrNull(source.elevation_ft ?? ""),
        longitude,
        latitude,
      });
      importedIcaos.add(icao);
      if (airportBatch.length >= BATCH_SIZE) {
        await flushAirports(writer, run, airportBatch);
      }
    }
    await flushAirports(writer, run, airportBatch);

    headers = null;
    const frequencyBatch: OurAirportsFrequencyRecord[] = [];
    for await (const line of remoteTextLines(this.frequenciesUri)) {
      if (!headers) {
        headers = parseCsvLine(line);
        continue;
      }
      if (!line.trim()) continue;
      const source = csvRecord(headers, parseCsvLine(line));
      const sourceId = Number(source.id);
      const airportRef = Number(source.airport_ref);
      const frequencyMhz = Number(source.frequency_mhz);
      const airportIcao = sourceIdToIcao.get(airportRef);
      if (
        !airportIcao ||
        !Number.isSafeInteger(sourceId) ||
        !Number.isFinite(frequencyMhz) ||
        !source.type?.trim()
      ) {
        continue;
      }
      frequencyBatch.push({
        sourceId,
        airportIcao,
        type: source.type.trim().toUpperCase(),
        description: optional(source.description ?? ""),
        frequencyMhz,
      });
      frequencyCount += 1;
      if (frequencyBatch.length >= BATCH_SIZE) {
        await flushFrequencies(writer, run, frequencyBatch);
      }
    }
    await flushFrequencies(writer, run, frequencyBatch);

    return { airports: importedIcaos.size, frequencies: frequencyCount };
  }
}
