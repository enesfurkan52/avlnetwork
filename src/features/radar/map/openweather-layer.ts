import type { Map as MapLibreMap, RasterTileSource } from "maplibre-gl";

import type { RadarWeatherLayer, RadarWeatherSettings } from "../types/radar";
import { atcLayerIds } from "./atc-layers";
import { navigationLayerIds } from "./navigation-layers";
import { radarLayerIds } from "./radar-layers";

export const openWeatherSourceId = "radar-weather";
export const openWeatherLayerId = "radar-weather";
export const openWeatherRefreshIntervalMs = 10 * 60 * 1_000;

export const openWeatherLayerLabels: Readonly<
  Record<RadarWeatherLayer, string>
> = {
  none: "None",
  clouds: "Clouds",
  precipitation: "Precipitation",
  pressure: "Pressure",
  temperature: "Temperature",
  wind: "Wind speed",
};

export function shouldAutoRefreshOpenWeatherLayer(layer: RadarWeatherLayer) {
  return layer !== "none";
}

export function buildOpenWeatherTileUrl(
  layer: Exclude<RadarWeatherLayer, "none">,
) {
  return `/api/v1/radar/weather/${layer}/{z}/{x}/{y}`;
}

function firstRadarLayer(map: MapLibreMap) {
  return [...navigationLayerIds, ...atcLayerIds, ...radarLayerIds].find((id) =>
    map.getLayer(id),
  );
}

export function removeOpenWeatherLayer(map: MapLibreMap) {
  if (map.getLayer(openWeatherLayerId)) map.removeLayer(openWeatherLayerId);
  if (map.getSource(openWeatherSourceId)) map.removeSource(openWeatherSourceId);
}

export function syncOpenWeatherLayer(
  map: MapLibreMap,
  settings: RadarWeatherSettings,
) {
  if (settings.layer === "none") {
    removeOpenWeatherLayer(map);
    return null;
  }

  const tileUrl = buildOpenWeatherTileUrl(settings.layer);
  const source = map.getSource(openWeatherSourceId) as
    RasterTileSource | undefined;
  let tilesChanged = false;

  if (source) {
    if (source.tiles[0] !== tileUrl) {
      source.setTiles([tileUrl]);
      tilesChanged = true;
    }
  } else {
    map.addSource(openWeatherSourceId, {
      type: "raster",
      tiles: [tileUrl],
      tileSize: 256,
      minzoom: 3,
      maxzoom: 7,
      attribution:
        '<a href="https://openweathermap.org/" target="_blank" rel="noreferrer">OpenWeather</a>',
    });
    tilesChanged = true;
  }

  const beforeId = firstRadarLayer(map);
  if (!map.getLayer(openWeatherLayerId)) {
    map.addLayer(
      {
        id: openWeatherLayerId,
        type: "raster",
        source: openWeatherSourceId,
        paint: {
          "raster-opacity": settings.opacity,
          "raster-fade-duration": 180,
        },
      },
      beforeId,
    );
  } else {
    map.setPaintProperty(
      openWeatherLayerId,
      "raster-opacity",
      settings.opacity,
    );
    if (beforeId) map.moveLayer(openWeatherLayerId, beforeId);
  }

  return { tileUrl, tilesChanged };
}

export function refreshOpenWeatherLayer(
  map: MapLibreMap,
  settings: RadarWeatherSettings,
) {
  const result = syncOpenWeatherLayer(map, settings);
  if (result && map.getSource(openWeatherSourceId)) {
    map.refreshTiles(openWeatherSourceId);
  }
  return result;
}
