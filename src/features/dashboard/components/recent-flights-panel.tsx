import { ArrowRight, FileClock, PlaneTakeoff, Route } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { TableSkeleton } from "@/components/ui/loading-state";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { FlightDto } from "@/contracts";
import { formatUtcDate } from "@/lib/formatters";
import { useMessageCopy } from "@/i18n/message-copy";

import {
  getFlightDurationLabel,
  getFlightRouteLabel,
} from "../lib/dashboard-models";

export interface RecentFlightsPanelProps {
  error: unknown;
  flights: readonly FlightDto[] | undefined;
  isPending: boolean;
  onRetry: () => void;
}

export function RecentFlightsPanel({
  error,
  flights,
  isPending,
  onRetry,
}: RecentFlightsPanelProps) {
  const copy = useMessageCopy();
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="border-border flex-row items-center justify-between gap-4 border-b">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileClock aria-hidden="true" className="text-primary size-5" />
            <CardTitle>{copy("Recent flights")}</CardTitle>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            {copy("Your latest filed and completed sectors.")}
          </p>
        </div>
        <Button asChild className="shrink-0" variant="ghost">
          <Link aria-label={copy("View flight history")} href="/flight-history">
            <span className="hidden sm:inline">{copy("View history")}</span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {isPending ? (
          <TableSkeleton className="p-5" rows={5} />
        ) : error || !flights ? (
          <ErrorState
            className="m-5"
            description={copy(
              "Recent flight records could not be loaded from AVL Network.",
            )}
            onRetry={onRetry}
            title={copy("Flight history unavailable")}
          />
        ) : flights.length === 0 ? (
          <EmptyState
            action={
              <Button asChild>
                <Link href="/flight-plan">
                  <PlaneTakeoff aria-hidden="true" />
                  {copy("File your first flight plan")}
                </Link>
              </Button>
            }
            className="m-5"
            description={copy(
              "Filed plans and completed sectors will appear here in chronological order.",
            )}
            icon={Route}
            title={copy("No flights recorded yet")}
          />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Callsign</TableHead>
                    <TableHead>Route</TableHead>
                    <TableHead>{copy("Aircraft")}</TableHead>
                    <TableHead>{copy("Filed")}</TableHead>
                    <TableHead>{copy("Duration")}</TableHead>
                    <TableHead>{copy("Status")}</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">{copy("Open flight")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {flights.map((flight) => (
                    <TableRow key={flight.id}>
                      <TableCell className="mono-value font-semibold">
                        {flight.callsign}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="mono-value">{flight.departure}</span>
                          <ArrowRight
                            aria-hidden="true"
                            className="text-muted-foreground size-3.5"
                          />
                          <span className="mono-value">
                            {flight.destination}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="mono-value">
                        {flight.aircraftIcao}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        <time dateTime={flight.filedAtUtc}>
                          {formatUtcDate(flight.filedAtUtc)}
                        </time>
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {getFlightDurationLabel(flight)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={flight.status} />
                      </TableCell>
                      <TableCell>
                        <Button
                          asChild
                          aria-label={`${copy("Open flight")} ${flight.callsign}`}
                          size="icon-sm"
                          variant="ghost"
                        >
                          <Link href={`/flight-history/${flight.id}`}>
                            <ArrowRight aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-border divide-y md:hidden">
              {flights.map((flight) => (
                <li className="p-5" key={flight.id}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="mono-value text-foreground text-sm font-semibold">
                        {flight.callsign}
                      </p>
                      <p className="mono-value text-foreground mt-1 text-lg font-semibold">
                        {getFlightRouteLabel(flight)}
                      </p>
                    </div>
                    <StatusBadge status={flight.status} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">
                        {copy("Aircraft")}
                      </dt>
                      <dd className="mono-value text-foreground mt-1">
                        {flight.aircraftIcao}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {copy("Duration")}
                      </dt>
                      <dd className="text-foreground mt-1">
                        {getFlightDurationLabel(flight)}
                      </dd>
                    </div>
                  </dl>
                  <Button asChild className="mt-4 w-full" variant="outline">
                    <Link href={`/flight-history/${flight.id}`}>
                      {copy("View flight details")}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
