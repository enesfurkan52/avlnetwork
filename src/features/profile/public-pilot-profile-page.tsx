"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock3,
  Gauge,
  Plane,
  Route,
  Settings,
  ShieldCheck,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Reveal } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatDecimal,
  formatHours,
  formatMinutes,
  formatNauticalMiles,
  formatUtcDate,
  formatUtcDateTime,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { getInitials } from "@/lib/utils";
import { services } from "@/services";

import { simulatorName } from "./profile-models";

const StatisticsCharts = dynamic(
  () =>
    import("@/features/statistics/statistics-charts").then(
      (module) => module.StatisticsCharts,
    ),
  {
    loading: () => <Skeleton className="h-96 rounded-xl" />,
  },
);

function LoadingProfile() {
  return (
    <div aria-busy="true" className="space-y-8" role="status">
      <Skeleton className="h-36 rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton className="h-32 rounded-xl" key={index} />
        ))}
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

export function PublicPilotProfilePage({ pilotId }: { pilotId: string }) {
  const t = useTranslations("PublicPilotProfile");
  const profileQuery = useQuery({
    queryFn: () => services.users.getPublicPilotProfile(pilotId),
    queryKey: queryKeys.users.publicProfile(pilotId),
    staleTime: 30_000,
  });

  if (profileQuery.isPending) return <LoadingProfile />;

  if (profileQuery.isError) {
    return (
      <ErrorState
        description={t("unavailableDescription")}
        onRetry={() => void profileQuery.refetch()}
        title={t("unavailableTitle")}
      />
    );
  }

  const profile = profileQuery.data;
  const statistics = profile.statistics;
  return (
    <div className="space-y-8">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/radar">{t("backToRadar")}</Link>
            </Button>
            {profile.isOwnProfile ? (
              <Button asChild variant="outline">
                <Link href="/settings">
                  <Settings aria-hidden="true" />
                  {t("manageProfile")}
                </Link>
              </Button>
            ) : null}
          </div>
        }
        description={t("description")}
        eyebrow={t("eyebrow")}
        title={t("title")}
      />

      <Reveal>
        <Card className="aviation-grid border-primary/20 overflow-hidden bg-[linear-gradient(125deg,rgb(16_31_47/0.96),rgb(10_17_27/0.92))]">
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <Avatar className="border-primary/25 size-20 sm:size-24">
                {profile.avatarUrl ? (
                  <AvatarImage
                    alt={t("avatarAlt", { name: profile.displayName })}
                    src={profile.avatarUrl}
                  />
                ) : null}
                <AvatarFallback className="bg-primary/10 text-primary text-xl sm:text-2xl">
                  {getInitials(profile.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">
                    <ShieldCheck aria-hidden="true" className="size-3.5" />
                    {t("verifiedPilot")}
                  </Badge>
                  <Badge variant="outline">
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    {t("memberSince", {
                      date: formatUtcDate(profile.joinedAtUtc),
                    })}
                  </Badge>
                </div>
                <h2 className="text-foreground mt-4 truncate text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
                  {profile.displayName}
                </h2>
                <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  <span>
                    {t("pilotId")}{" "}
                    <strong className="mono-value text-foreground ml-1">
                      {profile.pilotId}
                    </strong>
                  </span>
                  <span>
                    {t("simulator")}{" "}
                    <strong className="text-foreground ml-1">
                      {simulatorName(profile.preferredSimulator)}
                    </strong>
                  </span>
                </div>
                <p className="text-muted-foreground mt-4 max-w-3xl text-sm leading-6">
                  {profile.bio ?? t("noBio")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </Reveal>

      {statistics ? (
        <>
          <Reveal>
            <section
              aria-label={t("statisticsLabel")}
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              <MetricCard
                detail={t("completedFlights", {
                  count: statistics.completedFlights,
                })}
                icon={Plane}
                label={t("totalFlights")}
                value={statistics.totalFlights}
              />
              <MetricCard
                detail={t("averageDuration", {
                  duration: formatMinutes(statistics.averageFlightMinutes),
                })}
                icon={Clock3}
                label={t("flightHours")}
                value={formatHours(statistics.totalHours)}
              />
              <MetricCard
                detail={t("longestFlight", {
                  distance: formatNauticalMiles(statistics.longestFlightNm),
                })}
                icon={Route}
                label={t("distance")}
                value={formatNauticalMiles(statistics.totalDistanceNm)}
              />
              <MetricCard
                detail={t("completedSectors")}
                icon={Gauge}
                label={t("completionRate")}
                value={`${formatDecimal(statistics.completionRate)}%`}
              />
              <MetricCard
                detail={t("favoriteAircraft")}
                icon={Plane}
                label={t("topAircraft")}
                value={statistics.favoriteAircraft[0]?.code ?? "—"}
              />
              <MetricCard
                detail={t("favoriteAirport")}
                icon={Route}
                label={t("topAirport")}
                value={statistics.favoriteAirports[0]?.code ?? "—"}
              />
            </section>
          </Reveal>
          {statistics.totalFlights > 0 ? (
            <Reveal>
              <section aria-labelledby="public-pilot-activity">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      className="text-foreground text-xl font-semibold tracking-[-0.025em]"
                      id="public-pilot-activity"
                    >
                      {t("activity")}
                    </h2>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {t("activityDescription")}
                    </p>
                  </div>
                  <Badge variant="outline">
                    {t("updated", {
                      date: formatUtcDateTime(statistics.updatedAtUtc),
                    })}
                  </Badge>
                </div>
                <StatisticsCharts statistics={statistics} />
              </section>
            </Reveal>
          ) : (
            <EmptyState
              description={t("noStatisticsDescription")}
              icon={Plane}
              title={t("noStatisticsTitle")}
            />
          )}
        </>
      ) : (
        <Alert variant="info">
          <ShieldCheck aria-hidden="true" />
          <AlertTitle>{t("statisticsPrivateTitle")}</AlertTitle>
          <AlertDescription>
            {t("statisticsPrivateDescription")}
          </AlertDescription>
        </Alert>
      )}

      <Reveal>
        <section aria-labelledby="public-pilot-history">
          <div className="mb-5">
            <h2
              className="text-foreground text-xl font-semibold tracking-[-0.025em]"
              id="public-pilot-history"
            >
              {t("recentFlights")}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("recentFlightsDescription")}
            </p>
          </div>
          {profile.recentFlights === null ? (
            <Alert variant="info">
              <ShieldCheck aria-hidden="true" />
              <AlertTitle>{t("historyPrivateTitle")}</AlertTitle>
              <AlertDescription>
                {t("historyPrivateDescription")}
              </AlertDescription>
            </Alert>
          ) : profile.recentFlights.length === 0 ? (
            <EmptyState
              description={t("noFlightsDescription")}
              icon={Route}
              title={t("noFlightsTitle")}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {profile.recentFlights.map((flight, index) => (
                <Card
                  key={`${flight.callsign}-${flight.completedAtUtc}-${index}`}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <CardTitle className="mono-value">
                          {flight.callsign}
                        </CardTitle>
                        <CardDescription>
                          {flight.departure} → {flight.destination}
                        </CardDescription>
                      </div>
                      <Badge
                        variant={
                          flight.status === "completed" ? "success" : "warning"
                        }
                      >
                        {flight.status === "completed"
                          ? t("completed")
                          : t("diverted")}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                    <div>
                      <p className="text-muted-foreground text-xs">
                        {t("aircraft")}
                      </p>
                      <p className="mono-value mt-1 font-semibold">
                        {flight.aircraftIcao}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        {t("airline")}
                      </p>
                      <p className="mono-value mt-1 font-semibold">
                        {flight.airlineIcao ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        {t("duration")}
                      </p>
                      <p className="mt-1 font-semibold">
                        {flight.durationMinutes === null
                          ? "—"
                          : formatMinutes(flight.durationMinutes)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        {t("distance")}
                      </p>
                      <p className="mt-1 font-semibold">
                        {flight.distanceNm === null
                          ? "—"
                          : formatNauticalMiles(flight.distanceNm)}
                      </p>
                    </div>
                    <p className="text-muted-foreground col-span-2 text-xs sm:col-span-4">
                      {formatUtcDateTime(flight.completedAtUtc)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </Reveal>
    </div>
  );
}
