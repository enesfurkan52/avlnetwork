import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { LayerSpecification, Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it } from "vitest";

import {
  installRadarLayers,
  calculateRadarIconScale,
  radarLayerIds,
  radarSourceIds,
} from "./radar-layers";
import { createOpenFreeMapDarkStyle } from "./openfreemap-style";
import { aircraftIconKeys } from "../aircraft/visual-profile";

class FakeStyleMap {
  readonly images = new Set<string>();
  readonly layers = new Set<string>();
  readonly layerDefinitions: LayerSpecification[] = [];
  readonly sources = new Set<string>();
  imageAdds = 0;
  layerAdds = 0;
  sourceAdds = 0;

  hasImage(id: string) {
    return this.images.has(id);
  }
  addImage(id: string) {
    this.images.add(id);
    this.imageAdds += 1;
  }
  getSource(id: string) {
    return this.sources.has(id) ? {} : undefined;
  }
  addSource(id: string) {
    this.sources.add(id);
    this.sourceAdds += 1;
  }
  getLayer(id: string) {
    return this.layers.has(id) ? {} : undefined;
  }
  addLayer(layer: LayerSpecification) {
    this.layers.add(layer.id);
    this.layerDefinitions.push(layer);
    this.layerAdds += 1;
  }
}

describe("OpenFreeMap radar rendering", () => {
  it("uses a valid OpenFreeMap-only vector style", () => {
    const style = createOpenFreeMapDarkStyle();
    expect(validateStyleMin(style)).toEqual([]);
    expect(Object.keys(style.sources)).toEqual(["openmaptiles"]);
    expect(style.sources.openmaptiles).toMatchObject({
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
    });
  });

  it("installs every overlay idempotently", () => {
    const fakeMap = new FakeStyleMap();
    const map = fakeMap as unknown as MapLibreMap;
    const imageFactory = () =>
      ({
        data: new Uint8ClampedArray(4),
        height: 1,
        width: 1,
      }) as unknown as ImageData;

    installRadarLayers(map, imageFactory);
    installRadarLayers(map, imageFactory);

    expect(fakeMap.sourceAdds).toBe(radarSourceIds.length);
    expect(fakeMap.layerAdds).toBe(radarLayerIds.length);
    expect(fakeMap.imageAdds).toBe(aircraftIconKeys.length * 6);

    expect(
      validateStyleMin({
        version: 8,
        glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
        sources: Object.fromEntries(
          radarSourceIds.map((id) => [
            id,
            {
              type: "geojson",
              data: { type: "FeatureCollection", features: [] },
            },
          ]),
        ),
        layers: fakeMap.layerDefinitions,
      }),
    ).toEqual([]);
  });

  it("keeps icons readable while preserving aircraft size differences", () => {
    const smallest = calculateRadarIconScale(0.78, "medium", 2);
    const light = calculateRadarIconScale(0.78, "medium", 6);
    const veryLarge = calculateRadarIconScale(1.26, "medium", 6);
    const largest = calculateRadarIconScale(1.26, "large", 18);

    expect(smallest).toBeGreaterThanOrEqual(0.5);
    expect(veryLarge).toBeGreaterThan(light);
    expect(largest).toBeLessThanOrEqual(1.0625);
  });
});
