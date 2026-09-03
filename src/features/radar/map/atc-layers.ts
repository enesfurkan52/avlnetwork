import type { FeatureCollection, MultiPolygon, Point, Polygon } from "geojson";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
} from "maplibre-gl";

import type { RadarAtcFacility, RadarSectorFeature } from "../types/radar";
import { radarNavigationAttribution } from "./navigation-layers";

export const atcSourceId = "radar-atc-sectors";
export const atcLabelSourceId = "radar-atc-sector-labels";
export const atcLayerIds = [
  "radar-atc-sector-fill",
  "radar-atc-sector-line",
  "radar-atc-sector-labels",
] as const;

const emptySectors: FeatureCollection<Polygon | MultiPolygon> = {
  type: "FeatureCollection",
  features: [],
};

const emptyLabels: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};

export const atcFacilityColors: Readonly<Record<RadarAtcFacility, string>> = {
  FIR: "#60a5fa",
  ACC: "#38bdf8",
  APP: "#fb923c",
  DEP: "#fb923c",
  CTR: "#818cf8",
  TWR: "#f87171",
  GND: "#4ade80",
  ATIS: "#315b8a",
};

export function createAtcFacilityColorExpression(): ExpressionSpecification {
  return [
    "match",
    ["get", "facility"],
    "FIR",
    atcFacilityColors.FIR,
    "ACC",
    atcFacilityColors.ACC,
    "APP",
    atcFacilityColors.APP,
    "DEP",
    atcFacilityColors.DEP,
    "CTR",
    atcFacilityColors.CTR,
    "TWR",
    atcFacilityColors.TWR,
    "GND",
    atcFacilityColors.GND,
    "ATIS",
    atcFacilityColors.ATIS,
    atcFacilityColors.FIR,
  ];
}

export function installAtcLayers(map: MapLibreMap) {
  if (!map.getSource(atcSourceId)) {
    map.addSource(atcSourceId, {
      type: "geojson",
      data: emptySectors,
      attribution: radarNavigationAttribution,
    });
  }
  if (!map.getSource(atcLabelSourceId)) {
    map.addSource(atcLabelSourceId, {
      type: "geojson",
      data: emptyLabels,
    });
  }

  const beforeId = map.getLayer("radar-trails") ? "radar-trails" : undefined;
  if (!map.getLayer(atcLayerIds[0])) {
    map.addLayer(
      {
        id: atcLayerIds[0],
        type: "fill",
        source: atcSourceId,
        paint: {
          "fill-color": createAtcFacilityColorExpression(),
          "fill-opacity": [
            "case",
            ["boolean", ["get", "stale"], false],
            0.025,
            0.075,
          ],
        },
      },
      beforeId,
    );
  }
  if (!map.getLayer(atcLayerIds[1])) {
    map.addLayer(
      {
        id: atcLayerIds[1],
        type: "line",
        source: atcSourceId,
        paint: {
          "line-color": createAtcFacilityColorExpression(),
          "line-opacity": [
            "case",
            ["boolean", ["get", "stale"], false],
            0.35,
            0.78,
          ],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1, 9, 2],
        },
      },
      beforeId,
    );
  }
  if (!map.getLayer(atcLayerIds[2])) {
    map.addLayer(
      {
        id: atcLayerIds[2],
        type: "symbol",
        source: atcLabelSourceId,
        minzoom: 3,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 8, 12],
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#b8dff3",
          "text-halo-color": "#07111e",
          "text-halo-width": 1.5,
          "text-opacity": [
            "case",
            ["boolean", ["get", "stale"], false],
            0.45,
            0.9,
          ],
        },
      },
      beforeId,
    );
  }
}

export function syncAtcSectors(
  map: MapLibreMap,
  sectors: readonly RadarSectorFeature[],
  visible: boolean,
) {
  const source = map.getSource(atcSourceId) as GeoJSONSource | undefined;
  const labelSource = map.getSource(atcLabelSourceId) as
    GeoJSONSource | undefined;
  const visibleSectors = visible ? [...sectors] : [];

  source?.setData({
    type: "FeatureCollection",
    features: visibleSectors,
  });
  labelSource?.setData({
    type: "FeatureCollection",
    features: visibleSectors.map((sector) => ({
      type: "Feature",
      id: sector.id,
      properties: sector.properties,
      geometry: {
        type: "Point",
        coordinates: [
          sector.properties.centroidLongitude,
          sector.properties.centroidLatitude,
        ],
      },
    })),
  });
}
