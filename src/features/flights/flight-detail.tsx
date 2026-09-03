"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CircleDot,
  Clock3,
  Gauge,
  MapPin,
  Plane,
  Route,
  Send,
} from "lucide-react";
import Link from "next/link";

import { Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import type { FlightDto } from "@/contracts";
import { getPortalErrorMessage } from "@/features/portal";
import { useMessageCopy } from "@/i18n/message-copy";
import {
  formatInteger,
  formatMinutes,
  formatNauticalMiles,
  formatUtcDateTime,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { isApiProblemError } from "@/services/api-error";
import { services } from "@/services";

interface FlightDetailProps {
  id: string;
}

function FlightDetailSkeleton() {
  const l = useMessageCopy();
  return (
    <div
      aria-busy="true"
      aria-label={l("Loading flight details")}
      className="space-y-6"
      role="status"
    >
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

function RouteOverview({ flight }: { flight: FlightDto }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-border bg-muted/25 border-b px-5 py-3 sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground font-mono text-xs font-semibold tracking-[0.12em] uppercase">
            {flight.flightPlanReference}
          </p>
          <StatusBadge status={flight.status} />
        </div>
      </div>
      <CardContent className="p-5 sm:p-7">
        <div className="grid items-center gap-6 sm:grid-cols-[1fr_minmax(8rem,1.4fr)_1fr]">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Departure
            </p>
            <p className="mt-2 font-mono text-4xl font-semibold tracking-tight">
              {flight.departure}
            </p>
          </div>
          <div className="text-primary flex items-center gap-3">
            <span className="to-primary/55 h-px flex-1 bg-gradient-to-r from-transparent" />
            <Plane aria-hidden="true" className="size-5 rotate-45" />
            <span className="from-primary/55 h-px flex-1 bg-gradient-to-r to-transparent" />
          </div>
          <div className="sm:text-right">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Destination
            </p>
            <p className="mt-2 font-mono text-4xl font-semibold tracking-tight">
              {flight.destination}
            </p>
          </div>
        </div>
        <dl className="border-border bg-border mt-7 grid gap-px overflow-hidden rounded-lg border sm:grid-cols-4">
          {[
            ["Callsign", flight.callsign],
            ["Aircraft", flight.aircraftIcao],
            [
              "Altitude",
              "FL" +
                Math.round(flight.cruiseAltitudeFt / 100)
                  .toString()
                  .padStart(3, "0"),
            ],
            ["Speed", formatInteger(flight.cruiseSpeedKts) + " kt"],
          ].map(([label, value]) => (
            <div className="bg-card px-4 py-4" key={label}>
              <dt className="text-muted-foreground text-xs">{label}</dt>
              <dd className="mt-1.5 font-mono font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function FlightTimeline({ flight }: { flight: FlightDto }) {
  const l = useMessageCopy();
  const events = [
    {
      label: l("Flight plan filed"),
      time: flight.filedAtUtc,
      icon: Send,
    },
    {
      label: l("Departure recorded"),
      time: flight.departedAtUtc,
      icon: Plane,
    },
    {
      label: l("Arrival recorded"),
      time: flight.arrivedAtUtc,
      icon: MapPin,
    },
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l("Flight timeline")}</CardTitle>
        <CardDescription>
          {l("Recorded operational milestones, displayed in UTC.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="relative space-y-0">
          {events.map(({ icon: Icon, label, time }, index) => (
            <li className="relative flex gap-4 pb-7 last:pb-0" key={label}>
              {index < events.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="bg-border absolute top-9 bottom-0 left-[1.125rem] w-px"
                />
              ) : null}
              <span
                className={
                  "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border " +
                  (time
                    ? "border-success/25 bg-success/10 text-success"
                    : "border-border bg-muted text-muted-foreground")
                }
              >
                {time ? (
                  <Icon aria-hidden="true" className="size-4" />
                ) : (
                  <CircleDot aria-hidden="true" className="size-4" />
                )}
              </span>
              <div className="pt-0.5">
                <p className="text-sm font-semibold">{label}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {time ? formatUtcDateTime(time) : l("Not recorded")}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function OperationalDetails({ flight }: { flight: FlightDto }) {
  const l = useMessageCopy();
  const details = [
    ["Airline ICAO", flight.airlineIcao ?? l("Not specified")],
    [l("Registration"), flight.registration ?? l("Not specified")],
    ["Alternate", flight.alternate ?? l("Not specified")],
    [
      l("Duration"),
      flight.durationMinutes === null
        ? l("Pending")
        : formatMinutes(flight.durationMinutes),
    ],
    [
      l("Distance"),
      flight.distanceNm === null
        ? l("Pending")
        : formatNauticalMiles(flight.distanceNm),
    ],
    ["Filed", formatUtcDateTime(flight.filedAtUtc)],
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l("Operational details")}</CardTitle>
        <CardDescription>
          {l("Aircraft, diversion, timing, and distance information.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground text-xs font-medium">
                {label}
              </dt>
              <dd className="mt-1.5 text-sm font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function FlightDetail({ id }: FlightDetailProps) {
  const l = useMessageCopy();
  const flightQuery = useQuery({
    queryFn: () => services.flights.getById(id),
    queryKey: queryKeys.flights.detail(id),
  });

  if (flightQuery.isPending) {
    return <FlightDetailSkeleton />;
  }

  if (flightQuery.isError) {
    const notFound =
      isApiProblemError(flightQuery.error) &&
      flightQuery.error.problem.status === 404;

    if (notFound) {
      return (
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link href="/flight-history">
                <ArrowLeft aria-hidden="true" />
                {l("Return to flight history")}
              </Link>
            </Button>
          }
          description={l(
            "This record may have been removed, reset, or belong to another pilot.",
          )}
          icon={Route}
          title={l("Flight record not found")}
        />
      );
    }

    return (
      <ErrorState
        description={getPortalErrorMessage(flightQuery.error)}
        onRetry={() => void flightQuery.refetch()}
        title={l("Flight details unavailable")}
      />
    );
  }

  const flight = flightQuery.data;
  return (
    <div className="space-y-6">
      <Button asChild size="sm" variant="ghost">
        <Link href="/flight-history">
          <ArrowLeft aria-hidden="true" />
          {l("Back to flight history")}
        </Link>
      </Button>

      <PageHeader
        actions={<StatusBadge status={flight.status} />}
        description={
          "Filed " +
          formatUtcDateTime(flight.filedAtUtc) +
          " · " +
          flight.flightPlanReference
        }
        eyebrow={l("Flight record")}
        title={
          flight.callsign +
          " · " +
          flight.departure +
          " " +
          l("to") +
          " " +
          flight.destination
        }
      />

      <Reveal>
        <RouteOverview flight={flight} />
      </Reveal>

      <Reveal className="grid items-start gap-6 lg:grid-cols-2">
        <FlightTimeline flight={flight} />
        <OperationalDetails flight={flight} />
      </Reveal>

      <Reveal>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Route aria-hidden="true" className="text-primary size-4" />
              {l("Filed route")}
            </CardTitle>
            <CardDescription>
              {l("The normalized routing submitted with this flight plan.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="border-border bg-background/60 overflow-x-auto rounded-lg border p-4 font-mono text-sm leading-7">
              {flight.route}
            </p>
          </CardContent>
        </Card>
      </Reveal>

      <Reveal>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock
                aria-hidden="true"
                className="text-primary size-4"
              />
              {l("Flight remarks")}
            </CardTitle>
            <CardDescription>
              {l("Operational notes recorded at filing time.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground font-mono text-sm leading-7 whitespace-pre-wrap">
              {flight.remarks || l("No remarks were filed for this flight.")}
            </p>
          </CardContent>
        </Card>
      </Reveal>

      <Reveal className="text-muted-foreground border-border grid gap-3 border-t pt-5 text-xs sm:grid-cols-3">
        <span className="inline-flex items-center gap-2">
          <Clock3 aria-hidden="true" className="size-3.5" />
          {l("Times shown in UTC")}
        </span>
        <span className="inline-flex items-center gap-2">
          <Gauge aria-hidden="true" className="size-3.5" />
          {l("Altitude in feet, speed in knots")}
        </span>
        <span className="inline-flex items-center gap-2">
          <Check aria-hidden="true" className="size-3.5" />
          {l("Record status included in every view")}
        </span>
      </Reveal>
    </div>
  );
}
