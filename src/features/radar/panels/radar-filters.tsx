"use client";

import { Filter, RotateCcw, Save, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageCopy } from "@/i18n/message-copy";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { defaultRadarFilters } from "../config/radar-config";
import { aircraftCategories } from "../aircraft/visual-profile";
import { RadarAnimatedSheetContent } from "../motion/radar-animated-sheet-content";
import {
  radarContentContainerMotion,
  radarContentItemMotion,
  useRadarMotion,
} from "../motion/radar-motion";
import { radarRepository } from "../stores/radar-repository";
import type { RadarFilterState } from "../types/radar";
import { countActiveFilters } from "../utils/filter-aircraft";

const categories = aircraftCategories;
const simulators = [
  "MSFS 2024",
  "MSFS 2020",
  "X-Plane 12",
  "X-Plane 11",
  "Prepar3D",
] as const;
const qualities = ["excellent", "good", "fair", "poor"] as const;
const numberValue = (value: string) => (value === "" ? null : Number(value));

function MotionCheckbox(props: ComponentProps<typeof Checkbox>) {
  return (
    <motion.span
      animate={{ scale: props.checked ? 1 : 0.92 }}
      className="inline-flex"
      transition={{ damping: 28, stiffness: 420, type: "spring" }}
    >
      <Checkbox {...props} />
    </motion.span>
  );
}

