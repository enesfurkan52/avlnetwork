import type { FeatureCollection, MultiPolygon, Point, Polygon } from "geojson";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

import type { RadarNavigationData, RadarSettings } from "../types/radar";

export const navigationFirSourceId = "radar-navigation-firs";
export const navigationAirportSourceId = "radar-navigation-airports";
export const navigationLayerIds = [
  "radar-navigation-fir-fill",
  "radar-navigation-fir-lines",
  "radar-navigation-fir-labels",
  "radar-navigation-airport-points",
  "radar-navigation-airport-labels",
] as const;

export const radarNavigationAttribution =
  '<a href="https://github.com/vatsimnetwork/vatspy-data-project" target="_blank" rel="noreferrer">VATSpy Data Project</a> · <a href="https://github.com/vatsimnetwork/simaware-tracon-project" target="_blank" rel="noreferrer">SimAware TRACON Project</a> · <a href="https://github.com/lennycolton/vatglasses-data" target="_blank" rel="noreferrer">VATGlasses Data</a> · modified; CC BY-SA / commercial permission';

const emptyFirs: FeatureCollection<Polygon | MultiPolygon> = {
  type: "FeatureCollection",
  features: [],
};
const emptyAirports: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};

export function installNavigationLayers(map: MapLibreMap) {
  if (!map.getSource(navigationFirSourceId)) {
    map.addSource(navigationFirSourceId, {
      type: "geojson",
      data: emptyFirs,
      attribution: radarNavigationAttribution,
    });
  }
  if (!map.getSource(navigationAirportSourceId)) {
    map.addSource(navigationAirportSourceId, {
      type: "geojson",
      data: emptyAirports,
    });
  }
  const beforeId = map.getLayer("radar-trails") ? "radar-trails" : undefined;
  if (!map.getLayer(navigationLayerIds[0])) {
    map.addLayer(
      {
        id: navigationLayerIds[0],
        type: "fill",
        source: navigationFirSourceId,
        paint: { "fill-color": "#17334b", "fill-opacity": 0.025 },
      },
      beforeId,
    );
  }
  if (!map.getLayer(navigationLayerIds[1])) {
    map.addLayer(
      {
        id: navigationLayerIds[1],
        type: "line",
        source: navigationFirSourceId,
        paint: {
          "line-color": "#58758d",
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            2,
            0.35,
            8,
            0.62,
          ],
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.55, 8, 1.2],
        },
      },
      beforeId,
    );
  }
  if (!map.getLayer(navigationLayerIds[2])) {
    map.addLayer(
      {
        id: navigationLayerIds[2],
        type: "symbol",
        source: navigationFirSourceId,
        minzoom: 3.25,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 9, 8, 11],
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#7892a6",
          "text-halo-color": "#07111e",
          "text-halo-width": 1.25,
        },
      },
      beforeId,
    );
  }
  if (!map.getLayer(navigationLayerIds[3])) {
    map.addLayer(
      {
        id: navigationLayerIds[3],
        type: "circle",
        source: navigationAirportSourceId,
        minzoom: 4,
        paint: {
          "circle-color": "#8bb8d5",
          "circle-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            0.45,
            8,
            0.8,
          ],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 1.5, 9, 3],
          "circle-stroke-color": "#07111e",
          "circle-stroke-width": 1,
        },
      },
      beforeId,
    );
  }
  if (!map.getLayer(navigationLayerIds[4])) {
    map.addLayer(
      {
        id: navigationLayerIds[4],
        type: "symbol",
        source: navigationAirportSourceId,
        minzoom: 5.5,
        layout: {
          "text-field": ["get", "icao"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5.5, 9, 10, 11],
          "text-offset": [0.8, 0],
          "text-anchor": "left",
          "text-allow-overlap": false,
          "text-optional": true,
        },
        paint: {
          "text-color": "#91aabd",
          "text-halo-color": "#07111e",
          "text-halo-width": 1.25,
        },
      },
      beforeId,
    );
  }
}

export function syncNavigationLayers(
  map: MapLibreMap,
  navigation: RadarNavigationData | null,
  settings: Pick<RadarSettings, "showFirBoundaries" | "showAirportMarkers">,
) {
  const firSource = map.getSource(navigationFirSourceId) as
    GeoJSONSource | undefined;
  const airportSource = map.getSource(navigationAirportSourceId) as
    GeoJSONSource | undefined;
  if (firSource) {
    firSource.setData(
      navigation && settings.showFirBoundaries
        ? navigation.firBoundaries
        : emptyFirs,
    );
  }
  if (airportSource) {
    airportSource.setData(
      navigation && settings.showAirportMarkers
        ? navigation.airports
        : emptyAirports,
    );
  }
}
