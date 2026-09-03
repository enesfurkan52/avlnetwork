import { radarConfig } from "../config/radar-config";
import type { RadarMapState } from "../types/radar";

function finite(value: string | null, fallback: number) {
  if (value === null || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseRadarUrl(search: string) {
  const params = new URLSearchParams(search);
  const defaults = radarConfig.defaultMapState;
  return {
    aircraft: params.get("aircraft"),
    follow: params.get("follow") === "true",
    map: {
      latitude: Math.max(
        -85,
        Math.min(85, finite(params.get("lat"), defaults.latitude)),
      ),
      longitude: Math.max(
        -180,
        Math.min(180, finite(params.get("lon"), defaults.longitude)),
      ),
      zoom: Math.max(
        1,
        Math.min(18, finite(params.get("zoom"), defaults.zoom)),
      ),
      bearing: finite(params.get("bearing"), defaults.bearing),
      pitch: Math.max(
        0,
        Math.min(70, finite(params.get("pitch"), defaults.pitch)),
      ),
    } satisfies RadarMapState,
  };
}

export function buildRadarUrl(
  map: RadarMapState,
  aircraft?: string,
  follow = false,
) {
  const params = new URLSearchParams();
  if (aircraft) params.set("aircraft", aircraft);
  if (follow) params.set("follow", "true");
  params.set("lat", map.latitude.toFixed(4));
  params.set("lon", map.longitude.toFixed(4));
  params.set("zoom", map.zoom.toFixed(2));
  if (Math.abs(map.bearing) > 0.05)
    params.set("bearing", map.bearing.toFixed(1));
  if (map.pitch > 0.05) params.set("pitch", map.pitch.toFixed(1));
  return `/radar?${params.toString()}`;
}
