import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";

import {
  airportSurfaceLayerIds,
  airportSurfaceSourceIds,
  installAirportSurfaceLayers,
  syncAirportSurfaceSources,
} from "./airport-surface-layers";
import { emptyAirportSurfaceCollections } from "../services/airport-surface-service";

class FakeMap {
  readonly layers = new Set<string>();
  readonly sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();

  getSource(id: string) {
    return this.sources.get(id);
  }
  addSource(id: string) {
    this.sources.set(id, { setData: vi.fn() });
  }
  getLayer(id: string) {
    return this.layers.has(id) ? {} : undefined;
  }
  addLayer(layer: { id: string }) {
    this.layers.add(layer.id);
  }
}

describe("radar airport surface layers", () => {
  it("installs viewport layers idempotently and synchronizes every source", () => {
    const fake = new FakeMap();
    const map = fake as unknown as MapLibreMap;

    installAirportSurfaceLayers(map);
    installAirportSurfaceLayers(map);
    syncAirportSurfaceSources(map, emptyAirportSurfaceCollections());

    expect(fake.sources.size).toBe(airportSurfaceSourceIds.length);
    expect(fake.layers.size).toBe(airportSurfaceLayerIds.length);
    for (const source of fake.sources.values()) {
      expect(source.setData).toHaveBeenCalledOnce();
    }
  });
});
