import { describe, expect, it } from "vitest";

import { loadRealtimeConfig } from "./config";
import { haversineNm, interestTier, tierIntervalMs } from "./interest";

const config = loadRealtimeConfig({});

describe("realtime interest management", () => {
  it("selects the configured near, medium and far rates", () => {
    expect(interestTier(5, null, config)).toBe("near");
    expect(interestTier(25, null, config)).toBe("medium");
    expect(interestTier(75, null, config)).toBe("far");
    expect(interestTier(101, null, config)).toBeNull();
    expect(tierIntervalMs("near", config)).toBe(100);
    expect(tierIntervalMs("medium", config)).toBe(200);
    expect(tierIntervalMs("far", config)).toBe(1_000);
  });

  it("uses hysteresis at an AOI boundary", () => {
    expect(interestTier(11.5, "near", config)).toBe("near");
    expect(interestTier(12.1, "near", config)).toBe("medium");
    expect(interestTier(101.5, "far", config)).toBe("far");
    expect(interestTier(102.1, "far", config)).toBeNull();
  });

  it("calculates nautical-mile distance", () => {
    const distance = haversineNm(
      { latitude: 0, longitude: 0 },
      { latitude: 1, longitude: 0 },
    );
    expect(distance).toBeCloseTo(60.04, 1);
  });
});
