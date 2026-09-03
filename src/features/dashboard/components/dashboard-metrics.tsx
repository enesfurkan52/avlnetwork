import {
  ChartNoAxesCombined,
  CircleGauge,
  Clock3,
  Plane,
  Route,
} from "lucide-react";

import { ErrorState } from "@/components/ui/error-state";
import { MetricCard } from "@/components/ui/metric-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PilotStatisticsDto } from "@/contracts";
import {
  formatDecimal,
  formatHours,
  formatNauticalMiles,
} from "@/lib/formatters";
import { useMessageCopy } from "@/i18n/message-copy";

export interface DashboardMetricsProps {
  error: unknown;
  isPending: boolean;
  onRetry: () => void;
  statistics: PilotStatisticsDto | undefined;
}

export function DashboardMetrics({
  error,
  isPending,
  onRetry,
  statistics,
}: DashboardMetricsProps) {
  const copy = useMessageCopy();
  return (
    <section aria-labelledby="flight-statistics-heading">
      <div className="mb-4 flex items-center gap-2">
        <ChartNoAxesCombined
          aria-hidden="true"
          className="text-primary size-5"
        />
        <h2
          className="text-foreground text-lg font-semibold tracking-[-0.02em]"
          id="flight-statistics-heading"
        >
          {copy("Flight statistics")}
        </h2>
      </div>

      {isPending ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-label={copy("Loading flight statistics")}
          role="status"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton className="h-36 rounded-xl" key={index} />
          ))}
        </div>
      ) : error || !statistics ? (
        <ErrorState
          className="min-h-40"
          description={copy(
            "Your flight totals could not be calculated. Retry this panel to request them again.",
          )}
          onRetry={onRetry}
          title={copy("Statistics unavailable")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            detail={`${statistics.completedFlights} ${copy("completed")}`}
            icon={Plane}
            label={copy("Total flights")}
            value={statistics.totalFlights}
          />
          <MetricCard
            detail={`${formatDecimal(statistics.averageFlightMinutes)} ${copy("min average")}`}
            icon={Clock3}
            label={copy("Flight hours")}
            value={formatHours(statistics.totalHours)}
          />
          <MetricCard
            detail={`${formatNauticalMiles(statistics.longestFlightNm)} ${copy("longest")}`}
            icon={Route}
            label={copy("Distance flown")}
            value={formatNauticalMiles(statistics.totalDistanceNm)}
          />
          <MetricCard
            detail={copy("Completed sectors / all filed")}
            icon={CircleGauge}
            label={copy("Completion rate")}
            value={`${formatDecimal(statistics.completionRate)}%`}
          />
        </div>
      )}
    </section>
  );
}
