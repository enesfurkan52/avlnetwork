import { describe, expect, it } from "vitest";

import { loadRealtimeConfig } from "./config";

describe("realtime configuration", () => {
  it("uses the balanced 10/40/100 NM profile", () => {
    const config = loadRealtimeConfig({});
    expect(config).toMatchObject({
      uplinkIntervalMs: 100,
      nearRadiusNm: 10,
      mediumRadiusNm: 40,
      farRadiusNm: 100,
      nearIntervalMs: 100,
      mediumIntervalMs: 200,
      farIntervalMs: 1_000,
      hysteresisNm: 2,
      maxBufferedBytes: 512 * 1024,
      maxBackpressureMs: 10_000,
      maxInboundBacklog: 8,
      reconnectGraceSeconds: 600,
    });
  });

  it("rejects overlapping AOI ranges", () => {
    expect(() =>
      loadRealtimeConfig({
        AVL_REALTIME_NEAR_RADIUS_NM: "40",
        AVL_REALTIME_MEDIUM_RADIUS_NM: "10",
      }),
    ).toThrow(/Near radius/);
  });
});
