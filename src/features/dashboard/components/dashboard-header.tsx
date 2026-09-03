import { ArrowRight, CircleCheck, PlaneTakeoff, UserRound } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import type { UserProfileDto } from "@/contracts";
import { useMessageCopy } from "@/i18n/message-copy";

import { getPilotFirstName } from "../lib/dashboard-models";

export interface DashboardHeaderProps {
  user: UserProfileDto;
}

export function DashboardHeader({ user }: DashboardHeaderProps) {
  const copy = useMessageCopy();
  return (
    <Card className="aviation-grid border-primary/20 relative overflow-hidden bg-[linear-gradient(125deg,rgb(16_31_47/0.96),rgb(10_17_27/0.92))]">
      <div
        aria-hidden="true"
        className="bg-primary/8 absolute -top-24 -right-16 size-64 rounded-full blur-3xl"
      />
      <CardContent className="relative p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <Badge variant="info">
              <CircleCheck aria-hidden="true" />
              {copy("Pilot workspace")}
            </Badge>
            <h1 className="text-foreground mt-4 text-2xl font-semibold tracking-[-0.04em] text-balance sm:text-3xl lg:text-4xl">
              {copy("Welcome back")}, {getPilotFirstName(user.displayName)}.
            </h1>
            <p className="text-muted-foreground mt-3 max-w-2xl text-sm leading-6 text-pretty sm:text-base">
              {copy(
                "Your operational record, latest network briefings, and next flight-planning actions are ready below.",
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="border-border bg-background/60 inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm">
                <UserRound aria-hidden="true" className="text-primary size-4" />
                <span className="text-muted-foreground">
                  {copy("Pilot ID")}
                </span>
                <span className="mono-value text-foreground font-semibold">
                  {user.pilotId}
                </span>
              </span>
              <StatusBadge status={user.accountStatus} />
            </div>
          </div>

          <Button asChild className="w-full sm:w-auto" size="lg">
            <Link href="/flight-plan">
              <PlaneTakeoff aria-hidden="true" />
              {copy("File a flight plan")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
