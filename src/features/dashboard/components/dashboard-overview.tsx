"use client";

import { useQuery } from "@tanstack/react-query";
import { Scale, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";
import { usePortalSession } from "@/features/portal";

import { DashboardHeader } from "./dashboard-header";
import { DashboardMetrics } from "./dashboard-metrics";
import { LatestAnnouncementsPanel } from "./latest-announcements-panel";
import { QuickActions } from "./quick-actions";
import { RecentFlightsPanel } from "./recent-flights-panel";

export function DashboardOverview() {
  const legal = useTranslations("Legal");
  const { user } = usePortalSession();
  const statisticsQuery = useQuery({
    queryFn: () => services.statistics.getPilotStatistics(),
    queryKey: queryKeys.statistics.pilot,
    refetchOnWindowFocus: true,
  });
  const recentFlightsQuery = useQuery({
    queryFn: () => services.flights.getRecent(5),
    queryKey: queryKeys.flights.recent(5),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  const announcementsQuery = useQuery({
    queryFn: () => services.announcements.getLatest(3),
    queryKey: queryKeys.announcements.latest(3),
  });

  return (
    <div className="space-y-8">
      <Reveal amount={0.05}>
        <DashboardHeader user={user} />
      </Reveal>

      <Reveal>
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </div>
            <p className="text-primary font-mono text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
              {legal("dashboardEyebrow")}
            </p>
            <CardTitle>{legal("dashboardTitle")}</CardTitle>
            <CardDescription>{legal("dashboardDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/privacy">
                <ShieldCheck aria-hidden="true" />
                {legal("readPrivacy")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/terms">
                <Scale aria-hidden="true" />
                {legal("readTerms")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </Reveal>

      <Reveal>
        <DashboardMetrics
          error={statisticsQuery.error}
          isPending={statisticsQuery.isPending}
          onRetry={() => void statisticsQuery.refetch()}
          statistics={statisticsQuery.data}
        />
      </Reveal>

      <Reveal className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,0.8fr)]">
        <RecentFlightsPanel
          error={recentFlightsQuery.error}
          flights={recentFlightsQuery.data}
          isPending={recentFlightsQuery.isPending}
          onRetry={() => void recentFlightsQuery.refetch()}
        />
        <LatestAnnouncementsPanel
          announcements={announcementsQuery.data}
          error={announcementsQuery.error}
          isPending={announcementsQuery.isPending}
          onRetry={() => void announcementsQuery.refetch()}
        />
      </Reveal>

      <Reveal>
        <QuickActions />
      </Reveal>
    </div>
  );
}
