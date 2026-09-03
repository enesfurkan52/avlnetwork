import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

import type { AirportSurfaceCollections } from "../services/airport-surface-service";
import { emptyAirportSurfaceCollections } from "../services/airport-surface-service";

export const airportSurfaceSourceIds = [
  "radar-airport-points",
  "radar-airport-runways",
  "radar-airport-taxiways",
  "radar-airport-aprons",
  "radar-airport-gates",
] as const;

export const airportSurfaceLayerIds = [
  "radar-airport-aprons-fill",
  "radar-airport-aprons-outline",
  "radar-airport-taxiway-pavement",
  "radar-airport-taxiway-edges",
  "radar-airport-runways",
  "radar-airport-gates",
  "radar-airport-labels",
] as const;

export function installAirportSurfaceLayers(map: MapLibreMap) {
  const empty = emptyAirportSurfaceCollections();
  for (const [id, data] of [
    ["radar-airport-points", empty.airports],
    ["radar-airport-runways", empty.runways],
    ["radar-airport-taxiways", empty.taxiways],
    ["radar-airport-aprons", empty.aprons],
    ["radar-airport-gates", empty.gates],
  ] as const) {
    if (!map.getSource(id)) map.addSource(id, { type: "geojson", data });
  }

  if (!map.getLayer("radar-airport-aprons-fill")) {
    map.addLayer({
      id: "radar-airport-aprons-fill",
      type: "fill",
      source: "radar-airport-aprons",
      minzoom: 11,
      paint: {
        "fill-color": "#536577",
        "fill-opacity": 0.42,
      },
    });
  }
  if (!map.getLayer("radar-airport-aprons-outline")) {
    map.addLayer({
      id: "radar-airport-aprons-outline",
      type: "line",
      source: "radar-airport-aprons",
      minzoom: 11,
      paint: {
        "line-color": "#8799aa",
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 17, 2],
        "line-opacity": 0.7,
      },
    });
  }
  if (!map.getLayer("radar-airport-taxiway-pavement")) {
    map.addLayer({
      id: "radar-airport-taxiway-pavement",
      type: "fill",
      source: "radar-airport-taxiways",
      minzoom: 11.5,
      filter: ["==", ["get", "featureKind"], "PAVEMENT"],
      paint: {
        "fill-color": "#758594",
        "fill-opacity": 0.5,
      },
    });
  }
  if (!map.getLayer("radar-airport-taxiway-edges")) {
    map.addLayer({
      id: "radar-airport-taxiway-edges",
      type: "line",
      source: "radar-airport-taxiways",
      minzoom: 11.5,
      filter: ["==", ["get", "featureKind"], "ROUTE_EDGE"],
      paint: {
        "line-color": "#e3c66f",
        "line-width": ["interpolate", ["linear"], ["zoom"], 11.5, 0.6, 17, 3],
        "line-opacity": 0.75,
      },
    });
  }
  if (!map.getLayer("radar-airport-runways")) {
    map.addLayer({
      id: "radar-airport-runways",
      type: "line",
      source: "radar-airport-runways",
      minzoom: 9.5,
      paint: {
        "line-color": "#d7e0e8",
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          9.5,
          2,
          14,
          9,
          17,
          26,
        ],
        "line-opacity": 0.82,
      },
    });
  }
  if (!map.getLayer("radar-airport-gates")) {
    map.addLayer({
      id: "radar-airport-gates",
      type: "circle",
      source: "radar-airport-gates",
      minzoom: 13.5,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13.5, 2, 17, 5],
        "circle-color": "#6ee7c7",
        "circle-stroke-color": "#07101b",
        "circle-stroke-width": 1,
      },
    });
  }
  if (!map.getLayer("radar-airport-labels")) {
    map.addLayer({
      id: "radar-airport-labels",
      type: "symbol",
      source: "radar-airport-points",
      minzoom: 9.5,
      layout: {
        "text-field": ["concat", ["get", "icao"], "\n", ["get", "name"]],
        "text-font": ["Noto Sans Bold"],
        "text-size": 11,
        "text-offset": [0, 1.4],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: {
        "text-color": "#eaf5fb",
        "text-halo-color": "#07101b",
        "text-halo-width": 1.5,
      },
    });
  }
}

export function syncAirportSurfaceSources(
  map: MapLibreMap,
  surfaces: AirportSurfaceCollections,
) {
  for (const [id, data] of [
    ["radar-airport-points", surfaces.airports],
    ["radar-airport-runways", surfaces.runways],
    ["radar-airport-taxiways", surfaces.taxiways],
    ["radar-airport-aprons", surfaces.aprons],
    ["radar-airport-gates", surfaces.gates],
  ] as const) {
    (map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  }
}
