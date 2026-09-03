import { HttpProblem } from "../http";

export type AirportMapBounds = Readonly<{
  west: number;
  south: number;
  east: number;
  north: number;
}>;

const MAX_LONGITUDE_SPAN = 5;
const MAX_LATITUDE_SPAN = 5;

export function parseAirportMapBounds(value: string | null): AirportMapBounds {
  const parts = value?.split(",").map((part) => Number(part.trim())) ?? [];
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    throw new HttpProblem(
      400,
      "Invalid map bounds",
      "Use bbox=west,south,east,north with finite decimal coordinates.",
    );
  }
  const [west, south, east, north] = parts as [number, number, number, number];
  if (
    west < -180 ||
    east > 180 ||
    south < -90 ||
    north > 90 ||
    west >= east ||
    south >= north
  ) {
    throw new HttpProblem(
      400,
      "Invalid map bounds",
      "The requested bounding box is outside WGS84 coordinate limits.",
    );
  }
  if (east - west > MAX_LONGITUDE_SPAN || north - south > MAX_LATITUDE_SPAN) {
    throw new HttpProblem(
      400,
      "Map bounds too large",
      "Zoom further in before requesting X-Plane airport surfaces.",
    );
  }
  return { west, south, east, north };
}

export function parseAirportMapZoom(value: string | null): number {
  const zoom = Number(value);
  if (!Number.isFinite(zoom) || zoom < 9 || zoom > 24) {
    throw new HttpProblem(
      400,
      "Invalid map zoom",
      "Use a map zoom between 9 and 24.",
    );
  }
  return zoom;
}
