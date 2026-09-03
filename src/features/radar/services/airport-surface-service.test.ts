import { describe, expect, it } from "vitest";

import { toAirportSurfaceCollections } from "./airport-surface-service";

describe("radar airport surface conversion", () => {
  it("preserves geometry while exposing only render properties", () => {
    const converted = toAirportSurfaceCollections({
      airports: {
        truncated: false,
        items: [
          {
            icao: "LTFM",
            name: "Istanbul Airport",
            elevationFt: 325,
            dataStatus: "PREVIEW",
            geometry: { type: "Point", coordinates: [28.7519, 41.2622] },
          },
        ],
      },
      runways: {
        truncated: false,
        items: [
          {
            airportIcao: "LTFM",
            sequence: 1,
            lowIdent: "18",
            highIdent: "36",
            widthM: 60,
            surfaceCode: 1,
            geometry: {
              type: "LineString",
              coordinates: [
                [28.75, 41.24],
                [28.75, 41.28],
              ],
            },
          },
        ],
      },
      taxiways: { truncated: false, items: [] },
      aprons: { truncated: false, items: [] },
      gates: { truncated: false, items: [] },
    });

    expect(converted.airports.features[0]?.properties).toMatchObject({
      icao: "LTFM",
      dataStatus: "PREVIEW",
    });
    expect(converted.runways.features[0]?.geometry.type).toBe("LineString");
    expect(converted.runways.features[0]?.properties).not.toHaveProperty(
      "details",
    );
    expect(converted.truncated).toBe(false);
  });
});
