import { describe, expect, it } from "vitest";

import type {
  RadarAtcFacility,
  RadarController,
  RadarSectorGeometryFeature,
  RadarSectorIndex,
  RadarSectorIndexEntry,
} from "../types/radar";
import {
  buildActiveSectorFeatures,
  matchControllerSectors,
} from "./match-controller-sectors";

const controller: RadarController = {
  callsign: "LTAA_CTR",
  frequency: "129.425",
  facility: "CTR",
  visualRange: 100,
  lastUpdated: "2026-07-18T00:00:00Z",
  logonTime: "2026-07-18T00:00:00Z",
};

function makeEntry(
  overrides: Partial<RadarSectorIndexEntry> = {},
): RadarSectorIndexEntry {
  return {
    id: "vatspy:LTAA",
    boundaryId: "vatspy:LTAA",
    name: "Ankara FIR",
    facility: "FIR",
    aliases: ["LTAA_CTR"],
    prefixes: ["LTAA"],
    suffixes: ["CTR"],
    frequencies: [],
    parentId: "",
    chunkId: "vatspy:EMEA",
    labelLatitude: 39,
    labelLongitude: 33,
    sourceId: "vatspy",
    sourcePriority: 100,
    verticalLimits: null,
    geometryRefs: [],
    ownershipRules: [],
    provenance: {
      sourceId: "vatspy",
      sourceName: "VATSpy Data Project",
      repository: "https://github.com/vatsimnetwork/vatspy-data-project",
      modified: true,
    },
    ...overrides,
  };
}

function makeIndex(
  entries: readonly RadarSectorIndexEntry[],
): RadarSectorIndex {
  return {
    schemaVersion: 2,
    datasetVersion: "test",
    entries,
    airportParents: { LTFM: "vatspy:LTAA" },
  };
}

function makeGeometry(
  boundaryId: string,
  coordinates: number[][][],
  sourceId = "vatglasses",
): RadarSectorGeometryFeature {
  return {
    type: "Feature",
    properties: {
      boundaryId,
      region: "EMEA",
      division: "Europe",
      labelLatitude: 1,
      labelLongitude: 1,
      oceanic: false,
      sourceId,
      sourcePriority: sourceId === "vatglasses" ? 300 : 100,
      verticalMinimum: 0,
      verticalMaximum: 245,
    },
    geometry: { type: "Polygon", coordinates },
  };
}

function rectangle(west: number, south: number, east: number, north: number) {
  return [
    [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      [west, south],
    ],
  ];
}

