import { RadioTower, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { RadarSectorFeature } from "../types/radar";

export function AtcSectorDetail({
  sector,
  onClose,
}: {
  sector: RadarSectorFeature;
  onClose: () => void;
}) {
  const { properties } = sector;
  return (
    <section className="performance-surface w-full rounded-xl border">
      <header className="border-border flex items-start gap-3 border-b p-4">
        <div className="bg-primary/10 text-primary mt-0.5 rounded-lg p-2">
          <RadioTower className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{properties.callsign}</h2>
          <p className="text-muted-foreground truncate text-sm">
            {properties.name}
          </p>
        </div>
        <Button
          aria-label="Close ATC sector details"
          onClick={onClose}
          size="icon"
          variant="ghost"
        >
          <X />
        </Button>
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 p-4 text-sm">
        <dt className="text-muted-foreground">Frequency</dt>
        <dd className="mono-value text-right">{properties.frequency}</dd>
        <dt className="text-muted-foreground">Facility</dt>
        <dd className="text-right">{properties.facility}</dd>
        <dt className="text-muted-foreground">Coverage</dt>
        <dd className="text-right">Verified dataset geometry</dd>
        <dt className="text-muted-foreground">Match</dt>
        <dd className="text-right capitalize">
          {properties.matchQuality.replace("-", " ")}
        </dd>
        <dt className="text-muted-foreground">Vertical limits</dt>
        <dd className="text-right">
          {properties.verticalMinimum === null ||
          properties.verticalMaximum === null
            ? "Not published"
            : `FL${properties.verticalMinimum}–FL${properties.verticalMaximum}`}
        </dd>
        <dt className="text-muted-foreground">Source</dt>
        <dd className="truncate text-right">
          <a
            className="text-primary hover:underline"
            href={properties.sourceRepository}
            rel="noreferrer"
            target="_blank"
          >
            {properties.sourceName}
          </a>
        </dd>
        <dt className="text-muted-foreground">Dataset</dt>
        <dd className="mono-value truncate text-right">
          {properties.datasetVersion}
        </dd>
      </dl>
    </section>
  );
}
