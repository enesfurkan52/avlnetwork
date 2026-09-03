import { setTimeout as delay } from "node:timers/promises";

import type {
  AirportDataWriter,
  AirportDatasetImporter,
  ImportRun,
} from "./types";
import { parseXPlaneApt } from "./xplane-apt-parser";
import { extractAptDatFromZip } from "./zip";

const GATEWAY_ROOT = "https://gateway.x-plane.com";
const USER_AGENT = "AVL-Network-Airport-Importer/1.0";
const MAX_SCENERY_RESPONSE_BYTES = 96 * 1024 * 1024;
const WORKERS = 2;
const REQUEST_DELAY_MS = 200;
const ICAO_PATTERN = /^[A-Z0-9]{4}$/;

type GatewayAirport = Readonly<{
  AirportCode?: string;
  RecommendedSceneryId?: number | null;
}>;

async function fetchJson<T>(url: string, maximumBytes: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        redirect: "follow",
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok)
        throw new Error(`Gateway returned HTTP ${response.status}.`);
      const declaredLength = Number(
        response.headers.get("content-length") ?? 0,
      );
      if (declaredLength > maximumBytes) {
        throw new Error(`Gateway response exceeds ${maximumBytes} bytes.`);
      }
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > maximumBytes) {
        throw new Error(`Gateway response exceeds ${maximumBytes} bytes.`);
      }
      return JSON.parse(body.toString("utf8")) as T;
    } catch (error) {
      lastError = error;
      if (attempt < 4) await delay(750 * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}

async function* textLines(text: string): AsyncGenerator<string> {
  for (const line of text.split(/\r?\n/)) yield line;
}

export class XPlaneGatewayImporter implements AirportDatasetImporter {
  readonly source = "XPLANE_APT" as const;
  readonly sourceUri = `${GATEWAY_ROOT}/`;
  readonly formatVersion = "apt.dat-1200-gateway-v1";

  constructor(private readonly limit: number | null = null) {}

  async import(writer: AirportDataWriter, run: ImportRun) {
    const directory = await fetchJson<{
      airports: GatewayAirport[];
    }>(`${GATEWAY_ROOT}/apiv1/airports`, 64 * 1024 * 1024);
    const bySceneryId = new Map<number, string>();
    let skippedWithoutIcao = 0;
    for (const airport of directory.airports) {
      const icao = airport.AirportCode?.trim().toUpperCase() ?? "";
      const sceneryId = airport.RecommendedSceneryId;
      if (!sceneryId) continue;
      if (!ICAO_PATTERN.test(icao)) {
        skippedWithoutIcao += 1;
        continue;
      }
      bySceneryId.set(sceneryId, icao);
    }

    const completed = await writer.completedItems(run);
    const pendingEntries = [...bySceneryId.entries()].filter(
      ([sceneryId]) => !completed.has(String(sceneryId)),
    );
    const entries = this.limit
      ? pendingEntries.slice(0, this.limit)
      : pendingEntries;
    let cursor = 0;
    let airports = completed.size;
    let runways = 0;
    let taxiways = 0;
    let aprons = 0;
    let gates = 0;
    let failures = 0;

    const worker = async () => {
      while (cursor < entries.length) {
        const entry = entries[cursor++];
        if (!entry) break;
        const [sceneryId, expectedIcao] = entry;
        const itemKey = String(sceneryId);
        try {
          await delay(REQUEST_DELAY_MS);
          const response = await fetchJson<{
            scenery?: { masterZipBlob?: string };
          }>(
            `${GATEWAY_ROOT}/apiv1/scenery/${sceneryId}`,
            MAX_SCENERY_RESPONSE_BYTES,
          );
          const encoded = response.scenery?.masterZipBlob;
          if (!encoded) throw new Error("Gateway scenery has no master ZIP.");
          const aptData = extractAptDatFromZip(Buffer.from(encoded, "base64"));
          let foundExpectedAirport = false;
          for await (const airport of parseXPlaneApt(textLines(aptData))) {
            if (airport.icao !== expectedIcao) continue;
            await writer.insertXPlaneAirport(run, airport);
            foundExpectedAirport = true;
            airports += 1;
            runways += airport.runways.length;
            taxiways += airport.taxiways.length;
            aprons += airport.aprons.length;
            gates += airport.gates.length;
          }
          if (!foundExpectedAirport) {
            throw new Error(
              `Gateway pack does not contain expected ICAO ${expectedIcao}.`,
            );
          }
          await writer.completeItem(run, itemKey);
        } catch (error) {
          failures += 1;
          await writer.failItem(run, itemKey, error);
        }
        const processed = cursor + completed.size;
        if (processed % 100 === 0) {
          console.info("Gateway import progress", {
            processed,
            total: entries.length + completed.size,
            airports,
            failures,
          });
        }
      }
    };

    await Promise.all(Array.from({ length: WORKERS }, worker));
    const total = entries.length + completed.size;
    if (failures / Math.max(1, entries.length) > 0.02) {
      throw new Error(
        `Gateway import failure rate ${(failures / Math.max(1, entries.length)).toFixed(4)} exceeds 0.02.`,
      );
    }
    return {
      airports,
      runways,
      taxiways,
      aprons,
      gates,
      failures,
      skippedWithoutIcao,
      sceneryPackages: total,
    };
  }
}
