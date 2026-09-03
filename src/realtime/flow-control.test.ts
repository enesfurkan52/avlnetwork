import { describe, expect, it } from "vitest";

import { decideOutboundFlow } from "./flow-control";

describe("realtime outbound flow control", () => {
  it("sends normally below the buffer limit and clears pressure state", () => {
    expect(
      decideOutboundFlow({
        bufferedBytes: 256,
        pressureStartedAt: 1_000,
        nowMilliseconds: 2_000,
        lossy: true,
        softLimitBytes: 1_024,
        maxPressureMilliseconds: 10_000,
      }),
    ).toEqual({ decision: "send", pressureStartedAt: null });
  });

  it("drops replaceable aircraft updates while preserving bounded memory", () => {
    expect(
      decideOutboundFlow({
        bufferedBytes: 1_025,
        pressureStartedAt: null,
        nowMilliseconds: 2_000,
        lossy: true,
        softLimitBytes: 1_024,
        maxPressureMilliseconds: 10_000,
      }),
    ).toEqual({ decision: "drop", pressureStartedAt: 2_000 });
  });

  it("allows control messages briefly but closes a persistently slow consumer", () => {
    expect(
      decideOutboundFlow({
        bufferedBytes: 2_000,
        pressureStartedAt: 1_000,
        nowMilliseconds: 2_000,
        lossy: false,
        softLimitBytes: 1_024,
        maxPressureMilliseconds: 10_000,
      }).decision,
    ).toBe("send");
    expect(
      decideOutboundFlow({
        bufferedBytes: 2_000,
        pressureStartedAt: 1_000,
        nowMilliseconds: 11_000,
        lossy: true,
        softLimitBytes: 1_024,
        maxPressureMilliseconds: 10_000,
      }).decision,
    ).toBe("close");
    expect(
      decideOutboundFlow({
        bufferedBytes: 4_096,
        pressureStartedAt: null,
        nowMilliseconds: 2_000,
        lossy: true,
        softLimitBytes: 1_024,
        maxPressureMilliseconds: 10_000,
      }).decision,
    ).toBe("close");
  });
});
