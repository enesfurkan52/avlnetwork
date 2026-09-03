"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CalendarDays,
  Compass,
  Globe2,
  LockKeyhole,
  Mail,
  Medal,
  Plane,
  Route,
  Settings,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { ProgressFill, Reveal } from "@/components/motion";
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
import { StatusBadge } from "@/components/ui/status-badge";
import type { AchievementDto } from "@/contracts";
import { usePortalSession } from "@/features/portal";
import {
  formatDecimal,
  formatHours,
  formatNauticalMiles,
  formatUtcDate,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { getInitials } from "@/lib/utils";
import { services } from "@/services";

import {
  achievementProgress,
  countryName,
  simulatorName,
} from "./profile-models";

const achievementIcons: Record<AchievementDto["icon"], LucideIcon> = {
  award: Award,
  compass: Compass,
  globe: Globe2,
  medal: Medal,
  plane: Plane,
  route: Route,
};

function ProfileHero() {
  const { user } = usePortalSession();

  return (
    <Card className="aviation-grid border-primary/20 overflow-hidden bg-[linear-gradient(125deg,rgb(16_31_47/0.96),rgb(10_17_27/0.92))]">
      <CardContent className="p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <Avatar className="border-primary/25 size-20 sm:size-24">
            {user.avatarUrl ? (
              <AvatarImage
                alt={`${user.displayName} profile`}
                src={user.avatarUrl}
              />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-primary text-xl sm:text-2xl">
              {getInitials(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={user.accountStatus} />
              <Badge variant="outline">
                Pilot since {formatUtcDate(user.joinedAtUtc)}
              </Badge>
            </div>
            <h2 className="text-foreground mt-4 truncate text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
              {user.displayName}
            </h2>
            <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <span>
                Pilot ID{" "}
                <strong className="mono-value text-foreground ml-1">
                  {user.pilotId}
                </strong>
              </span>
              <span>
                Callsign{" "}
                <strong className="mono-value text-foreground ml-1">
                  {user.publicCallsign}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function IdentityDetails() {
  const { user } = usePortalSession();

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
            <UserRound aria-hidden="true" className="size-5" />
          </div>
          <CardTitle>Public pilot identity</CardTitle>
          <CardDescription>
            Information used in network-facing examples and activity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-border border-border divide-y rounded-lg border">
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground text-sm">Display name</dt>
              <dd className="text-foreground text-sm font-medium">
                {user.displayName}
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground text-sm">Public callsign</dt>
              <dd className="mono-value text-foreground text-sm font-semibold">
                {user.publicCallsign}
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground text-sm">Simulator</dt>
              <dd className="text-foreground text-sm font-medium">
                {simulatorName(user.preferredSimulator)}
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground text-sm">Pilot bio</dt>
              <dd className="text-foreground text-sm leading-6">
                {user.bio ?? "No public bio has been added."}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="bg-secondary text-secondary-foreground mb-2 flex size-10 items-center justify-center rounded-lg">
            <LockKeyhole aria-hidden="true" className="size-5" />
          </div>
          <CardTitle>Private account information</CardTitle>
          <CardDescription>
            These details remain account-only regardless of privacy settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="info">
            <ShieldCheck aria-hidden="true" />
            <AlertTitle>Your real name is never public</AlertTitle>
            <AlertDescription>
              Profile discovery can expose your display identity, but never your
              registered real name or email address.
            </AlertDescription>
          </Alert>
          <dl className="divide-border border-border divide-y rounded-lg border">
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <LockKeyhole aria-hidden="true" className="size-3.5" /> Real
                name
              </dt>
              <dd className="text-foreground text-sm font-medium">
                {user.realName}
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <Mail aria-hidden="true" className="size-3.5" /> Email
              </dt>
              <dd className="text-foreground text-sm font-medium break-all">
                {user.email}
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <Globe2 aria-hidden="true" className="size-3.5" /> Country
              </dt>
              <dd className="text-foreground text-sm font-medium">
                {countryName(user.countryCode)} ({user.countryCode})
              </dd>
            </div>
            <div className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <CalendarDays aria-hidden="true" className="size-3.5" /> Last
                activity
              </dt>
              <dd className="text-foreground text-sm font-medium">
                {formatUtcDate(user.lastSeenAtUtc)} UTC
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function ProfileStatistics() {
  const statisticsQuery = useQuery({
    queryFn: () => services.statistics.getPilotStatistics(),
    queryKey: queryKeys.statistics.pilot,
  });

  if (statisticsQuery.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading profile flight statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        role="status"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32 rounded-xl" key={index} />
        ))}
      </div>
    );
  }

  if (statisticsQuery.isError) {
    return (
      <ErrorState
        className="min-h-56"
        description="Flight totals could not be added to your profile."
        onRetry={() => void statisticsQuery.refetch()}
        title="Profile statistics are unavailable"
      />
    );
  }

  const statistics = statisticsQuery.data;
  return (
    <section aria-labelledby="profile-statistics-heading">
      <h2
        className="text-foreground mb-5 text-xl font-semibold tracking-[-0.025em]"
        id="profile-statistics-heading"
      >
        Flight record
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          detail={`${statistics.completedFlights} completed`}
          icon={Plane}
          label="Flights"
          value={statistics.totalFlights}
        />
        <MetricCard
          icon={Medal}
          label="Hours"
          value={formatHours(statistics.totalHours)}
        />
        <MetricCard
          icon={Route}
          label="Distance"
          value={formatNauticalMiles(statistics.totalDistanceNm)}
        />
        <MetricCard
          icon={ShieldCheck}
          label="Completion"
          value={`${formatDecimal(statistics.completionRate)}%`}
        />
      </div>
    </section>
  );
}

function Achievements() {
  const achievementsQuery = useQuery({
    queryFn: () => services.users.getAchievements(),
    queryKey: queryKeys.users.achievements,
  });

  if (achievementsQuery.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading achievements"
        className="grid gap-4 md:grid-cols-2"
        role="status"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-52 rounded-xl" key={index} />
        ))}
      </div>
    );
  }

  if (achievementsQuery.isError) {
    return (
      <ErrorState
        className="min-h-56"
        description="Achievement progress could not be loaded."
        onRetry={() => void achievementsQuery.refetch()}
        title="Achievements are unavailable"
      />
    );
  }

  if (achievementsQuery.data.length === 0) {
    return (
      <EmptyState
        description="Achievement milestones will appear as your flight record develops."
        icon={Award}
        title="No achievements available"
      />
    );
  }

  return (
    <section aria-labelledby="achievements-heading">
      <div className="mb-5">
        <h2
          className="text-foreground text-xl font-semibold tracking-[-0.025em]"
          id="achievements-heading"
        >
          Achievements
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Earned milestones and progress toward the next operational landmark.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {achievementsQuery.data.map((achievement) => {
          const Icon = achievementIcons[achievement.icon];
          const progress = achievementProgress(achievement);
          const earned = achievement.earnedAtUtc !== null;
          return (
            <Card
              className={earned ? "border-success/20" : undefined}
              key={achievement.id}
            >
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <span
                    className={
                      earned
                        ? "bg-success/10 text-success flex size-11 items-center justify-center rounded-xl"
                        : "bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-xl"
                    }
                  >
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <Badge variant={earned ? "success" : "outline"}>
                    {earned ? "Earned" : "In progress"}
                  </Badge>
                </div>
                <h3 className="text-foreground mt-5 font-semibold">
                  {achievement.title}
                </h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  {achievement.description}
                </p>
                {achievement.earnedAtUtc ? (
                  <p className="text-muted-foreground mt-4 text-xs">
                    Earned {formatUtcDate(achievement.earnedAtUtc)} UTC
                  </p>
                ) : (
                  <div className="mt-5">
                    <div className="text-muted-foreground mb-2 flex items-center justify-between text-xs">
                      <span>
                        {achievement.progress} of {achievement.target}
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div
                      aria-label={`${achievement.title} progress`}
                      aria-valuemax={100}
                      aria-valuemin={0}
                      aria-valuenow={progress}
                      className="bg-muted h-2 overflow-hidden rounded-full"
                      role="progressbar"
                    >
                      <ProgressFill
                        className="bg-primary h-full rounded-full"
                        value={progress}
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export function ProfilePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        actions={
          <Button asChild variant="outline">
            <Link href="/settings">
              <Settings aria-hidden="true" />
              Manage profile
            </Link>
          </Button>
        }
        description="Review the public pilot identity, private account details, flight record, and milestones attached to your AVL Pilot ID."
        eyebrow="Pilot profile"
        title="Your network identity"
      />
      <Reveal>
        <ProfileHero />
      </Reveal>
      <Reveal>
        <IdentityDetails />
      </Reveal>
      <Reveal>
        <ProfileStatistics />
      </Reveal>
      <Reveal>
        <Achievements />
      </Reveal>
    </div>
  );
}
