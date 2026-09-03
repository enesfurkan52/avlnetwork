import type { ActivityDataPointDto, RankedUsageDto } from "@/contracts";

export interface ActivitySummary {
  busiestMonth: ActivityDataPointDto | null;
  distanceNm: number;
  flights: number;
  hours: number;
}

export function summarizeActivity(
  activity: readonly ActivityDataPointDto[],
): ActivitySummary {
  return activity.reduce<ActivitySummary>(
    (summary, point) => ({
      busiestMonth:
        !summary.busiestMonth || point.flights > summary.busiestMonth.flights
          ? point
          : summary.busiestMonth,
      distanceNm: summary.distanceNm + point.distanceNm,
      flights: summary.flights + point.flights,
      hours: Math.round((summary.hours + point.hours) * 10) / 10,
    }),
    { busiestMonth: null, distanceNm: 0, flights: 0, hours: 0 },
  );
}

export function highestUsage(
  usage: readonly RankedUsageDto[],
): RankedUsageDto | null {
  return usage.reduce<RankedUsageDto | null>(
    (highest, item) =>
      !highest || item.flights > highest.flights ? item : highest,
    null,
  );
}

export function clampPercentage(value: number): number {
  return Math.min(100, Math.max(0, value));
}
