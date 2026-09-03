import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";

import type { RadarSectorFeature } from "../types/radar";
import {
  atcFacilityColors,
  atcLabelSourceId,
  atcLayerIds,
  atcSourceId,
  createAtcFacilityColorExpression,
  installAtcLayers,
  syncAtcSectors,
} from "./atc-layers";

class FakeMap {
  readonly layers = new Map<string, unknown>([["radar-trails", {}]]);
  readonly sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();
  addSource(id: string) {
    this.sources.set(id, { setData: vi.fn() });
  }
  getSource(id: string) {
    return this.sources.get(id);
  }
  addLayer(layer: { id: string }) {
    this.layers.set(layer.id, layer);
  }
  getLayer(id: string) {
    return this.layers.get(id);
  }
}

const sector: RadarSectorFeature = {
  type: "Feature",
  id: "LTAA_CTR",
  properties: {
    id: "LTAA_CTR",
    boundaryId: "vatglasses:ankara",
    name: "Ankara",
    callsign: "LTAA_CTR",
    frequency: "129.425",
    facility: "CTR",
    matchQuality: "exact",
    stale: false,
    label: "LTAA_CTR · 129.425",
    centroidLatitude: 39,
    centroidLongitude: 33,
    datasetVersion: "test",
    sourceId: "vatglasses",
    sourceName: "VATGlasses Data Project",
    sourceRepository: "https://github.com/lennycolton/vatglasses-data",
    verticalMinimum: 0,
    verticalMaximum: 245,
  },
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [32, 38],
        [34, 38],
        [34, 40],
        [32, 40],
        [32, 38],
      ],
    ],
  },
};

describe("MapLibre verified ATC layers", () => {
  it("uses the AVL facility palette for polygon fill and line layers", () => {
    expect(atcFacilityColors).toMatchObject({
      TWR: "#f87171",
      GND: "#4ade80",
      ATIS: "#315b8a",
      APP: "#fb923c",
      DEP: "#fb923c",
      FIR: "#60a5fa",
      ACC: "#38bdf8",
      CTR: "#818cf8",
    });
    const fake = new FakeMap();
    installAtcLayers(fake as unknown as MapLibreMap);
    const expression = createAtcFacilityColorExpression();
    expect(
      (fake.layers.get(atcLayerIds[0]) as { paint: Record<string, unknown> })
        .paint["fill-color"],
    ).toEqual(expression);
    expect(
      (fake.layers.get(atcLayerIds[1]) as { paint: Record<string, unknown> })
        .paint["line-color"],
    ).toEqual(expression);
  });

  it("installs two batched sources and three layers idempotently", () => {
    const fake = new FakeMap();
    const map = fake as unknown as MapLibreMap;
    installAtcLayers(map);
    installAtcLayers(map);
    expect(fake.sources.has(atcSourceId)).toBe(true);
    expect(fake.sources.has(atcLabelSourceId)).toBe(true);
    expect(atcLayerIds.every((id) => fake.layers.has(id))).toBe(true);
    expect(fake.sources.size).toBe(2);
    expect(fake.layers.size).toBe(atcLayerIds.length + 1);
  });

  it("publishes exactly one centroid label point for each active sector", () => {
    const fake = new FakeMap();
    const map = fake as unknown as MapLibreMap;
    installAtcLayers(map);
    syncAtcSectors(map, [sector], true);

    const polygonData =
      fake.sources.get(atcSourceId)?.setData.mock.calls[0]?.[0];
    const labelData =
      fake.sources.get(atcLabelSourceId)?.setData.mock.calls[0]?.[0];
    expect(polygonData).toMatchObject({ features: [{ id: "LTAA_CTR" }] });
    expect(labelData).toMatchObject({
      features: [
        {
          id: "LTAA_CTR",
          geometry: { type: "Point", coordinates: [33, 39] },
        },
      ],
    });
    expect(labelData.features).toHaveLength(1);
  });
});
