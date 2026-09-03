"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, Search, X } from "lucide-react";
import * as React from "react";

import { type SupportCategory as SupportCategoryValue } from "@/contracts";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  supportCategoryLabel,
  supportCategoryOptions,
} from "./support-content";

type CategoryFilter = "all" | SupportCategoryValue;

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);

  return debouncedValue;
}

export function FaqCenter() {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<CategoryFilter>("all");
  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const faqQuery = useQuery({
    queryFn: () => services.support.getFaqs(debouncedSearch),
    queryKey: queryKeys.support.faqs(debouncedSearch),
  });
  const faqs = (faqQuery.data ?? []).filter(
    (faq) => category === "all" || faq.category === category,
  );

  return (
    <section
      aria-labelledby="faq-heading"
      className="scroll-mt-24"
      id="frequently-asked-questions"
    >
      <div className="max-w-2xl">
        <Badge variant="info">Help center</Badge>
        <h2
          className="text-foreground mt-4 text-2xl font-semibold tracking-[-0.03em]"
          id="faq-heading"
        >
          Find an answer
        </h2>
        <p className="text-muted-foreground mt-2 text-sm leading-6">
          Search account, AVLpilot, flight-operation, and policy guidance.
        </p>
      </div>

      <div className="relative mt-6 max-w-2xl">
        <label className="sr-only" htmlFor="support-search">
          Search support articles
        </label>
        <Search
          aria-hidden="true"
          className="text-muted-foreground absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
        />
        <Input
          className="pr-11 pl-10"
          id="support-search"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by topic, simulator, or question"
          type="search"
          value={search}
        />
        {search ? (
          <Button
            aria-label="Clear support search"
            className="absolute top-1/2 right-1 -translate-y-1/2"
            onClick={() => setSearch("")}
            size="icon-sm"
            variant="ghost"
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <div
        aria-label="Filter support articles by category"
        className="mt-4 flex gap-2 overflow-x-auto pb-2"
        role="group"
      >
        <Button
          aria-pressed={category === "all"}
          onClick={() => setCategory("all")}
          size="sm"
          variant={category === "all" ? "secondary" : "outline"}
        >
          All topics
        </Button>
        {supportCategoryOptions.map((option) => (
          <Button
            aria-pressed={category === option.value}
            key={option.value}
            onClick={() => setCategory(option.value)}
            size="sm"
            variant={category === option.value ? "secondary" : "outline"}
          >
            {option.label}
          </Button>
        ))}
      </div>

      <div aria-live="polite" className="mt-6">
        {faqQuery.isPending ? (
          <div
            aria-busy="true"
            aria-label="Loading help articles"
            className="space-y-2"
            role="status"
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton className="h-16 w-full rounded-lg" key={index} />
            ))}
          </div>
        ) : faqQuery.isError ? (
          <ErrorState
            className="min-h-56"
            description="The help articles are temporarily unavailable."
            onRetry={() => void faqQuery.refetch()}
            title="Help center could not be loaded"
          />
        ) : faqs.length === 0 ? (
          <EmptyState
            action={
              <Button
                onClick={() => {
                  setSearch("");
                  setCategory("all");
                }}
                variant="outline"
              >
                Clear filters
              </Button>
            }
            description="Try a broader phrase or choose another category."
            icon={BookOpen}
            title="No help articles match"
          />
        ) : (
          <Accordion
            className="border-border bg-card rounded-xl border px-5 sm:px-6"
            collapsible
            type="single"
          >
            {faqs.map((faq) => (
              <AccordionItem key={faq.id} value={faq.id}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-3">
                    {faq.content
                      .flatMap((block) => block.paragraphs)
                      .map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                  </div>
                  <Badge className="mt-3" variant="outline">
                    {supportCategoryLabel(faq.category)}
                  </Badge>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </section>
  );
}
