import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";

import { defaultRadarSettings } from "../config/radar-config";
import type { RadarNavigationData } from "../types/radar";
import {
  installNavigationLayers,
  navigationAirportSourceId,
  navigationFirSourceId,
  navigationLayerIds,
  syncNavigationLayers,
} from "./navigation-layers";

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

const navigation: RadarNavigationData = {
  schemaVersion: 2,
  datasetVersion: "test",
  firBoundaries: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { id: "LTAA", name: "Ankara", sourceId: "vatspy" },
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
  },
  airports: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          icao: "LTAC",
          name: "Esenboga",
          sourceIds: "vatspy,vatglasses",
        },
        geometry: { type: "Point", coordinates: [32.99, 40.12] },
      },
    ],
  },
};

describe("MapLibre navigation layers", () => {
  it("installs two batched sources and five layers idempotently", () => {
    const fake = new FakeMap();
    const map = fake as unknown as MapLibreMap;
    installNavigationLayers(map);
    installNavigationLayers(map);
    expect(fake.sources.size).toBe(2);
    expect(navigationLayerIds.every((id) => fake.layers.has(id))).toBe(true);
  });

  it("only sends FIR and airport features when their settings are enabled", () => {
    const fake = new FakeMap();
    const map = fake as unknown as MapLibreMap;
    installNavigationLayers(map);
    syncNavigationLayers(map, navigation, {
      ...defaultRadarSettings,
      showFirBoundaries: true,
      showAirportMarkers: false,
    });
    const fir = fake.getSource(
      navigationFirSourceId,
    ) as unknown as GeoJSONSource;
    const airports = fake.getSource(
      navigationAirportSourceId,
    ) as unknown as GeoJSONSource;
    expect(fir.setData).toHaveBeenLastCalledWith(navigation.firBoundaries);
    expect(airports.setData).toHaveBeenLastCalledWith(
      expect.objectContaining({ features: [] }),
    );
  });
});
