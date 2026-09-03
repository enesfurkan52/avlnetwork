"use client";

import { Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { radarRepository } from "../stores/radar-repository";
import { radarFadeSlideMotion, useRadarMotion } from "../motion/radar-motion";
import type { RadarAircraft } from "../types/radar";
import { searchAircraft } from "../utils/search-aircraft";

export function RadarSearch({
  aircraft,
  onSelect,
}: {
  aircraft: readonly RadarAircraft[];
  onSelect: (aircraft: RadarAircraft) => void;
}) {
  const { reduceMotion } = useRadarMotion();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<readonly string[]>(() =>
    radarRepository.getRecentSearches(),
  );
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 150);
    return () => clearTimeout(timer);
  }, [query]);
  const results = useMemo(
    () => searchAircraft(aircraft, debounced),
    [aircraft, debounced],
  );
  const choose = (item: RadarAircraft) => {
    radarRepository.addRecentSearch(item.callsign);
    setRecent(radarRepository.getRecentSearches());
    setQuery(item.callsign);
    setOpen(false);
    onSelect(item);
  };
  return (
    <div className="relative w-full max-w-xl">
      <Search
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2"
      />
      <Input
        aria-controls="radar-search-results"
        aria-expanded={open}
        aria-label="Search live aircraft"
        autoComplete="off"
        className="performance-surface h-10 border-white/15 pr-10 pl-9"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((value) => Math.min(results.length - 1, value + 1));
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((value) => Math.max(0, value - 1));
          }
          if (event.key === "Enter") {
            const immediateResults = results.length
              ? results
              : searchAircraft(aircraft, query);
            const item = immediateResults[activeIndex];
            if (item) {
              event.preventDefault();
              choose(item);
            }
          }
          if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="Callsign, pilot, aircraft, route…"
        role="combobox"
        value={query}
      />
      <AnimatePresence initial={false}>
        {query ? (
          <motion.div
            animate={{ opacity: 1, scale: 1 }}
            className="absolute top-1/2 right-1 -translate-y-1/2"
            exit={
              reduceMotion
                ? { opacity: 0, scale: 1 }
                : { opacity: 0, scale: 0.8 }
            }
            initial={
              reduceMotion
                ? { opacity: 1, scale: 1 }
                : { opacity: 0, scale: 0.8 }
            }
            key="clear-search"
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <Button
              aria-label="Clear radar search"
              className="size-8"
              onClick={() => {
                setQuery("");
                setDebounced("");
              }}
              size="icon"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {open && (query || recent.length) ? (
          <motion.div
            animate="visible"
            className="bg-popover border-border absolute top-12 z-50 w-full overflow-hidden rounded-xl border shadow-2xl"
            exit="exit"
            initial="hidden"
            key="radar-search-results"
            id="radar-search-results"
            role="listbox"
            variants={radarFadeSlideMotion(reduceMotion)}
          >
            {query && !results.length ? (
              <p className="text-muted-foreground px-4 py-5 text-sm">
                No aircraft found.
              </p>
            ) : null}
            {results.map((item, index) => (
              <button
                aria-selected={index === activeIndex}
                className="hover:bg-accent aria-selected:bg-accent flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                key={item.connectionId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
                role="option"
              >
                <span>
                  <span className="mono-value block text-sm font-semibold">
                    {item.callsign}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {item.pilotDisplayName} · {item.aircraftIcao}
                  </span>
                </span>
                <span className="text-muted-foreground mono-value text-xs">
                  {item.departureIcao} → {item.destinationIcao}
                </span>
              </button>
            ))}
            {!query && recent.length ? (
              <div className="p-2">
                <p className="text-muted-foreground px-2 py-1 text-[0.65rem] font-semibold tracking-widest uppercase">
                  Recent searches
                </p>
                {recent.map((value) => (
                  <button
                    className="hover:bg-accent block w-full rounded-md px-2 py-2 text-left text-sm"
                    key={value}
                    onClick={() => {
                      setQuery(value);
                      setDebounced(value);
                    }}
                  >
                    {value}
                  </button>
                ))}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