describe("verified active ATC sector matching", () => {
  it("renders no parent or circle fallback when verified geometry is unmatched", () => {
    const index = makeIndex([makeEntry()]);
    for (const facility of [
      "TWR",
      "APP",
      "DEP",
      "CTR",
      "GND",
      "ATIS",
    ] satisfies RadarAtcFacility[]) {
      expect(
        matchControllerSectors(
          {
            ...controller,
            callsign: `LTFM_${facility}`,
            facility,
            frequency: "118.100",
          },
          index,
        ),
      ).toEqual([]);
    }
  });

  it("does not treat a coincidental frequency as verified ownership", () => {
    const unrelated = makeEntry({
      aliases: [],
      prefixes: [],
      facility: "CTR",
      frequencies: ["129.425"],
      ownershipRules: [{ positionId: "ANK", profiles: ["default"] }],
      sourceId: "vatglasses",
      sourcePriority: 300,
    });
    expect(
      matchControllerSectors(
        { ...controller, callsign: "EDXX_CTR" },
        makeIndex([unrelated]),
      ),
    ).toEqual([]);
  });

  it("selects one match from the highest-priority verified dataset", () => {
    const vatspy = makeEntry();
    const simAware = makeEntry({
      id: "simaware:LTAA",
      boundaryId: "simaware:LTAA",
      aliases: [],
      facility: "CTR",
      sourceId: "simaware",
      sourcePriority: 200,
      provenance: {
        sourceId: "simaware",
        sourceName: "SimAware TRACON Project",
        repository: "https://github.com/vatsimnetwork/simaware-tracon-project",
        modified: true,
      },
    });
    const vatGlasses = makeEntry({
      id: "vatglasses:LTAA",
      boundaryId: "vatglasses:LTAA",
      aliases: [],
      facility: "CTR",
      sourceId: "vatglasses",
      sourcePriority: 300,
      provenance: {
        sourceId: "vatglasses",
        sourceName: "VATGlasses Data Project",
        repository: "https://github.com/lennycolton/vatglasses-data",
        modified: true,
      },
    });
    expect(
      matchControllerSectors(
        controller,
        makeIndex([vatspy, simAware, vatGlasses]),
      ),
    ).toMatchObject([{ quality: "prefix", entry: { sourceId: "vatglasses" } }]);
  });

  it("uses match specificity and stable entry IDs as deterministic tie-breakers", () => {
    const prefix = makeEntry({
      id: "z-prefix",
      aliases: [],
      facility: "CTR",
      sourcePriority: 300,
    });
    const exactB = makeEntry({
      id: "b-exact",
      facility: "CTR",
      sourcePriority: 300,
    });
    const exactA = makeEntry({
      id: "a-exact",
      facility: "CTR",
      sourcePriority: 300,
    });
    expect(
      matchControllerSectors(controller, makeIndex([prefix, exactB, exactA])),
    ).toMatchObject([{ quality: "exact", entry: { id: "a-exact" } }]);
  });

  it("deduplicates and dissolves verified components into one footprint", () => {
    const entry = makeEntry({
      id: "vatglasses:ANK",
      boundaryId: "vatglasses:A",
      facility: "CTR",
      sourceId: "vatglasses",
      sourcePriority: 300,
      verticalLimits: { minimumFlightLevel: 0, maximumFlightLevel: 245 },
      geometryRefs: [
        {
          boundaryId: "vatglasses:A",
          verticalLimits: { minimumFlightLevel: 0, maximumFlightLevel: 245 },
        },
        {
          boundaryId: "vatglasses:B",
          verticalLimits: { minimumFlightLevel: 0, maximumFlightLevel: 245 },
        },
        {
          boundaryId: "vatglasses:B-duplicate",
          verticalLimits: { minimumFlightLevel: 0, maximumFlightLevel: 245 },
        },
      ],
      provenance: {
        sourceId: "vatglasses",
        sourceName: "VATGlasses Data Project",
        repository: "https://github.com/lennycolton/vatglasses-data",
        modified: true,
      },
    });
    const match = { controller, entry, quality: "exact" as const };
    const features = buildActiveSectorFeatures(
      [match],
      new Map([
        ["vatglasses:A", makeGeometry("vatglasses:A", rectangle(0, 0, 2, 2))],
        ["vatglasses:B", makeGeometry("vatglasses:B", rectangle(1, 0, 3, 2))],
        [
          "vatglasses:B-duplicate",
          makeGeometry("vatglasses:B-duplicate", rectangle(1, 0, 3, 2)),
        ],
      ]),
      "test",
      false,
    );
    expect(features).toHaveLength(1);
    expect(features[0]).toMatchObject({
      properties: {
        callsign: "LTAA_CTR",
        sourceId: "vatglasses",
        centroidLongitude: 1.5,
        centroidLatitude: 1,
      },
      geometry: { type: "Polygon" },
    });
    expect(JSON.stringify(features[0])).not.toContain("approximate");
  });

  it("omits malformed verified geometry instead of approximating it", () => {
    const entry = makeEntry({
      boundaryId: "vatspy:broken",
      geometryRefs: [],
    });
    const malformed = makeGeometry(
      "vatspy:broken",
      [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
        ],
      ],
      "vatspy",
    );
    expect(
      buildActiveSectorFeatures(
        [{ controller, entry, quality: "exact" }],
        new Map([[entry.boundaryId, malformed]]),
        "test",
        false,
      ),
    ).toEqual([]);
  });

  it("calculates an antimeridian-safe area centroid", () => {
    const entry = makeEntry({
      boundaryId: "vatspy:dateline",
      geometryRefs: [],
    });
    const geometry = makeGeometry(
      entry.boundaryId,
      rectangle(179, 0, 181, 2),
      "vatspy",
    );
    const feature = buildActiveSectorFeatures(
      [{ controller, entry, quality: "exact" }],
      new Map([[entry.boundaryId, geometry]]),
      "test",
      false,
    )[0];
    expect(feature?.properties.centroidLongitude).toBe(-180);
    expect(feature?.properties.centroidLatitude).toBe(1);
  });
});
