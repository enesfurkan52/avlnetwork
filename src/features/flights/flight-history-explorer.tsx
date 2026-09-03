"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Filter,
  Gauge,
  MapPin,
  Plane,
  Route,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FlightHistorySortField,
  FlightStatus,
  type FlightDto,
} from "@/contracts";
import { getPortalErrorMessage } from "@/features/portal";
import { useMessageCopy } from "@/i18n/message-copy";
import {
  formatHours,
  formatInteger,
  formatMinutes,
  formatNauticalMiles,
  formatUtcDate,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  createFlightHistoryHref,
  hasFlightHistoryFilters,
  type FlightHistoryUrlState,
  toFlightHistoryQuery,
} from "./history-query";

const statusOptions = [
  { label: "All statuses", value: "all" },
  { label: "Filed", value: FlightStatus.Filed },
  { label: "Completed", value: FlightStatus.Completed },
  { label: "Diverted", value: FlightStatus.Diverted },
  { label: "Cancelled", value: FlightStatus.Cancelled },
] as const;

const sortFieldOptions = [
  { label: "Filed date", value: FlightHistorySortField.FiledAt },
  { label: "Callsign", value: FlightHistorySortField.Callsign },
  { label: "Departure", value: FlightHistorySortField.Departure },
  { label: "Destination", value: FlightHistorySortField.Destination },
  { label: "Aircraft", value: FlightHistorySortField.Aircraft },
  { label: "Duration", value: FlightHistorySortField.Duration },
  { label: "Distance", value: FlightHistorySortField.Distance },
  { label: "Status", value: FlightHistorySortField.Status },
] as const;

interface FlightHistoryExplorerProps {
  initialState: FlightHistoryUrlState;
}

function FlightRoute({ flight }: { flight: FlightDto }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="font-mono font-semibold">{flight.departure}</span>
      <span className="bg-border h-px min-w-3 flex-1" />
      <Plane aria-hidden="true" className="text-primary size-3.5 rotate-45" />
      <span className="bg-border h-px min-w-3 flex-1" />
      <span className="font-mono font-semibold">{flight.destination}</span>
    </div>
  );
}

function HistoryMetrics() {
  const l = useMessageCopy();
  const summaryQuery = useQuery({
    queryFn: () => services.flights.getSummary(),
    queryKey: queryKeys.flights.summary,
  });

  if (summaryQuery.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label={l("Loading flight statistics")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        role="status"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32 rounded-xl" key={index} />
        ))}
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        className="min-h-40"
        description={getPortalErrorMessage(summaryQuery.error)}
        onRetry={() => void summaryQuery.refetch()}
        title={l("Flight statistics unavailable")}
      />
    );
  }

  const summary = summaryQuery.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        detail={summary.filedFlights + " " + l("currently filed")}
        icon={Plane}
        label={l("Total flights")}
        value={formatInteger(summary.totalFlights)}
      />
      <MetricCard
        detail={formatInteger(summary.completedFlights) + " " + l("completed")}
        icon={Clock3}
        label={l("Flight hours")}
        value={formatHours(summary.totalHours)}
      />
      <MetricCard
        detail={l("Completed sectors")}
        icon={Route}
        label={l("Distance")}
        value={formatNauticalMiles(summary.totalDistanceNm)}
      />
      <MetricCard
        detail={l("Completed / total")}
        icon={CheckCircle2}
        label={l("Completion rate")}
        value={summary.completionRate.toFixed(1) + "%"}
      />
    </div>
  );
}

