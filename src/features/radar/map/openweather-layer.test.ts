import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it } from "vitest";

import { defaultRadarWeatherSettings } from "../config/radar-config";
import {
  buildOpenWeatherTileUrl,
  openWeatherLayerId,
  openWeatherSourceId,
  refreshOpenWeatherLayer,
  shouldAutoRefreshOpenWeatherLayer,
  syncOpenWeatherLayer,
} from "./openweather-layer";

class FakeRasterSource {
  tiles: string[] = [];
  setTilesCalls = 0;
  setTiles(tiles: string[]) {
    this.tiles = tiles;
    this.setTilesCalls += 1;
    return this;
  }
}

class FakeWeatherMap {
  readonly layers = new Map<string, unknown>();
  readonly sources = new Map<string, FakeRasterSource>();
  readonly sourceSpecifications = new Map<string, unknown>();
  readonly paintUpdates: unknown[][] = [];
  readonly layerMoves: unknown[][] = [];
  readonly refreshedSources: string[] = [];
  readonly addedBefore: Array<string | undefined> = [];

  getSource(id: string) {
    return this.sources.get(id);
  }
  addSource(id: string, specification: { tiles?: string[] }) {
    const source = new FakeRasterSource();
    source.tiles = specification.tiles ?? [];
    this.sources.set(id, source);
    this.sourceSpecifications.set(id, specification);
  }
  removeSource(id: string) {
    this.sources.delete(id);
  }
  getLayer(id: string) {
    return this.layers.get(id);
  }
  addLayer(layer: { id: string }, beforeId?: string) {
    this.layers.set(layer.id, layer);
    this.addedBefore.push(beforeId);
  }
  removeLayer(id: string) {
    this.layers.delete(id);
  }
  setPaintProperty(...args: unknown[]) {
    this.paintUpdates.push(args);
  }
  moveLayer(...args: unknown[]) {
    this.layerMoves.push(args);
  }
  refreshTiles(id: string) {
    this.refreshedSources.push(id);
    return this;
  }
}

describe("OpenWeather Maps 1.0 radar layer", () => {
  it("maps every weather option to its official endpoint", () => {
    expect(buildOpenWeatherTileUrl("clouds")).toContain(
      "/api/v1/radar/weather/clouds/",
    );
    expect(buildOpenWeatherTileUrl("precipitation")).toContain(
      "/weather/precipitation/",
    );
    expect(buildOpenWeatherTileUrl("pressure")).toContain("/weather/pressure/");
    expect(buildOpenWeatherTileUrl("temperature")).toContain(
      "/weather/temperature/",
    );
    expect(buildOpenWeatherTileUrl("wind")).toContain("/weather/wind/");
  });

  it("refreshes every Maps 1.0 layer but not none", () => {
    expect(shouldAutoRefreshOpenWeatherLayer("clouds")).toBe(true);
    expect(shouldAutoRefreshOpenWeatherLayer("pressure")).toBe(true);
    expect(shouldAutoRefreshOpenWeatherLayer("none")).toBe(false);
  });

  it("installs below radar overlays, updates in place, and removes on none", () => {
    const fakeMap = new FakeWeatherMap();
    fakeMap.layers.set("radar-trails", {});
    const map = fakeMap as unknown as MapLibreMap;

    syncOpenWeatherLayer(map, {
      ...defaultRadarWeatherSettings,
      layer: "clouds",
    });
    expect(fakeMap.sources.has(openWeatherSourceId)).toBe(true);
    expect(fakeMap.layers.has(openWeatherLayerId)).toBe(true);
    expect(fakeMap.addedBefore).toEqual(["radar-trails"]);
    expect(fakeMap.sourceSpecifications.get(openWeatherSourceId)).toMatchObject(
      {
        attribution: expect.stringContaining("OpenWeather"),
        maxzoom: 7,
        minzoom: 3,
        tileSize: 256,
        type: "raster",
      },
    );

    syncOpenWeatherLayer(map, {
      ...defaultRadarWeatherSettings,
      layer: "pressure",
      opacity: 0.75,
    });
    expect(fakeMap.sources).toHaveLength(1);
    expect(fakeMap.layers).toHaveLength(2);
    expect(fakeMap.paintUpdates.at(-1)).toEqual([
      openWeatherLayerId,
      "raster-opacity",
      0.75,
    ]);
    const source = fakeMap.sources.get(openWeatherSourceId)!;
    expect(source.setTilesCalls).toBe(1);

    syncOpenWeatherLayer(map, {
      ...defaultRadarWeatherSettings,
      layer: "pressure",
      opacity: 0.8,
    });
    expect(source.setTilesCalls).toBe(1);

    syncOpenWeatherLayer(map, defaultRadarWeatherSettings);
    expect(fakeMap.sources.has(openWeatherSourceId)).toBe(false);
    expect(fakeMap.layers.has(openWeatherLayerId)).toBe(false);
  });

  it("refreshes only the weather source without recreating the map", () => {
    const fakeMap = new FakeWeatherMap();
    const map = fakeMap as unknown as MapLibreMap;
    refreshOpenWeatherLayer(map, {
      ...defaultRadarWeatherSettings,
      layer: "wind",
    });
    expect(fakeMap.refreshedSources).toEqual([openWeatherSourceId]);
  });
});
