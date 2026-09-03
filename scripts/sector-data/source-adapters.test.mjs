import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  loadSimAwareSource,
  loadVatGlassesSource,
  loadVatSpySource,
} from "./source-adapters.mjs";

const roots = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true })),
  );
});

async function fixtureRoot() {
  const root = await mkdtemp(path.join(os.tmpdir(), "avl-sector-fixture-"));
  roots.push(root);
  return root;
}

const source = (id, priority) => ({
  id,
  name: id,
  priority,
  repository: `https://example.test/${id}`,
});

describe("sector source adapters", () => {
  it("parses VATSpy FIR and airport records", async () => {
    const root = await fixtureRoot();
    await writeFile(
      path.join(root, "Boundaries.geojson"),
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {
              id: "LTAA",
              region: "EMEA",
              label_lat: 39,
              label_lon: 33,
            },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [26, 36],
                  [45, 36],
                  [45, 42],
                  [26, 36],
                ],
              ],
            },
          },
        ],
      }),
    );
    await writeFile(
      path.join(root, "VATSpy.dat"),
      "[FIRs]\nLTAA|Ankara Control||LTAA\n[Airports]\nLTAC|Esenboga|40.12|32.99||LTAA|0\n",
    );
    const result = await loadVatSpySource(source("vatspy", 100), root);
    expect(result.entries[0]).toMatchObject({
      sourceId: "vatspy",
      facility: "FIR",
    });
    expect(result.airports[0]).toMatchObject({ icao: "LTAC" });
  });

  it("parses SimAware prefix and suffix boundaries", async () => {
    const root = await fixtureRoot();
    await mkdir(path.join(root, "Boundaries", "LTAC"), { recursive: true });
    await writeFile(
      path.join(root, "Boundaries", "LTAC", "LTAC.json"),
      JSON.stringify({
        type: "Feature",
        properties: {
          id: "LTAC",
          prefix: ["LTAC"],
          suffix: "APP",
          name: "Ankara Approach",
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [32, 39],
              [34, 39],
              [34, 41],
              [32, 39],
            ],
          ],
        },
      }),
    );
    const result = await loadSimAwareSource(source("simaware", 200), root);
    expect(result.entries[0]).toMatchObject({
      aliases: ["LTAC_APP"],
      facility: "APP",
      sourcePriority: 200,
    });
  });

  it("parses VATGlasses ownership and vertical volumes", async () => {
    const root = await fixtureRoot();
    await mkdir(path.join(root, "data"), { recursive: true });
    await writeFile(
      path.join(root, "data", "lt.json"),
      JSON.stringify({
        airspace: [
          {
            id: "ACC LOWER",
            owner: ["ANK1"],
            sectors: [
              {
                min: 0,
                max: 244,
                points: [
                  ["390000", "0300000"],
                  ["400000", "0310000"],
                  ["390000", "0320000"],
                ],
              },
            ],
          },
        ],
        groups: { ACC: { name: "Ankara ACC" } },
        positions: {
          ANK1: { type: "CTR", frequency: "132.600", pre: ["LTAA"] },
        },
        airports: {
          LTAC: {
            callsign: "Esenboga",
            coord: [40.12, 32.99],
            topdown: ["ANK1"],
          },
        },
      }),
    );
    const result = await loadVatGlassesSource(source("vatglasses", 300), root);
    expect(result.entries[0]).toMatchObject({
      aliases: expect.arrayContaining(["LTAA_CTR", "LTAC_CTR"]),
      frequencies: ["132.600"],
      verticalLimits: { minimumFlightLevel: 0, maximumFlightLevel: 244 },
    });
    expect(result.features[0].geometry.coordinates[0][0]).toEqual([30, 39]);
  });
});
