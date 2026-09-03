import { describe, expect, it } from "vitest";

import type { RadarAircraft } from "../types/radar";
import { selectedTrailFeatures } from "./trail-geometry";

const aircraft = {
  connectionId: "selected-aircraft",
  recentPositionHistory: [
    { latitude: 40, longitude: 29, timestamp: "2026-08-01T12:00:00Z" },
    { latitude: 40.1, longitude: 29.1, timestamp: "2026-08-01T12:00:05Z" },
    { latitude: 40.2, longitude: 29.2, timestamp: "2026-08-01T12:00:10Z" },
  ],
} as unknown as RadarAircraft;

describe("selected radar trail", () => {
  it("renders no trail until an aircraft is selected", () => {
    expect(selectedTrailFeatures(null, 2_000)).toEqual([]);
  });

  it("renders exactly one full bounded trail for the selected aircraft", () => {
    const features = selectedTrailFeatures(aircraft, 2);
    expect(features).toHaveLength(1);
    expect(features[0]?.geometry.coordinates).toEqual([
      [29.1, 40.1],
      [29.2, 40.2],
    ]);
  });
});
