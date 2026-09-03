"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { ListFilter, LocateFixed, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { RadarAircraft } from "../types/radar";

export function AircraftList({
  aircraft,
  selectedId,
  onClose,
  onFollow,
  onSelect,
}: {
  aircraft: readonly RadarAircraft[];
  selectedId?: string | undefined;
  onClose: () => void;
  onFollow: (aircraft: RadarAircraft) => void;
  onSelect: (aircraft: RadarAircraft) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"callsign" | "altitude">("callsign");
  const rows = useMemo(
    () =>
      aircraft
        .filter((item) => item.callsign.includes(query.toUpperCase()))
        .toSorted((a, b) =>
          sort === "callsign"
            ? a.callsign.localeCompare(b.callsign)
            : b.position.pressureAltitude - a.position.pressureAltitude,
        ),
    [aircraft, query, sort],
  );
  // TanStack Virtual intentionally returns imperative functions that the React compiler cannot memoize.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 66,
    overscan: 8,
  });
  return (
    <section
      aria-label="Online aircraft list"
      className="performance-surface flex h-full flex-col border-r"
    >
      <div className="border-border border-b p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Online aircraft</h2>
            <p className="text-muted-foreground text-xs">
              {rows.length} visible
            </p>
          </div>
          <Button
            aria-label="Close aircraft list"
            onClick={onClose}
            size="icon"
            variant="ghost"
          >
            <X />
          </Button>
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="Search online aircraft list"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter callsigns"
            value={query}
          />
          <Button
            aria-label="Change aircraft list sorting"
            onClick={() =>
              setSort((value) =>
                value === "callsign" ? "altitude" : "callsign",
              )
            }
            size="icon"
            variant="outline"
          >
            <ListFilter />
          </Button>
        </div>
      </div>
      <div className="flex-1 scrollbar-thin overflow-auto" ref={parentRef}>
        <div
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const item = rows[virtualRow.index]!;
            return (
              <div
                aria-current={
                  selectedId === item.connectionId ? "true" : undefined
                }
                className="hover:bg-accent aria-[current=true]:bg-primary/10 absolute left-0 flex w-full items-center border-b border-white/6 px-1 transition-colors duration-200"
                key={item.connectionId}
                style={{
                  height: virtualRow.size,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <button
                  className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-2 px-2 py-2 text-left"
                  onClick={() => onSelect(item)}
                >
                  <span className="min-w-0">
                    <span className="mono-value block truncate text-sm font-semibold">
                      {item.callsign} · {item.aircraftIcao}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {item.departureIcao} → {item.destinationIcao} ·{" "}
                      {item.simulator}
                    </span>
                  </span>
                  <span className="min-w-12 shrink-0 text-right">
                    <span className="mono-value block text-xs">
                      FL{item.position.flightLevel}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {Math.round(item.position.groundSpeed)} kt
                    </span>
                  </span>
                </button>
                <Button
                  aria-label={`Follow ${item.callsign}`}
                  onClick={() => onFollow(item)}
                  size="icon"
                  variant="ghost"
                >
                  <LocateFixed />
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
