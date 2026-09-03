"use client";

import { BookOpenCheck, Search, SearchX, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";

import { rulesDocument } from "../data/rules-content";
import { filterRuleSections } from "../lib/rule-search";
import { HighlightText } from "./highlight-text";

export function RulesExplorer() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim();
  const visibleSections = useMemo(
    () => filterRuleSections(rulesDocument, normalizedQuery),
    [normalizedQuery],
  );

  return (
    <div className="space-y-8">
      <div className="border-border bg-card/70 shadow-panel rounded-xl border p-4 sm:p-5">
        <label
          className="text-foreground text-sm font-semibold"
          htmlFor="rules-search"
        >
          Search the rulebook
        </label>
        <p className="text-muted-foreground mt-1 text-sm leading-6">
          Search by topic, operation, or policy term.
        </p>
        <div className="relative mt-3">
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input
            autoComplete="off"
            className="pr-12 pl-10"
            id="rules-search"
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Try “callsign”, “diversion”, or “account”"
            type="search"
            value={query}
          />
          {query ? (
            <Button
              aria-label="Clear rule search"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setQuery("")}
              size="icon-sm"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        <p aria-live="polite" className="text-muted-foreground mt-3 text-xs">
          {normalizedQuery
            ? `${visibleSections.length} of ${rulesDocument.length} chapters shown`
            : `${rulesDocument.length} chapters in the current rulebook`}
        </p>
      </div>

      {visibleSections.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={() => setQuery("")} variant="outline">
              <X aria-hidden="true" />
              Clear search
            </Button>
          }
          description="Try a broader term or clear the search to browse every rule chapter."
          icon={SearchX}
          title="No rules match your search"
        />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
          <aside className="lg:sticky lg:top-24" aria-label="Rulebook contents">
            <div className="border-border bg-card/50 rounded-xl border p-4">
              <div className="text-muted-foreground flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase">
                <BookOpenCheck
                  aria-hidden="true"
                  className="text-primary size-4"
                />
                On this page
              </div>
              <nav className="mt-3">
                <ol className="space-y-1">
                  {visibleSections.map((section) => (
                    <li key={section.id}>
                      <a
                        className="group text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex min-h-10 items-start gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        href={`#${section.id}`}
                      >
                        <span className="mono-value text-primary mt-0.5 text-[0.68rem]">
                          {section.number}
                        </span>
                        <span className="leading-5">
                          <HighlightText
                            query={normalizedQuery}
                            text={section.title}
                          />
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </div>
          </aside>

          <div className="min-w-0 space-y-6">
            {visibleSections.map((section) => (
              <section
                className="border-border bg-card/60 scroll-mt-24 rounded-xl border"
                id={section.id}
                key={section.id}
              >
                <header className="border-border border-b px-5 py-6 sm:px-7">
                  <div className="mono-value text-primary text-xs font-semibold tracking-[0.14em]">
                    CHAPTER {section.number}
                  </div>
                  <h2 className="text-foreground mt-2 text-xl font-semibold tracking-[-0.025em] sm:text-2xl">
                    <HighlightText
                      query={normalizedQuery}
                      text={section.title}
                    />
                  </h2>
                  <p className="text-muted-foreground mt-2 max-w-3xl text-sm leading-6">
                    <HighlightText
                      query={normalizedQuery}
                      text={section.summary}
                    />
                  </p>
                </header>

                <div className="divide-border divide-y">
                  {section.subsections.map((subsection, index) => (
                    <section
                      className="scroll-mt-24 px-5 py-6 sm:px-7"
                      id={`${section.id}-${subsection.id}`}
                      key={subsection.id}
                    >
                      <div className="grid gap-4 sm:grid-cols-[2rem_minmax(0,1fr)]">
                        <span
                          aria-hidden="true"
                          className="mono-value border-border bg-background text-muted-foreground flex size-8 items-center justify-center rounded-md border text-[0.7rem]"
                        >
                          {section.number}.{index + 1}
                        </span>
                        <div>
                          <h3 className="text-foreground font-semibold">
                            <HighlightText
                              query={normalizedQuery}
                              text={subsection.title}
                            />
                          </h3>
                          <div className="text-muted-foreground mt-3 space-y-3 text-sm leading-7">
                            {subsection.paragraphs.map((paragraph) => (
                              <p key={paragraph}>
                                <HighlightText
                                  query={normalizedQuery}
                                  text={paragraph}
                                />
                              </p>
                            ))}
                          </div>
                          {subsection.bullets ? (
                            <ul className="text-muted-foreground mt-4 space-y-2.5 text-sm leading-6">
                              {subsection.bullets.map((bullet) => (
                                <li className="flex gap-3" key={bullet}>
                                  <span
                                    aria-hidden="true"
                                    className="bg-primary mt-2.5 size-1.5 shrink-0 rounded-full"
                                  />
                                  <span>
                                    <HighlightText
                                      query={normalizedQuery}
                                      text={bullet}
                                    />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </div>
                    </section>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
