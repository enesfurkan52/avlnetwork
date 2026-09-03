import { describe, expect, it } from "vitest";

import {
  clampPercentage,
  highestUsage,
  summarizeActivity,
} from "./statistics-models";

describe("statistics models", () => {
  it("summarizes monthly activity and identifies the busiest month", () => {
    const summary = summarizeActivity([
      {
        distanceNm: 950,
        flights: 2,
        hours: 3.2,
        label: "May",
        month: "2026-05",
      },
      {
        distanceNm: 2_100,
        flights: 5,
        hours: 7.6,
        label: "Jun",
        month: "2026-06",
      },
    ]);

    expect(summary).toEqual({
      busiestMonth: {
        distanceNm: 2_100,
        flights: 5,
        hours: 7.6,
        label: "Jun",
        month: "2026-06",
      },
      distanceNm: 3_050,
      flights: 7,
      hours: 10.8,
    });
  });

  it("handles empty and ranked usage data", () => {
    expect(summarizeActivity([]).busiestMonth).toBeNull();
    expect(
      highestUsage([
        { code: "A20N", flights: 4, label: "A20N", percentage: 40 },
        { code: "B738", flights: 6, label: "B738", percentage: 60 },
      ])?.code,
    ).toBe("B738");
  });

  it("clamps progress values to valid percentages", () => {
    expect(clampPercentage(-4)).toBe(0);
    expect(clampPercentage(62.5)).toBe(62.5);
    expect(clampPercentage(140)).toBe(100);
  });
});
