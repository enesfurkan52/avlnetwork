import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Download,
  Headphones,
  UserRound,
} from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout";
import { Reveal, RevealGroup } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AnnouncementDto } from "@/contracts";
import { formatUtcDate } from "@/lib/formatters";

import { announcementCategoryMeta } from "../data/category-meta";

export interface AnnouncementDetailProps {
  announcement: AnnouncementDto;
  related: readonly AnnouncementDto[];
}

export function AnnouncementDetail({
  announcement,
  related,
}: AnnouncementDetailProps) {
  const category = announcementCategoryMeta[announcement.category];

  return (
    <PageContainer>
      <Reveal amount={0.05}>
        <nav aria-label="Breadcrumb" className="mb-8">
          <ol className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
            <li>
              <Link
                className="hover:text-foreground focus-visible:ring-ring inline-flex min-h-10 items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:outline-none"
                href="/announcements"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Announcements
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li
              aria-current="page"
              className="text-foreground max-w-64 truncate"
            >
              {announcement.title}
            </li>
          </ol>
        </nav>
      </Reveal>

      <article>
        <Reveal>
          <header className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={category.variant}>{category.label}</Badge>
              {announcement.featured ? (
                <Badge variant="outline">Featured briefing</Badge>
              ) : null}
            </div>
            <h1 className="text-foreground mt-5 text-3xl leading-[1.12] font-semibold tracking-[-0.04em] text-balance sm:text-4xl lg:text-5xl">
              {announcement.title}
            </h1>
            <p className="text-muted-foreground mt-5 max-w-3xl text-base leading-7 text-pretty sm:text-lg sm:leading-8">
              {announcement.excerpt}
            </p>
            <div className="border-border text-muted-foreground mt-7 flex flex-wrap gap-x-6 gap-y-3 border-y py-4 text-sm">
              <span className="inline-flex items-center gap-2">
                <UserRound aria-hidden="true" className="text-primary size-4" />
                {announcement.author}
              </span>
              <span className="inline-flex items-center gap-2">
                <CalendarDays
                  aria-hidden="true"
                  className="text-primary size-4"
                />
                <time dateTime={announcement.publishedAtUtc}>
                  {formatUtcDate(announcement.publishedAtUtc)}
                </time>
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock3 aria-hidden="true" className="text-primary size-4" />
                {announcement.readTimeMinutes} minute read
              </span>
            </div>
          </header>
        </Reveal>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <RevealGroup className="min-w-0 space-y-10">
            {announcement.content.map((block, index) => (
              <section key={`${block.heading ?? "briefing"}-${index}`}>
                {block.heading ? (
                  <h2 className="text-foreground text-xl font-semibold tracking-[-0.025em] sm:text-2xl">
                    {block.heading}
                  </h2>
                ) : null}
                <div
                  className={`${block.heading ? "mt-4" : ""} text-muted-foreground space-y-4 text-base leading-8`}
                >
                  {block.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
                {block.bullets ? (
                  <ul className="border-border bg-card/50 text-muted-foreground mt-5 space-y-3 rounded-xl border p-5 text-sm leading-6 sm:p-6">
                    {block.bullets.map((bullet) => (
                      <li className="flex gap-3" key={bullet}>
                        <span
                          aria-hidden="true"
                          className="bg-primary mt-2.5 size-1.5 shrink-0 rounded-full"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </RevealGroup>

          <Reveal delay={0.08}>
            <aside
              className="space-y-5 lg:sticky lg:top-24"
              aria-label="Announcement resources"
            >
              <Card>
                <CardHeader>
                  <CardTitle>Operational resources</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button
                    asChild
                    className="w-full justify-start"
                    variant="outline"
                  >
                    <Link href="/downloads">
                      <Download aria-hidden="true" />
                      AVLpilot downloads
                    </Link>
                  </Button>
                  <Button
                    asChild
                    className="w-full justify-start"
                    variant="outline"
                  >
                    <Link href="/support">
                      <Headphones aria-hidden="true" />
                      Contact Support
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              {related.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>More from {category.shortLabel}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-border divide-y">
                      {related.map((item) => (
                        <li className="py-3 first:pt-0 last:pb-0" key={item.id}>
                          <Link
                            className="text-foreground hover:text-primary focus-visible:ring-ring block rounded-md text-sm leading-6 font-semibold focus-visible:ring-2 focus-visible:outline-none"
                            href={`/announcements/${item.slug}`}
                          >
                            {item.title}
                          </Link>
                          <time
                            className="text-muted-foreground mt-1 block text-xs"
                            dateTime={item.publishedAtUtc}
                          >
                            {formatUtcDate(item.publishedAtUtc)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}
            </aside>
          </Reveal>
        </div>
      </article>

      <Reveal>
        <div className="border-border mt-14 border-t pt-8">
          <Button asChild variant="outline">
            <Link href="/announcements">
              <ArrowLeft aria-hidden="true" />
              Return to all announcements
            </Link>
          </Button>
        </div>
      </Reveal>
    </PageContainer>
  );
}
