import type { Feature, LineString } from "geojson";

import type { RadarAircraft } from "../types/radar";

export function selectedTrailFeatures(
  selected: RadarAircraft | null,
  pointLimit: number,
): Feature<LineString>[] {
  if (!selected) return [];
  const points = selected.recentPositionHistory.slice(-pointLimit);
  if (points.length < 2) return [];
  return [
    {
      type: "Feature",
      properties: { connectionId: selected.connectionId },
      geometry: {
        type: "LineString",
        coordinates: points.map((point) => [point.longitude, point.latitude]),
      },
    },
  ];
}
