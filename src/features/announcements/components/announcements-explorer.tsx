"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  FilterX,
  Search,
  SearchX,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Reveal, RevealGroup } from "@/components/motion";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/components/ui/loading-state";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  announcementCategoryFilters,
  announcementCategoryMeta,
} from "../data/category-meta";
import {
  buildAnnouncementUrl,
  readAnnouncementUrlState,
  toAnnouncementQuery,
  type AnnouncementUrlUpdate,
} from "../lib/announcement-query";
import { AnnouncementCard } from "./announcement-card";
import { AnnouncementsSkeleton } from "./announcements-skeleton";

export function AnnouncementsExplorer() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlState = readAnnouncementUrlState(searchParams);
  const query = toAnnouncementQuery(urlState);
  const announcementsQuery = useQuery({
    placeholderData: keepPreviousData,
    queryFn: () => services.announcements.getAll(query),
    queryKey: queryKeys.announcements.list(query),
  });

  function navigate(update: AnnouncementUrlUpdate) {
    router.push(
      buildAnnouncementUrl(pathname, searchParams.toString(), update),
      { scroll: false },
    );
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const search = form.get("q");
    navigate({ page: 1, search: typeof search === "string" ? search : "" });
  }

  function clearFilters() {
    router.push(pathname, { scroll: false });
  }

  if (announcementsQuery.isPending) {
    return <AnnouncementsSkeleton />;
  }

  if (announcementsQuery.isError) {
    return (
      <ErrorState
        description={
          announcementsQuery.error instanceof Error
            ? announcementsQuery.error.message
            : "The announcement desk did not respond."
        }
        onRetry={() => void announcementsQuery.refetch()}
        title="Announcements are temporarily unavailable"
      />
    );
  }

  const result = announcementsQuery.data;
  const firstItem =
    result.totalCount === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const lastItem = Math.min(result.page * result.pageSize, result.totalCount);
  const hasFilters = Boolean(urlState.search || urlState.category);

  return (
    <div className="space-y-7">
      <Reveal>
        <section
          aria-labelledby="announcement-filters-title"
          className="border-border bg-card/60 shadow-panel rounded-xl border p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                className="text-foreground text-sm font-semibold"
                id="announcement-filters-title"
              >
                Find a network notice
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Filter the dispatch archive by topic or keyword.
              </p>
            </div>
            {announcementsQuery.isFetching ? (
              <LoadingSpinner label="Updating notices" />
            ) : null}
          </div>

          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={handleSearch}
          >
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
              />
              <Input
                aria-label="Search announcements"
                className="pr-11 pl-10"
                defaultValue={urlState.search}
                key={urlState.search}
                name="q"
                placeholder="Search title, category, or author"
                type="search"
              />
              {urlState.search ? (
                <Button
                  aria-label="Clear announcement search"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  onClick={() => navigate({ page: 1, search: null })}
                  size="icon-sm"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </div>
            <Button type="submit">
              <Search aria-hidden="true" />
              Search notices
            </Button>
          </form>

          <div
            className="mt-4 flex flex-wrap gap-2"
            role="group"
            aria-label="Announcement categories"
          >
            <Button
              aria-pressed={urlState.category === null}
              className="rounded-full"
              onClick={() => navigate({ category: null, page: 1 })}
              variant={urlState.category === null ? "secondary" : "outline"}
            >
              All notices
            </Button>
            {announcementCategoryFilters.map((category) => {
              const metadata = announcementCategoryMeta[category];
              const active = urlState.category === category;

              return (
                <Button
                  aria-pressed={active}
                  className="rounded-full"
                  key={category}
                  onClick={() => navigate({ category, page: 1 })}
                  variant={active ? "secondary" : "outline"}
                >
                  {metadata.shortLabel}
                </Button>
              );
            })}
            {hasFilters ? (
              <Button
                className="rounded-full"
                onClick={clearFilters}
                variant="ghost"
              >
                <FilterX aria-hidden="true" />
                Clear filters
              </Button>
            ) : null}
          </div>
        </section>
      </Reveal>

      <div
        aria-live="polite"
        className="text-muted-foreground flex min-h-6 flex-wrap items-center justify-between gap-3 text-sm"
      >
        <p>
          {result.totalCount === 0
            ? "No notices found"
            : `Showing ${firstItem}–${lastItem} of ${result.totalCount} notices`}
        </p>
        {hasFilters ? (
          <p className="text-xs">
            Filters applied
            {urlState.category
              ? ` · ${announcementCategoryMeta[urlState.category].shortLabel}`
              : ""}
            {urlState.search ? ` · “${urlState.search}”` : ""}
          </p>
        ) : null}
      </div>

      {result.items.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={clearFilters} variant="outline">
              <SearchX aria-hidden="true" />
              Show all announcements
            </Button>
          }
          description="Try another category or a shorter keyword to widen the dispatch search."
          icon={SearchX}
          title="No announcements match these filters"
        />
      ) : (
        <RevealGroup className="grid gap-5 md:grid-cols-2">
          {result.items.map((announcement) => (
            <AnnouncementCard
              announcement={announcement}
              key={announcement.id}
            />
          ))}
        </RevealGroup>
      )}

      {result.totalPages > 1 ? (
        <nav
          aria-label="Announcement pages"
          className="border-border bg-card/40 flex flex-col items-center justify-between gap-4 rounded-xl border px-4 py-4 sm:flex-row"
        >
          <p className="text-muted-foreground text-sm">
            Page{" "}
            <span className="mono-value text-foreground">{result.page}</span> of{" "}
            <span className="mono-value text-foreground">
              {result.totalPages}
            </span>
          </p>
          <div className="flex gap-2">
            <Button
              disabled={!result.hasPreviousPage}
              onClick={() => navigate({ page: result.page - 1 })}
              variant="outline"
            >
              <ChevronLeft aria-hidden="true" />
              Previous
            </Button>
            <Button
              disabled={!result.hasNextPage}
              onClick={() => navigate({ page: result.page + 1 })}
              variant="outline"
            >
              Next
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
