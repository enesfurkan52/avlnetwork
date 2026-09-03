"use client";

import { ChevronDown, CloudSun, ExternalLink, RefreshCcw } from "lucide-react";
import { motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useMessageCopy } from "@/i18n/message-copy";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { openWeatherLayerLabels } from "../map/openweather-layer";
import { RadarAnimatedSheetContent } from "../motion/radar-animated-sheet-content";
import {
  radarContentContainerMotion,
  radarContentItemMotion,
  useRadarMotion,
} from "../motion/radar-motion";
import type {
  RadarWeatherLayer,
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";

const weatherLayers: readonly RadarWeatherLayer[] = [
  "none",
  "clouds",
  "precipitation",
  "pressure",
  "temperature",
  "wind",
];

export function RadarWeather({
  configured,
  loadState,
  onChange,
  onOpenChange,
  onRetry,
  open,
  settings,
}: {
  configured: boolean;
  loadState: RadarWeatherLoadState;
  onChange: (settings: RadarWeatherSettings) => void;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
  open: boolean;
  settings: RadarWeatherSettings;
}) {
  const { reduceMotion } = useRadarMotion();
  const l = useMessageCopy();
  const update = <K extends keyof RadarWeatherSettings>(
    key: K,
    value: RadarWeatherSettings[K],
  ) => onChange({ ...settings, [key]: value });

  return (
    <Sheet modal={false} onOpenChange={onOpenChange} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={l(open ? "Close weather layers" : "Open weather layers")}
          size="icon"
          variant={open || settings.layer !== "none" ? "default" : "outline"}
        >
          <CloudSun />
        </Button>
      </SheetTrigger>
      <RadarAnimatedSheetContent
        className="w-[min(24rem,calc(100vw-4.25rem))] scrollbar-thin overflow-y-auto p-0"
        constrainToRadarViewport
        onInteractOutside={(event) => event.preventDefault()}
        open={open}
        side="left"
        style={{ left: "4.25rem" }}
      >
        <SheetHeader className="border-border border-b p-5">
          <SheetTitle>{l("Weather")}</SheetTitle>
          <SheetDescription>
            {l("Live OpenWeather Maps 1.0 overlays.")}
          </SheetDescription>
        </SheetHeader>
        <motion.div
          animate="visible"
          className="space-y-5 p-5"
          initial="hidden"
          variants={radarContentContainerMotion(reduceMotion)}
        >
          <motion.a
            className="border-border bg-muted/60 hover:bg-muted flex items-center justify-between rounded-lg border p-4 transition-colors"
            href="https://openweathermap.org/"
            rel="noreferrer"
            target="_blank"
            variants={radarContentItemMotion(reduceMotion)}
          >
            <span>
              <span className="text-muted-foreground block text-xs">
                {l("Data provided by")}
              </span>
              <span className="font-semibold">OpenWeather</span>
            </span>
            <ExternalLink className="text-primary size-4" />
          </motion.a>

          <motion.details
            className="border-border bg-card rounded-lg border"
            open
            variants={radarContentItemMotion(reduceMotion)}
          >
            <summary className="focus-visible:ring-ring flex cursor-pointer list-none items-center justify-between rounded-lg px-4 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
              {l("Transparency")}
              <ChevronDown className="size-4" />
            </summary>
            <div className="border-border border-t px-4 py-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <Label htmlFor="weather-opacity">{l("Layer opacity")}</Label>
                <span className="mono-value">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                aria-label={l("Weather layer opacity")}
                className="w-full"
                id="weather-opacity"
                max="0.9"
                min="0.2"
                onChange={(event) =>
                  update("opacity", Number(event.target.value))
                }
                step="0.05"
                type="range"
                value={settings.opacity}
              />
            </div>
          </motion.details>

          {!configured ? (
            <motion.div
              className="border-warning/40 bg-warning/10 text-warning rounded-lg border p-3 text-sm"
              role="status"
              variants={radarContentItemMotion(reduceMotion)}
            >
              {l("Weather layers are temporarily unavailable.")}
            </motion.div>
          ) : null}

          <motion.fieldset variants={radarContentItemMotion(reduceMotion)}>
            <legend className="mb-3 text-sm font-semibold">
              {l("Weather on map")}
            </legend>
            <div className="space-y-1">
              {weatherLayers.map((layer) => {
                const disabled = !configured && layer !== "none";
                return (
                  <Label
                    className="hover:bg-accent/60 flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors has-disabled:cursor-not-allowed has-disabled:opacity-50"
                    key={layer}
                  >
                    <input
                      checked={settings.layer === layer}
                      disabled={disabled}
                      name="weather-layer"
                      onChange={() => update("layer", layer)}
                      type="radio"
                      value={layer}
                    />
                    {l(openWeatherLayerLabels[layer])}
                  </Label>
                );
              })}
            </div>
          </motion.fieldset>

          {loadState.status !== "idle" ? (
            <motion.div
              aria-live="polite"
              className="border-border bg-muted/40 rounded-lg border p-3 text-xs"
              variants={radarContentItemMotion(reduceMotion)}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={
                    loadState.status === "error"
                      ? "text-destructive"
                      : "text-muted-foreground"
                  }
                >
                  {loadState.status === "loading"
                    ? l("Loading current weather tiles...")
                    : loadState.status === "ready"
                      ? l("Weather layer is live")
                      : l(
                          loadState.message ??
                            "Weather tiles could not be loaded.",
                        )}
                </span>
                {loadState.status === "error" ? (
                  <Button onClick={onRetry} size="sm" variant="outline">
                    <RefreshCcw />
                    {l("Retry")}
                  </Button>
                ) : null}
              </div>
              {loadState.status === "ready" && loadState.updatedAt ? (
                <p className="text-muted-foreground mt-1">
                  {l("Updated")}{" "}
                  {new Date(loadState.updatedAt).toLocaleTimeString()}
                </p>
              ) : null}
            </motion.div>
          ) : null}
        </motion.div>
      </RadarAnimatedSheetContent>
    </Sheet>
  );
}
