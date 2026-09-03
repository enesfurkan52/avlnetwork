import { describe, expect, it } from "vitest";

import type { LiveAircraft } from "./protocol";
import { compactAircraftUpdate } from "./transport";

function aircraftWithHistory(points: number): LiveAircraft {
  const position = {
    positionSequence: 1,
    sourceMonotonicMs: 12_345.5,
    latitude: 41.275,
    longitude: 28.751,
    altitudeFeet: 33_000,
    groundSpeedKts: 450,
    trueAirspeedKts: 465,
    headingDeg: 90,
    pitchDeg: 1,
    bankDeg: 0,
    verticalSpeedFpm: 0,
    onGround: false,
  };
  return {
    connectionId: "connection",
    networkSessionId: "session",
    pilotId: "AVL1000",
    pilotDisplayName: "Pilot",
    callsign: "AVL1000",
    aircraftIcao: "A20N",
    wakeCategory: "M",
    airlineIcao: "AVL",
    liveryIdentifier: "AVL",
    registration: "TC-AVL",
    departureIcao: "LTFM",
    destinationIcao: "LTAC",
    alternateIcao: "LTBA",
    flightPlanId: "flight-plan",
    flightPlanRoute: "EKI UL615",
    simulator: "MSFS2024",
    onlineSince: "2026-07-25T20:00:00.000Z",
    connectionStatus: "connected",
    lastUpdateTimestamp: "2026-07-25T21:00:00.000Z",
    positionSequence: 1,
    sourceTimestamp: "2026-07-25T21:00:00.000Z",
    serverReceivedAtUtc: "2026-07-25T21:00:00.000Z",
    position,
    positionHistory: Array.from({ length: points }, (_, index) => ({
      ...position,
      positionSequence: index + 1,
      timestamp: new Date(1_780_000_000_000 + index * 5_000).toISOString(),
    })),
    aircraftState: null,
    radioState: null,
  };
}

describe("realtime transport compaction", () => {
  it("keeps a live update small even when the stored trail is full", () => {
    const full = aircraftWithHistory(3_000);
    const compact = compactAircraftUpdate(full);

    expect(compact.positionHistory).toBeUndefined();
    expect(compact.position).toEqual(full.position);
    expect(compact.position.sourceMonotonicMs).toBe(12_345.5);
    expect(compact.wakeCategory).toBe("M");
    expect(Buffer.byteLength(JSON.stringify(compact))).toBeLessThan(4_096);
    expect(Buffer.byteLength(JSON.stringify(full))).toBeGreaterThan(500_000);
  });
});
