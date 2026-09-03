import { remoteTextLines } from "./remote-text";
import type {
  AirportDataWriter,
  AirportDatasetImporter,
  ImportRun,
} from "./types";
import { parseXPlaneApt } from "./xplane-apt-parser";

export class XPlaneAptImporter implements AirportDatasetImporter {
  readonly source = "XPLANE_APT" as const;
  readonly formatVersion = "apt.dat-1200";

  constructor(readonly sourceUri: string) {}

  async import(writer: AirportDataWriter, run: ImportRun) {
    let airports = 0;
    let runways = 0;
    let taxiways = 0;
    let aprons = 0;
    let gates = 0;
    for await (const airport of parseXPlaneApt(
      remoteTextLines(this.sourceUri),
    )) {
      await writer.insertXPlaneAirport(run, airport);
      airports += 1;
      runways += airport.runways.length;
      taxiways += airport.taxiways.length;
      aprons += airport.aprons.length;
      gates += airport.gates.length;
    }
    return { airports, runways, taxiways, aprons, gates };
  }
}
