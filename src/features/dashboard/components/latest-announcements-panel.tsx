import { ArrowRight, Megaphone } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnnouncementDto } from "@/contracts";
import { announcementCategoryMeta } from "@/features/announcements";
import { formatUtcDate } from "@/lib/formatters";
import { useMessageCopy } from "@/i18n/message-copy";

export interface LatestAnnouncementsPanelProps {
  announcements: readonly AnnouncementDto[] | undefined;
  error: unknown;
  isPending: boolean;
  onRetry: () => void;
}

export function LatestAnnouncementsPanel({
  announcements,
  error,
  isPending,
  onRetry,
}: LatestAnnouncementsPanelProps) {
  const copy = useMessageCopy();
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-border flex-row items-center justify-between gap-4 border-b">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone aria-hidden="true" className="text-primary size-5" />
            <CardTitle>{copy("Latest announcements")}</CardTitle>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            {copy("Network dispatch briefs.")}
          </p>
        </div>
        <Button
          asChild
          aria-label={copy("View all announcements")}
          size="icon"
          variant="ghost"
        >
          <Link href="/announcements">
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {isPending ? (
          <div
            aria-label={copy("Loading announcements")}
            className="space-y-5 p-5"
            role="status"
          >
            {Array.from({ length: 3 }, (_, index) => (
              <div className="space-y-2" key={index}>
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        ) : error || !announcements ? (
          <ErrorState
            className="m-5"
            description={copy(
              "The network dispatch archive could not be reached.",
            )}
            onRetry={onRetry}
            title={copy("Announcements unavailable")}
          />
        ) : announcements.length === 0 ? (
          <EmptyState
            className="m-5"
            description={copy(
              "New operational and pilot client notices will appear here.",
            )}
            icon={Megaphone}
            title={copy("No announcements published")}
          />
        ) : (
          <ul className="divide-border divide-y">
            {announcements.map((announcement) => {
              const category = announcementCategoryMeta[announcement.category];

              return (
                <li className="p-5" key={announcement.id}>
                  <Badge variant={category.variant}>
                    {category.shortLabel}
                  </Badge>
                  <Link
                    className="text-foreground hover:text-primary focus-visible:ring-ring mt-3 block rounded-sm text-sm leading-6 font-semibold focus-visible:ring-2 focus-visible:outline-none"
                    href={`/announcements/${announcement.slug}`}
                  >
                    {announcement.title}
                  </Link>
                  <div className="text-muted-foreground mt-2 flex items-center justify-between gap-3 text-xs">
                    <time dateTime={announcement.publishedAtUtc}>
                      {formatUtcDate(announcement.publishedAtUtc)}
                    </time>
                    <span>
                      {announcement.readTimeMinutes} {copy("min read")}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
