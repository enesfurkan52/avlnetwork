import { describe, expect, it } from "vitest";

import { calculateDutyUsed } from "./duty";

const slice = (txId: string, startedAt: number, endedAt: number) =>
  JSON.stringify({ txId, startedAt, endedAt });

describe("voice duty cycle", () => {
  it("keeps duty across reconnect-sized sets of completed transmissions", () => {
    const now = 1_000_000;
    expect(
      calculateDutyUsed(
        [
          slice("first-owner", now - 120_000, now - 60_000),
          slice("second-owner", now - 50_000, now - 10_000),
        ],
        now,
      ),
    ).toBe(100_000);
  });

  it("clips intervals at the sliding window and ignores invalid entries", () => {
    const now = 1_000_000;
    expect(
      calculateDutyUsed(
        [
          slice("old", now - 400_000, now - 350_000),
          slice("edge", now - 310_000, now - 290_000),
          "not-json",
          slice("negative", now - 1_000, now - 2_000),
        ],
        now,
      ),
    ).toBe(10_000);
  });
});
