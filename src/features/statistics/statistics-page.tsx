"use client";

import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesCombined, Clock3, Gauge, Plane, Route } from "lucide-react";
import dynamic from "next/dynamic";

import { ProgressFill, Reveal } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RankedUsageDto } from "@/contracts";
import {
  formatDecimal,
  formatHours,
  formatNauticalMiles,
  formatUtcDateTime,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  clampPercentage,
  highestUsage,
  summarizeActivity,
} from "./statistics-models";

const StatisticsCharts = dynamic(
  () => import("./statistics-charts").then((module) => module.StatisticsCharts),
  {
    loading: () => (
      <div
        aria-label="Loading charts"
        className="grid gap-6 xl:grid-cols-2"
        role="status"
      >
        <Skeleton className="h-96 rounded-xl xl:col-span-2" />
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    ),
  },
);

function StatisticsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading pilot statistics"
      className="space-y-8"
      role="status"
    >
      <div className="space-y-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-5 w-full max-w-2xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32 rounded-xl" key={index} />
        ))}
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

function RankedList({
  emptyLabel,
  items,
  title,
}: {
  emptyLabel: string;
  items: readonly RankedUsageDto[];
  title: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Ranked by completed-flight usage.</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            {emptyLabel}
          </p>
        ) : (
          <ol className="space-y-5">
            {items.map((item, index) => (
              <li key={item.code}>
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="min-w-0">
                    <span className="mono-value text-primary mr-2 text-xs">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-foreground font-semibold">
                      {item.code}
                    </span>
                    {item.label !== item.code ? (
                      <span className="text-muted-foreground ml-2">
                        {item.label}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {item.flights} flights · {formatDecimal(item.percentage)}%
                  </span>
                </div>
                <div
                  aria-label={`${item.code}: ${formatDecimal(item.percentage)} percent`}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={clampPercentage(item.percentage)}
                  className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full"
                  role="progressbar"
                >
                  <ProgressFill
                    className="bg-primary h-full rounded-full"
                    value={clampPercentage(item.percentage)}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

export function StatisticsPage() {
  const statisticsQuery = useQuery({
    queryFn: () => services.statistics.getPilotStatistics(),
    queryKey: queryKeys.statistics.pilot,
  });

  if (statisticsQuery.isPending) return <StatisticsLoading />;

  if (statisticsQuery.isError) {
    return (
      <ErrorState
        description="Your pilot activity could not be calculated from the current flight record."
        onRetry={() => void statisticsQuery.refetch()}
        title="Statistics are temporarily unavailable"
      />
    );
  }

  const statistics = statisticsQuery.data;
  const activitySummary = summarizeActivity(statistics.monthlyActivity);
  const topAircraft = highestUsage(statistics.favoriteAircraft);
  const topAirport = highestUsage(statistics.favoriteAirports);

  return (
    <div className="space-y-8">
      <PageHeader
        actions={
          <Badge variant="outline">
            Updated {formatUtcDateTime(statistics.updatedAtUtc)}
          </Badge>
        }
        description="Review completed activity, distance, aircraft preferences, and the airports shaping your pilot record."
        eyebrow="Pilot insights"
        title="Flight statistics"
      />

      <Reveal>
        <section
          aria-label="Pilot statistics totals"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <MetricCard
            detail={`${statistics.completedFlights} completed`}
            icon={Plane}
            label="Total flights"
            value={statistics.totalFlights}
          />
          <MetricCard
            detail={`${formatDecimal(statistics.averageFlightMinutes)} min average`}
            icon={Clock3}
            label="Flight hours"
            value={formatHours(statistics.totalHours)}
          />
          <MetricCard
            detail={`${formatNauticalMiles(statistics.longestFlightNm)} longest`}
            icon={Route}
            label="Distance"
            value={formatNauticalMiles(statistics.totalDistanceNm)}
          />
          <MetricCard
            detail="completed sectors"
            icon={Gauge}
            label="Completion rate"
            value={`${formatDecimal(statistics.completionRate)}%`}
          />
        </section>
      </Reveal>

      {statistics.totalFlights === 0 ? (
        <EmptyState
          description="File and complete a flight to begin building monthly, aircraft, and airport insights."
          icon={ChartNoAxesCombined}
          title="No flight activity yet"
        />
      ) : (
        <>
          <Reveal>
            <section
              aria-labelledby="visualizations-heading"
              className="space-y-5"
            >
              <div>
                <h2
                  className="text-foreground text-xl font-semibold tracking-[-0.025em]"
                  id="visualizations-heading"
                >
                  Activity visualizations
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Charts are paired with the readable summaries and tables
                  below.
                </p>
              </div>
              <StatisticsCharts statistics={statistics} />
            </section>
          </Reveal>

          <Reveal>
            <section aria-labelledby="activity-table-heading">
              <Card>
                <CardHeader>
                  <CardTitle id="activity-table-heading">
                    Monthly activity detail
                  </CardTitle>
                  <CardDescription>
                    {activitySummary.busiestMonth
                      ? `${activitySummary.busiestMonth.label} was the busiest month with ${activitySummary.busiestMonth.flights} filed flights. The six-month window totals ${activitySummary.flights} flights, ${formatHours(activitySummary.hours)}, and ${formatNauticalMiles(activitySummary.distanceNm)}.`
                      : "No monthly activity is available."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Month</TableHead>
                        <TableHead>Flights</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead>Distance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {statistics.monthlyActivity.map((month) => (
                        <TableRow key={month.month}>
                          <TableCell className="font-medium">
                            {month.label}
                          </TableCell>
                          <TableCell>{month.flights}</TableCell>
                          <TableCell>{formatHours(month.hours)}</TableCell>
                          <TableCell>
                            {formatNauticalMiles(month.distanceNm)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </section>
          </Reveal>

          <Reveal>
            <section
              aria-label="Favorite aircraft and airports"
              className="grid gap-6 xl:grid-cols-2"
            >
              <RankedList
                emptyLabel="Complete a flight to establish an aircraft preference."
                items={statistics.favoriteAircraft}
                title={
                  topAircraft
                    ? `Favorite aircraft · ${topAircraft.code}`
                    : "Favorite aircraft"
                }
              />
              <RankedList
                emptyLabel="Complete a flight to establish airport activity."
                items={statistics.favoriteAirports}
                title={
                  topAirport
                    ? `Favorite airports · ${topAirport.code}`
                    : "Favorite airports"
                }
              />
            </section>
          </Reveal>
        </>
      )}
    </div>
  );
}