function DesktopFlightTable({ flights }: { flights: readonly FlightDto[] }) {
  const l = useMessageCopy();
  return (
    <div className="border-border hidden overflow-hidden rounded-xl border md:block">
      <Table>
        <TableCaption className="sr-only">
          {l("Filtered AVL Network flight history")}
        </TableCaption>
        <TableHeader className="bg-muted/35">
          <TableRow>
            <TableHead>{l("Flight")}</TableHead>
            <TableHead>Route</TableHead>
            <TableHead>Aircraft</TableHead>
            <TableHead>Filed</TableHead>
            <TableHead>{l("Duration")}</TableHead>
            <TableHead>{l("Distance")}</TableHead>
            <TableHead>{l("Status")}</TableHead>
            <TableHead>
              <span className="sr-only">{l("Open details")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {flights.map((flight) => (
            <TableRow key={flight.id}>
              <TableCell>
                <p className="font-mono font-semibold">{flight.callsign}</p>
                <p className="text-muted-foreground mt-1 font-mono text-xs">
                  {flight.flightPlanReference}
                </p>
              </TableCell>
              <TableCell className="min-w-52">
                <FlightRoute flight={flight} />
              </TableCell>
              <TableCell>
                <p className="font-mono font-medium">{flight.aircraftIcao}</p>
                <p className="text-muted-foreground mt-1 font-mono text-xs">
                  {flight.registration ?? l("Not recorded")}
                </p>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatUtcDate(flight.filedAtUtc)}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {flight.durationMinutes === null
                  ? l("Pending")
                  : formatMinutes(flight.durationMinutes)}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {flight.distanceNm === null
                  ? l("Pending")
                  : formatNauticalMiles(flight.distanceNm)}
              </TableCell>
              <TableCell>
                <StatusBadge status={flight.status} />
              </TableCell>
              <TableCell className="text-right">
                <Button asChild size="icon-sm" variant="ghost">
                  <Link
                    aria-label={l("View details for") + " " + flight.callsign}
                    href={"/flight-history/" + flight.id}
                  >
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function MobileFlightCards({ flights }: { flights: readonly FlightDto[] }) {
  const l = useMessageCopy();
  return (
    <div className="space-y-3 md:hidden">
      {flights.map((flight) => (
        <Card key={flight.id}>
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-lg font-semibold">
                  {flight.callsign}
                </p>
                <p className="text-muted-foreground mt-1 font-mono text-xs">
                  {flight.flightPlanReference}
                </p>
              </div>
              <StatusBadge status={flight.status} />
            </div>
            <div className="mt-6">
              <FlightRoute flight={flight} />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-muted-foreground text-xs">Aircraft</dt>
                <dd className="mt-1 font-mono font-medium">
                  {flight.aircraftIcao}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Filed</dt>
                <dd className="mt-1">{formatUtcDate(flight.filedAtUtc)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">
                  {l("Duration")}
                </dt>
                <dd className="mt-1">
                  {flight.durationMinutes === null
                    ? l("Pending")
                    : formatMinutes(flight.durationMinutes)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">
                  {l("Distance")}
                </dt>
                <dd className="mt-1">
                  {flight.distanceNm === null
                    ? l("Pending")
                    : formatNauticalMiles(flight.distanceNm)}
                </dd>
              </div>
            </dl>
            <Button asChild className="mt-5 w-full" variant="outline">
              <Link href={"/flight-history/" + flight.id}>
                {l("View flight details")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function FlightHistoryExplorer({
  initialState,
}: FlightHistoryExplorerProps) {
  const l = useMessageCopy();
  const router = useRouter();
  const [navigationPending, startNavigation] = useTransition();
  const [filters, setFilters] = useState(initialState);
  const query = toFlightHistoryQuery(initialState);
  const historyQuery = useQuery({
    queryFn: () => services.flights.getHistory(query),
    queryKey: queryKeys.flights.history(query),
  });
  const hasFilters = hasFlightHistoryFilters(initialState);

  function navigate(nextState: FlightHistoryUrlState, scroll = false) {
    startNavigation(() => {
      router.replace(createFlightHistoryHref(nextState), { scroll });
    });
  }

  function applyFilters() {
    if (
      filters.dateFrom &&
      filters.dateTo &&
      filters.dateFrom > filters.dateTo
    ) {
      toast.error(l("Review the history date range"), {
        description: l("The start date must be on or before the end date."),
      });
      return;
    }

    navigate({
      ...filters,
      aircraftIcao: filters.aircraftIcao.trim().toLocaleUpperCase("en-US"),
      search: filters.search.trim(),
      page: 1,
    });
  }

  function updatePage(page: number) {
    navigate({ ...initialState, page }, true);
  }

  const result = historyQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild>
            <Link href="/flight-plan">
              {l("File flight plan")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        }
        description={l(
          "Search every recorded sector, refine the operational view, and open the complete flight record.",
        )}
        eyebrow={l("Pilot logbook")}
        title={l("Flight history")}
      />

      <Reveal>
        <HistoryMetrics />
      </Reveal>

      <Reveal>
        <Card>
          <CardHeader className="border-border border-b">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <SlidersHorizontal
                    aria-hidden="true"
                    className="text-primary size-4"
                  />
                  {l("Search and filters")}
                </CardTitle>
                <p className="text-muted-foreground mt-1 text-sm">
                  {l(
                    "Filter by flight identity, status, aircraft, or filed date.",
                  )}
                </p>
              </div>
              {hasFilters ? (
                <Button
                  onClick={() => router.replace("/flight-history")}
                  size="sm"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                  {l("Clear")}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="p-5 sm:p-6">
            <form
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-12"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters();
              }}
            >
              <div className="xl:col-span-4">
                <Label htmlFor="history-search">{l("Search flights")}</Label>
                <div className="relative mt-2">
                  <Search
                    aria-hidden="true"
                    className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                  />
                  <Input
                    className="pl-10"
                    id="history-search"
                    maxLength={80}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        search: event.target.value,
                      }))
                    }
                    placeholder={l("Callsign, airport, registration…")}
                    value={filters.search}
                  />
                </div>
              </div>
              <div className="xl:col-span-2">
                <Label htmlFor="history-status">{l("Status")}</Label>
                <Select
                  onValueChange={(value) =>
                    setFilters((current) => ({
                      ...current,
                      status: value as FlightHistoryUrlState["status"],
                    }))
                  }
                  value={filters.status}
                >
                  <SelectTrigger className="mt-2" id="history-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {l(option.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="xl:col-span-2">
                <Label htmlFor="history-aircraft">Aircraft ICAO</Label>
                <Input
                  autoCapitalize="characters"
                  className="mt-2 font-mono uppercase"
                  id="history-aircraft"
                  maxLength={4}
                  onBlur={(event) =>
                    setFilters((current) => ({
                      ...current,
                      aircraftIcao:
                        event.target.value.toLocaleUpperCase("en-US"),
                    }))
                  }
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      aircraftIcao: event.target.value,
                    }))
                  }
                  placeholder="A21N"
                  spellCheck={false}
                  value={filters.aircraftIcao}
                />
              </div>
              <div className="xl:col-span-2">
                <Label htmlFor="history-from">{l("Filed from")}</Label>
                <Input
                  className="mt-2"
                  id="history-from"
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      dateFrom: event.target.value,
                    }))
                  }
                  type="date"
                  value={filters.dateFrom}
                />
              </div>
              <div className="xl:col-span-2">
                <Label htmlFor="history-to">{l("Filed to")}</Label>
                <Input
                  className="mt-2"
                  id="history-to"
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      dateTo: event.target.value,
                    }))
                  }
                  type="date"
                  value={filters.dateTo}
                />
              </div>
              <div className="grid gap-4 md:col-span-2 md:grid-cols-2 xl:col-span-5">
                <div>
                  <Label htmlFor="history-sort">{l("Sort results by")}</Label>
                  <Select
                    onValueChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        sortBy: value as FlightHistoryUrlState["sortBy"],
                      }))
                    }
                    value={filters.sortBy}
                  >
                    <SelectTrigger className="mt-2" id="history-sort">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sortFieldOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {l(option.label)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="history-direction">{l("Direction")}</Label>
                  <Select
                    onValueChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        sortDirection:
                          value as FlightHistoryUrlState["sortDirection"],
                      }))
                    }
                    value={filters.sortDirection}
                  >
                    <SelectTrigger className="mt-2" id="history-direction">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">
                        {l("Descending · high to low / Z–A")}
                      </SelectItem>
                      <SelectItem value="asc">
                        {l("Ascending · low to high / A–Z")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-end md:col-span-2 xl:col-span-7 xl:justify-end">
                <Button
                  className="w-full sm:w-auto"
                  disabled={navigationPending}
                  type="submit"
                >
                  <Filter aria-hidden="true" />
                  {navigationPending ? l("Applying…") : l("Apply filters")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Reveal>

      <Reveal>
        <section aria-labelledby="history-results-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                className="text-lg font-semibold tracking-tight"
                id="history-results-heading"
              >
                {l("Flight records")}
              </h2>
              <p
                aria-live="polite"
                className="text-muted-foreground mt-1 text-sm"
              >
                {result
                  ? formatInteger(result.totalCount) +
                    (result.totalCount === 1
                      ? " " + l("result")
                      : " " + l("results"))
                  : l("Loading results")}
              </p>
            </div>
            {hasFilters ? (
              <span className="border-primary/20 bg-primary/8 text-primary inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold">
                <Filter aria-hidden="true" className="size-3.5" />
                {l("Filtered view")}
              </span>
            ) : null}
          </div>

          {historyQuery.isPending ? (
            <div
              aria-busy="true"
              aria-label={l("Loading flight history")}
              className="space-y-2"
              role="status"
            >
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton className="h-16 rounded-lg" key={index} />
              ))}
            </div>
          ) : historyQuery.isError ? (
            <ErrorState
              description={getPortalErrorMessage(historyQuery.error)}
              onRetry={() => void historyQuery.refetch()}
              title={l("Flight history unavailable")}
            />
          ) : historyQuery.data.items.length === 0 ? (
            <EmptyState
              action={
                hasFilters ? (
                  <Button
                    onClick={() => router.replace("/flight-history")}
                    variant="outline"
                  >
                    {l("Clear filters")}
                  </Button>
                ) : (
                  <Button asChild>
                    <Link href="/flight-plan">
                      {l("File your first flight plan")}
                    </Link>
                  </Button>
                )
              }
              description={
                hasFilters
                  ? l(
                      "No recorded flight matches the current search and filters.",
                    )
                  : l(
                      "Filed and completed sectors will appear here in chronological order.",
                    )
              }
              icon={hasFilters ? Search : Plane}
              title={
                hasFilters
                  ? l("No matching flights")
                  : l("No flight history yet")
              }
            />
          ) : (
            <>
              <DesktopFlightTable flights={historyQuery.data.items} />
              <MobileFlightCards flights={historyQuery.data.items} />
              <nav
                aria-label={l("Flight history pagination")}
                className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-muted-foreground text-center text-sm sm:text-left">
                  {l("Page")}{" "}
                  <span className="text-foreground font-mono font-semibold">
                    {historyQuery.data.page}
                  </span>{" "}
                  {l("of")}{" "}
                  <span className="text-foreground font-mono font-semibold">
                    {Math.max(1, historyQuery.data.totalPages)}
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    disabled={
                      !historyQuery.data.hasPreviousPage || navigationPending
                    }
                    onClick={() => updatePage(historyQuery.data.page - 1)}
                    variant="outline"
                  >
                    <ChevronLeft aria-hidden="true" />
                    {l("Previous")}
                  </Button>
                  <Button
                    disabled={
                      !historyQuery.data.hasNextPage || navigationPending
                    }
                    onClick={() => updatePage(historyQuery.data.page + 1)}
                    variant="outline"
                  >
                    {l("Next")}
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              </nav>
            </>
          )}
        </section>
      </Reveal>

      <div className="text-muted-foreground border-border flex flex-wrap gap-x-5 gap-y-2 border-t pt-5 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="size-3.5" />
          {l("Dates shown in UTC")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-3.5" />
          {l("Distances shown in nautical miles")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Gauge aria-hidden="true" className="size-3.5" />
          {l("Performance uses feet and knots")}
        </span>
      </div>
    </div>
  );
}
