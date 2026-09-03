import type { FeatureCollection, LineString, Point } from "geojson";
import type { ExpressionSpecification, Map as MapLibreMap } from "maplibre-gl";

import {
  aircraftIconKeys,
  type AircraftIconKey,
} from "../aircraft/visual-profile";

const emptyPoints: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};
const emptyLines: FeatureCollection<LineString> = {
  type: "FeatureCollection",
  features: [],
};

function radarIconScaleAt(zoomScale: number): ExpressionSpecification {
  return [
    "min",
    1.0625,
    [
      "max",
      0.5,
      [
        "*",
        0.72,
        ["get", "visualScale"],
        ["match", ["get", "size"], "small", 0.85, "large", 1.15, 1],
        zoomScale,
      ],
    ],
  ];
}

export const radarIconScaleExpression: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2,
  radarIconScaleAt(0.9),
  6,
  radarIconScaleAt(1),
  12,
  radarIconScaleAt(1.08),
];

const radarSelectionRadiusExpression: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2,
  ["+", 5, ["*", 16, radarIconScaleAt(0.9)]],
  6,
  ["+", 5, ["*", 16, radarIconScaleAt(1)]],
  12,
  ["+", 5, ["*", 16, radarIconScaleAt(1.08)]],
];

export function calculateRadarIconScale(
  relativeScale: number,
  size: "small" | "medium" | "large",
  zoom: number,
) {
  const settingScale = size === "small" ? 0.85 : size === "large" ? 1.15 : 1;
  const zoomScale =
    zoom <= 2
      ? 0.9
      : zoom < 6
        ? 0.9 + ((zoom - 2) / 4) * 0.1
        : zoom < 12
          ? 1 + ((zoom - 6) / 6) * 0.08
          : 1.08;
  return Math.min(
    1.0625,
    Math.max(0.5, 0.72 * relativeScale * settingScale * zoomScale),
  );
}

export const radarLayerIds = [
  "radar-trails",
  "radar-route-completed",
  "radar-route-remaining",
  "radar-route-points",
  "radar-aircraft-selection",
  "radar-aircraft-symbols",
  "radar-aircraft-labels",
  "radar-aircraft-selected-label",
] as const;

export const radarSourceIds = [
  "radar-aircraft",
  "radar-trails",
  "radar-route",
  "radar-route-points",
] as const;

export function installRadarLayers(
  map: MapLibreMap,
  imageFactory: (iconKey: AircraftIconKey, color: string) => ImageData,
) {
  for (const iconKey of aircraftIconKeys) {
    for (const [state, color] of [
      ["normal", "#79c9ee"],
      ["selected", "#ffffff"],
      ["followed", "#69f0c0"],
      ["emergency", "#ff737a"],
      ["stale", "#7d8a99"],
      ["ground", "#d8b56a"],
    ] as const) {
      const imageId = `${iconKey}-${state}`;
      if (!map.hasImage(imageId)) {
        map.addImage(imageId, imageFactory(iconKey, color), { pixelRatio: 2 });
      }
    }
  }

  if (!map.getSource("radar-aircraft")) {
    map.addSource("radar-aircraft", {
      type: "geojson",
      data: emptyPoints,
      promoteId: "id",
    });
  }
  if (!map.getSource("radar-trails")) {
    map.addSource("radar-trails", { type: "geojson", data: emptyLines });
  }
  if (!map.getSource("radar-route")) {
    map.addSource("radar-route", { type: "geojson", data: emptyLines });
  }
  if (!map.getSource("radar-route-points")) {
    map.addSource("radar-route-points", {
      type: "geojson",
      data: emptyPoints,
    });
  }

  if (!map.getLayer("radar-trails")) {
    map.addLayer({
      id: "radar-trails",
      type: "line",
      source: "radar-trails",
      paint: {
        "line-color": "#55b5e6",
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1, 10, 2.5],
        "line-opacity": 0.55,
      },
    });
  }
  if (!map.getLayer("radar-route-completed")) {
    map.addLayer({
      id: "radar-route-completed",
      type: "line",
      source: "radar-route",
      filter: ["==", ["get", "section"], "completed"],
      paint: {
        "line-color": "#5b7085",
        "line-width": 2,
        "line-dasharray": [2, 2],
      },
    });
  }
  if (!map.getLayer("radar-route-remaining")) {
    map.addLayer({
      id: "radar-route-remaining",
      type: "line",
      source: "radar-route",
      filter: ["==", ["get", "section"], "remaining"],
      paint: { "line-color": "#67bce9", "line-width": 2.5 },
    });
  }
  if (!map.getLayer("radar-route-points")) {
    map.addLayer({
      id: "radar-route-points",
      type: "circle",
      source: "radar-route-points",
      paint: {
        "circle-radius": ["case", ["get", "endpoint"], 5, 3],
        "circle-color": ["case", ["get", "endpoint"], "#f4f7fb", "#67bce9"],
        "circle-stroke-color": "#07101b",
        "circle-stroke-width": 1.5,
      },
    });
  }
  if (!map.getLayer("radar-aircraft-selection")) {
    map.addLayer({
      id: "radar-aircraft-selection",
      type: "circle",
      source: "radar-aircraft",
      filter: ["==", ["get", "selected"], true],
      paint: {
        "circle-radius": radarSelectionRadiusExpression,
        "circle-color": "rgba(103,188,233,0.12)",
        "circle-stroke-color": "#b8e8ff",
        "circle-stroke-width": 2,
      },
    });
  }
  if (!map.getLayer("radar-aircraft-symbols")) {
    map.addLayer({
      id: "radar-aircraft-symbols",
      type: "symbol",
      source: "radar-aircraft",
      layout: {
        "icon-image": ["get", "icon"],
        "icon-size": radarIconScaleExpression,
        "icon-rotate": ["get", "heading"],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
      },
    });
  }
  if (!map.getLayer("radar-aircraft-labels")) {
    map.addLayer({
      id: "radar-aircraft-labels",
      type: "symbol",
      source: "radar-aircraft",
      filter: ["==", ["get", "selected"], false],
      minzoom: 3.5,
      layout: {
        "text-field": ["get", "label"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [
          "case",
          [">", ["get", "visualScale"], 1.15],
          ["literal", [2.1, 0]],
          [">", ["get", "visualScale"], 1],
          ["literal", [1.9, 0]],
          ["literal", [1.6, 0]],
        ],
        "text-anchor": "left",
        "text-optional": true,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": "#d9edf8",
        "text-halo-color": "#07101b",
        "text-halo-width": 1.5,
      },
    });
  }
  if (!map.getLayer("radar-aircraft-selected-label")) {
    map.addLayer({
      id: "radar-aircraft-selected-label",
      type: "symbol",
      source: "radar-aircraft",
      filter: ["==", ["get", "selected"], true],
      layout: {
        "text-field": ["get", "label"],
        "text-font": ["Noto Sans Bold"],
        "text-size": 12,
        "text-offset": [
          "case",
          [">", ["get", "visualScale"], 1.15],
          ["literal", [2.2, 0]],
          [">", ["get", "visualScale"], 1],
          ["literal", [2, 0]],
          ["literal", [1.8, 0]],
        ],
        "text-anchor": "left",
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": "#ffffff",
        "text-halo-color": "#07101b",
        "text-halo-width": 2,
      },
    });
  }
}
