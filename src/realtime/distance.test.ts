import { describe, expect, it } from "vitest";

import type { PositionPayload } from "./protocol";
import { accumulateDistance, type DistanceAccumulatorState } from "./distance";

const position = (
  longitude: number,
  groundSpeedKts = 600,
  onGround = false,
): PositionPayload => ({
  latitude: 0,
  longitude,
  altitudeFeet: onGround ? 10 : 35_000,
  groundSpeedKts,
  trueAirspeedKts: groundSpeedKts,
  headingDeg: 90,
  pitchDeg: 0,
  bankDeg: 0,
  verticalSpeedFpm: 0,
  onGround,
});

const initial = (): DistanceAccumulatorState => ({
  distanceNm: 0,
  distanceAnchorPosition: null,
  distanceAnchorAtUtc: null,
  distanceRebaseCandidate: null,
});

describe("distance accumulator", () => {
  it("records a 600 NM flight within one percent", () => {
    let state = initial();
    const startedAt = Date.parse("2026-07-26T00:00:00.000Z");
    for (let index = 0; index <= 600; index += 1) {
      state = accumulateDistance(
        state,
        position(index / 60),
        new Date(startedAt + index * 60_000).toISOString(),
      );
    }
    expect(state.distanceNm).toBeGreaterThanOrEqual(594);
    expect(state.distanceNm).toBeLessThanOrEqual(606);
  });

  it("credits a physically plausible reconnect gap", () => {
    let state = accumulateDistance(
      initial(),
      position(0, 450),
      "2026-07-26T00:00:00.000Z",
    );
    state = accumulateDistance(
      state,
      position(37.5 / 60, 450),
      "2026-07-26T00:05:00.000Z",
    );
    expect(state.distanceNm).toBeCloseTo(37.5, 1);
  });

  it("rejects a teleport and rebases after three consistent samples", () => {
    let state = accumulateDistance(
      initial(),
      position(0),
      "2026-07-26T00:00:00.000Z",
    );
    state = accumulateDistance(state, position(20), "2026-07-26T00:00:01.000Z");
    state = accumulateDistance(
      state,
      position(20.001),
      "2026-07-26T00:00:02.000Z",
    );
    state = accumulateDistance(
      state,
      position(20.002),
      "2026-07-26T00:00:03.000Z",
    );
    expect(state.distanceNm).toBe(0);
    expect(state.distanceAnchorPosition?.longitude).toBe(20.002);
    expect(state.distanceRebaseCandidate).toBeNull();
  });

  it("ignores parked GPS noise", () => {
    let state = accumulateDistance(
      initial(),
      position(0, 0, true),
      "2026-07-26T00:00:00.000Z",
    );
    state = accumulateDistance(
      state,
      position(0.0001, 1, true),
      "2026-07-26T00:00:10.000Z",
    );
    expect(state.distanceNm).toBe(0);
  });
});
