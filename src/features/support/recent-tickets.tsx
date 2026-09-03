"use client";

import { useQuery } from "@tanstack/react-query";
import { Inbox, RotateCcw, TicketCheck } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatUtcDateTime } from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";
import { usePublicSession } from "@/components/layout/public-session-context";
import Link from "next/link";

export function RecentTickets() {
  const session = usePublicSession();
  const ticketsQuery = useQuery({
    queryFn: () => services.support.getTickets(),
    queryKey: queryKeys.support.tickets,
    enabled: session.status === "authenticated",
  });

  return (
    <Card>
      <CardHeader>
        <div className="bg-secondary text-secondary-foreground mb-2 flex size-10 items-center justify-center rounded-lg">
          <TicketCheck aria-hidden="true" className="size-5" />
        </div>
        <CardTitle>Your recent support requests</CardTitle>
        <CardDescription>
          Signed-in requests are stored in PostgreSQL and visible to authorized
          network staff.
        </CardDescription>
      </CardHeader>
      <CardContent aria-live="polite">
        {session.status === "guest" ? (
          <EmptyState
            className="min-h-48"
            description="Sign in to see support requests linked to your pilot account."
            icon={Inbox}
            title="Ticket history is available to pilots"
            action={
              <Button asChild variant="outline">
                <Link href="/sign-in?returnTo=%2Fsupport">Sign in</Link>
              </Button>
            }
          />
        ) : ticketsQuery.isPending ? (
          <div
            aria-busy="true"
            aria-label="Loading saved support requests"
            className="space-y-3"
            role="status"
          >
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton className="h-20 rounded-lg" key={index} />
            ))}
          </div>
        ) : ticketsQuery.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Saved requests could not be loaded</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                Browser storage may be unavailable or temporarily inaccessible.
              </p>
              <Button
                onClick={() => void ticketsQuery.refetch()}
                size="sm"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" />
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : ticketsQuery.data.items.length === 0 ? (
          <EmptyState
            className="min-h-48"
            description="Submit a contact request or issue report to create a support reference."
            icon={Inbox}
            title="No saved requests"
          />
        ) : (
          <ul className="divide-border border-border divide-y rounded-lg border">
            {ticketsQuery.data.items.map((ticket) => (
              <li
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                key={ticket.id}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono-value text-primary text-xs font-semibold">
                      {ticket.reference}
                    </span>
                    <Badge variant="outline">
                      {ticket.type === "issue" ? "Issue" : "Contact"}
                    </Badge>
                  </div>
                  <p className="text-foreground mt-2 truncate text-sm font-medium">
                    <Link
                      className="hover:text-primary"
                      href={`/support/tickets/${ticket.id}`}
                    >
                      {ticket.subject}
                    </Link>
                  </p>
                  <time
                    className="text-muted-foreground mt-1 block text-xs"
                    dateTime={ticket.createdAtUtc}
                  >
                    {formatUtcDateTime(ticket.createdAtUtc)}
                  </time>
                </div>
                <StatusBadge
                  className="self-start sm:self-center"
                  label={ticket.status.replace(/([A-Z])/g, " $1")}
                  status={ticket.status}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
