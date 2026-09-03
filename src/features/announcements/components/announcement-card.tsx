import { ArrowRight, CalendarDays, Clock3, Pin } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AnnouncementDto } from "@/contracts";
import { formatUtcDate } from "@/lib/formatters";

import { announcementCategoryMeta } from "../data/category-meta";

export interface AnnouncementCardProps {
  announcement: AnnouncementDto;
}

export function AnnouncementCard({ announcement }: AnnouncementCardProps) {
  const category = announcementCategoryMeta[announcement.category];

  return (
    <article className="h-full">
      <Card className="surface-interactive group flex h-full flex-col overflow-hidden">
        <div className="from-primary/70 via-primary/15 h-0.5 bg-gradient-to-r to-transparent" />
        <CardHeader>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant={category.variant}>{category.label}</Badge>
            {announcement.featured ? (
              <Badge variant="outline">
                <Pin aria-hidden="true" />
                Featured
              </Badge>
            ) : null}
          </div>
          <CardTitle className="text-lg leading-7 tracking-[-0.02em] sm:text-xl">
            <Link
              className="decoration-primary/50 focus-visible:ring-ring rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
              href={`/announcements/${announcement.slug}`}
            >
              {announcement.title}
            </Link>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1">
          <p className="text-muted-foreground text-sm leading-6">
            {announcement.excerpt}
          </p>
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              <time dateTime={announcement.publishedAtUtc}>
                {formatUtcDate(announcement.publishedAtUtc)}
              </time>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 aria-hidden="true" className="size-3.5" />
              {announcement.readTimeMinutes} min read
            </span>
          </div>
          <Link
            aria-label={`Read ${announcement.title}`}
            className="text-primary hover:text-primary/80 focus-visible:ring-ring inline-flex min-h-9 items-center gap-1.5 self-start rounded-md text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none sm:self-auto"
            href={`/announcements/${announcement.slug}`}
          >
            Read briefing
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </CardFooter>
      </Card>
    </article>
  );
}
