import { describe, expect, it } from "vitest";

import { HttpProblem } from "../http";
import { parseAirportMapBounds, parseAirportMapZoom } from "./bounds";

describe("airport map viewport validation", () => {
  it("accepts a bounded WGS84 viewport", () => {
    expect(parseAirportMapBounds("28.6,40.7,29.4,41.5")).toEqual({
      west: 28.6,
      south: 40.7,
      east: 29.4,
      north: 41.5,
    });
    expect(parseAirportMapZoom("12.5")).toBe(12.5);
  });

  it.each([
    null,
    "28,40,29",
    "29,40,28,41",
    "28,41,29,40",
    "-181,40,29,41",
    "20,30,30,40",
  ])("rejects unsafe bounds: %s", (value) => {
    expect(() => parseAirportMapBounds(value)).toThrow(HttpProblem);
  });

  it.each([null, "8.9", "25", "not-a-number"])(
    "rejects unsafe zoom: %s",
    (value) => {
      expect(() => parseAirportMapZoom(value)).toThrow(HttpProblem);
    },
  );
});