export function RadarFilters({
  filters,
  onChange,
  onOpenChange,
  open,
}: {
  filters: RadarFilterState;
  onChange: (filters: RadarFilterState) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const l = useMessageCopy();
  const { reduceMotion } = useRadarMotion();
  const [presetName, setPresetName] = useState("");
  const [presets, setPresets] = useState(() =>
    radarRepository.getFilterPresets(),
  );
  const activeCount = countActiveFilters(filters);
  const update = <K extends keyof RadarFilterState>(
    key: K,
    value: RadarFilterState[K],
  ) => onChange({ ...filters, [key]: value });
  return (
    <Sheet modal={false} onOpenChange={onOpenChange} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={`${l("Open radar filters")}, ${activeCount} ${l("active")}`}
          size="icon"
          variant={activeCount ? "default" : "outline"}
        >
          <Filter />
          <AnimatePresence initial={false}>
            {activeCount ? (
              <motion.span
                animate={{ opacity: 1, scale: 1 }}
                className="bg-background text-foreground absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-[0.6rem]"
                exit={
                  reduceMotion
                    ? { opacity: 0, scale: 1 }
                    : { opacity: 0, scale: 0.5 }
                }
                initial={
                  reduceMotion
                    ? { opacity: 1, scale: 1 }
                    : { opacity: 0, scale: 0.5 }
                }
                key="active-filter-count"
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { damping: 26, stiffness: 440, type: "spring" }
                }
              >
                {activeCount}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </Button>
      </SheetTrigger>
      <RadarAnimatedSheetContent
        className="w-[min(28rem,calc(100vw-4.25rem))] scrollbar-thin overflow-y-auto p-0"
        constrainToRadarViewport
        onInteractOutside={(event) => event.preventDefault()}
        open={open}
        side="left"
        style={{ left: "4.25rem" }}
      >
        <SheetHeader className="border-border border-b p-5">
          <SheetTitle>{l("Radar filters")}</SheetTitle>
          <SheetDescription>
            {l("Limit visible AVL aircraft instantly.")}
          </SheetDescription>
        </SheetHeader>
        <motion.div
          animate="visible"
          className="space-y-6 p-5"
          initial="hidden"
          variants={radarContentContainerMotion(reduceMotion)}
        >
          <motion.div
            className="flex gap-2"
            variants={radarContentItemMotion(reduceMotion)}
          >
            <Button
              className="flex-1"
              onClick={() => update("enabled", !filters.enabled)}
              variant={filters.enabled ? "outline" : "default"}
            >
              {filters.enabled ? l("Disable temporarily") : l("Enable filters")}
            </Button>
            <Button
              aria-label={l("Clear all radar filters")}
              onClick={() => onChange(defaultRadarFilters)}
              size="icon"
              variant="outline"
            >
              <RotateCcw />
            </Button>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">
                {l("Traffic state")}
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {(["all", "airborne", "ground"] as const).map((value) => (
                  <motion.div
                    key={value}
                    transition={{ damping: 30, stiffness: 420, type: "spring" }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Button
                      className="w-full"
                      onClick={() => update("groundMode", value)}
                      size="sm"
                      variant={
                        filters.groundMode === value ? "default" : "outline"
                      }
                    >
                      {l(value)}
                    </Button>
                  </motion.div>
                ))}
              </div>
            </fieldset>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">
                {l("Aircraft categories")}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((category) => (
                  <Label
                    className="flex items-center gap-2 rounded-md border p-2 text-xs capitalize"
                    key={category}
                  >
                    <MotionCheckbox
                      checked={filters.categories.includes(category)}
                      onCheckedChange={(checked) =>
                        update(
                          "categories",
                          checked
                            ? [...filters.categories, category]
                            : filters.categories.filter(
                                (item) => item !== category,
                              ),
                        )
                      }
                    />
                    {l(category)}
                  </Label>
                ))}
              </div>
            </fieldset>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="radar-type">Aircraft ICAO</Label>
                <Input
                  id="radar-type"
                  onChange={(event) =>
                    update(
                      "aircraftTypes",
                      event.target.value
                        ? [event.target.value.toUpperCase()]
                        : [],
                    )
                  }
                  placeholder="A20N"
                  value={filters.aircraftTypes[0] ?? ""}
                />
              </div>
              <div>
                <Label htmlFor="radar-airline">Airline ICAO</Label>
                <Input
                  id="radar-airline"
                  onChange={(event) =>
                    update("airlineIcao", event.target.value.toUpperCase())
                  }
                  placeholder="AVL"
                  value={filters.airlineIcao}
                />
              </div>
              <div>
                <Label htmlFor="radar-departure">{l("Departure")}</Label>
                <Input
                  id="radar-departure"
                  onChange={(event) =>
                    update("departureIcao", event.target.value.toUpperCase())
                  }
                  placeholder="LTFM"
                  value={filters.departureIcao}
                />
              </div>
              <div>
                <Label htmlFor="radar-destination">{l("Destination")}</Label>
                <Input
                  id="radar-destination"
                  onChange={(event) =>
                    update("destinationIcao", event.target.value.toUpperCase())
                  }
                  placeholder="EGLL"
                  value={filters.destinationIcao}
                />
              </div>
            </div>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Simulator</legend>
              <div className="grid gap-2">
                {simulators.map((simulator) => (
                  <Label
                    className="flex items-center gap-2 text-sm"
                    key={simulator}
                  >
                    <MotionCheckbox
                      checked={filters.simulators.includes(simulator)}
                      onCheckedChange={(checked) =>
                        update(
                          "simulators",
                          checked
                            ? [...filters.simulators, simulator]
                            : filters.simulators.filter(
                                (item) => item !== simulator,
                              ),
                        )
                      }
                    />
                    {simulator}
                  </Label>
                ))}
              </div>
            </fieldset>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="min-altitude">{l("Minimum altitude")}</Label>
                <Input
                  id="min-altitude"
                  min="0"
                  onChange={(event) =>
                    update("minimumAltitude", numberValue(event.target.value))
                  }
                  type="number"
                  value={filters.minimumAltitude ?? ""}
                />
              </div>
              <div>
                <Label htmlFor="max-altitude">{l("Maximum altitude")}</Label>
                <Input
                  id="max-altitude"
                  min="0"
                  onChange={(event) =>
                    update("maximumAltitude", numberValue(event.target.value))
                  }
                  type="number"
                  value={filters.maximumAltitude ?? ""}
                />
              </div>
              <div>
                <Label htmlFor="min-speed">{l("Minimum speed")}</Label>
                <Input
                  id="min-speed"
                  min="0"
                  onChange={(event) =>
                    update("minimumSpeed", numberValue(event.target.value))
                  }
                  type="number"
                  value={filters.minimumSpeed ?? ""}
                />
              </div>
              <div>
                <Label htmlFor="max-speed">{l("Maximum speed")}</Label>
                <Input
                  id="max-speed"
                  min="0"
                  onChange={(event) =>
                    update("maximumSpeed", numberValue(event.target.value))
                  }
                  type="number"
                  value={filters.maximumSpeed ?? ""}
                />
              </div>
            </div>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div>
              <Label htmlFor="vertical-profile">{l("Vertical profile")}</Label>
              <select
                className="bg-background border-input mt-1 h-10 w-full rounded-md border px-3 text-sm"
                id="vertical-profile"
                onChange={(event) =>
                  update(
                    "verticalProfile",
                    event.target.value as RadarFilterState["verticalProfile"],
                  )
                }
                value={filters.verticalProfile}
              >
                <option value="all">{l("All profiles")}</option>
                <option value="climbing">{l("Climbing")}</option>
                <option value="descending">{l("Descending")}</option>
                <option value="level">{l("Level flight")}</option>
              </select>
            </div>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div>
              <Label htmlFor="online-duration">
                {l("Minimum online minutes")}
              </Label>
              <Input
                id="online-duration"
                min="0"
                onChange={(event) =>
                  update(
                    "minimumOnlineMinutes",
                    numberValue(event.target.value),
                  )
                }
                type="number"
                value={filters.minimumOnlineMinutes ?? ""}
              />
            </div>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">
                {l("Connection quality")}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {qualities.map((quality) => (
                  <Label
                    className="flex items-center gap-2 text-sm capitalize"
                    key={quality}
                  >
                    <MotionCheckbox
                      checked={filters.connectionQualities.includes(quality)}
                      onCheckedChange={(checked) =>
                        update(
                          "connectionQualities",
                          checked
                            ? [...filters.connectionQualities, quality]
                            : filters.connectionQualities.filter(
                                (item) => item !== quality,
                              ),
                        )
                      }
                    />
                    {l(quality)}
                  </Label>
                ))}
              </div>
            </fieldset>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <MotionCheckbox
                  checked={filters.emergencyOnly}
                  onCheckedChange={(checked) =>
                    update("emergencyOnly", checked === true)
                  }
                />
                {l("Emergency squawks only")}
              </Label>
              <Label className="flex items-center gap-2">
                <MotionCheckbox
                  checked={filters.staleOnly}
                  onCheckedChange={(checked) =>
                    update("staleOnly", checked === true)
                  }
                />
                {l("Stale aircraft only")}
              </Label>
            </div>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <div className="border-border space-y-3 border-t pt-5">
              <Label htmlFor="preset-name">{l("Filter preset")}</Label>
              <div className="flex gap-2">
                <Input
                  id="preset-name"
                  onChange={(event) => setPresetName(event.target.value)}
                  placeholder={l("My preset")}
                  value={presetName}
                />
                <Button
                  aria-label={l("Save filter preset")}
                  onClick={() => {
                    if (!presetName.trim()) return;
                    radarRepository.saveFilterPreset(presetName, filters);
                    setPresets(radarRepository.getFilterPresets());
                    toast.success(l("Filter preset saved"));
                  }}
                  size="icon"
                >
                  <Save />
                </Button>
              </div>
              {Object.entries(presets).map(([name, preset]) => (
                <div className="flex items-center gap-2" key={name}>
                  <Button
                    className="flex-1 justify-start"
                    onClick={() => onChange(preset)}
                    variant="outline"
                  >
                    {name}
                  </Button>
                  <Button
                    aria-label={`Delete ${name} preset`}
                    onClick={() => {
                      radarRepository.deleteFilterPreset(name);
                      setPresets(radarRepository.getFilterPresets());
                    }}
                    size="icon"
                    variant="ghost"
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      </RadarAnimatedSheetContent>
    </Sheet>
  );
}
