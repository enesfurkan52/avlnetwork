"use client";

import {
  FileClock,
  LoaderCircle,
  Plane,
  Search,
  ShieldCheck,
  Ticket,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type {
  AdminSearchCategory,
  AdminSearchResult,
} from "@/server/admin-search";

const iconByCategory = {
  user: UserRound,
  flight: Plane,
  ticket: Ticket,
  audit: FileClock,
  review: ShieldCheck,
} satisfies Record<AdminSearchCategory, typeof Search>;

export function AdminGlobalSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdminSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const normalized = query.trim();
    if (normalized.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/v1/admin/search?q=${encodeURIComponent(normalized)}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("Search unavailable");
          return (await response.json()) as {
            results: AdminSearchResult[];
          };
        })
        .then((payload) => {
          setResults(payload.results);
          setOpen(true);
        })
        .catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError"))
            setResults([]);
        })
        .finally(() => setLoading(false));
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (
        wrapper.current &&
        event.target instanceof Node &&
        !wrapper.current.contains(event.target)
      )
        setOpen(false);
    }
    window.addEventListener("pointerdown", closeOnOutsideClick);
    return () => window.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  return (
    <div className="relative min-w-0 flex-1" ref={wrapper}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-600"
      />
      <input
        aria-controls="admin-global-search-results"
        aria-expanded={open && query.trim().length >= 2}
        aria-label="Search admin records"
        autoComplete="off"
        className="h-9 w-full rounded-xl border border-white/8 bg-black/45 pr-10 pl-9 text-sm text-zinc-100 transition outline-none focus:border-sky-400/30 focus:ring-2 focus:ring-sky-400/10"
        maxLength={80}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setQuery(nextQuery);
          if (nextQuery.trim().length < 2) {
            setResults([]);
            setLoading(false);
            setOpen(false);
          } else {
            setOpen(true);
          }
        }}
        onFocus={() => query.trim().length >= 2 && setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        placeholder="Search Pilot ID, email, callsign, ticket, audit or review…"
        role="combobox"
        value={query}
      />
      {loading ? (
        <LoaderCircle
          aria-label="Searching"
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-zinc-500"
        />
      ) : (
        <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-white/8 bg-white/4 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">
          /
        </kbd>
      )}

      {open && query.trim().length >= 2 ? (
        <div
          className="admin-search-results absolute top-[calc(100%+.5rem)] right-0 left-0 z-50 max-h-[28rem] overflow-y-auto rounded-2xl border border-white/10 bg-[#090909]/98 p-2 shadow-2xl shadow-black/70 backdrop-blur-xl"
          id="admin-global-search-results"
        >
          {results.length ? (
            <ul className="space-y-1">
              {results.map((result) => {
                const Icon = iconByCategory[result.category];
                return (
                  <li key={`${result.category}:${result.id}`}>
                    <Link
                      className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/6 focus-visible:bg-white/6 focus-visible:outline-none"
                      href={result.href}
                      onClick={() => setOpen(false)}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/8 bg-white/4 text-sky-300">
                        <Icon aria-hidden className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-zinc-100">
                          {result.title}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-zinc-500">
                          {result.subtitle}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : loading ? null : (
            <p className="px-3 py-8 text-center text-sm text-zinc-500">
              No permitted records matched this search.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
