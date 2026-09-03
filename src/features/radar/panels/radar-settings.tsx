"use client";

import { Settings } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useMessageCopy } from "@/i18n/message-copy";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { RadarAnimatedSheetContent } from "../motion/radar-animated-sheet-content";
import {
  radarContentContainerMotion,
  radarContentItemMotion,
  useRadarMotion,
} from "../motion/radar-motion";
import type { RadarSettings as SettingsType } from "../types/radar";

export function RadarSettings({
  settings,
  onChange,
}: {
  settings: SettingsType;
  onChange: (settings: SettingsType) => void;
}) {
  const l = useMessageCopy();
  const [open, setOpen] = useState(false);
  const { reduceMotion } = useRadarMotion();
  const opacityValue = useMotionValue(settings.panelOpacity * 100);
  const opacitySpring = useSpring(opacityValue, {
    damping: 32,
    stiffness: 380,
  });
  const opacityLabel = useTransform(
    opacitySpring,
    (value) => `${Math.round(value)}%`,
  );
  useEffect(() => {
    opacityValue.set(settings.panelOpacity * 100);
  }, [opacityValue, settings.panelOpacity]);
  const update = <K extends keyof SettingsType>(
    key: K,
    value: SettingsType[K],
  ) => onChange({ ...settings, [key]: value });
  const selectClass =
    "bg-background text-foreground border-input focus:border-primary/60 focus:ring-primary/20 mt-1 h-10 w-full rounded-md border px-3 text-sm transition-[border-color,background-color,box-shadow] duration-200 focus:ring-2 focus:outline-none";
  return (
    <Sheet modal={false} onOpenChange={setOpen} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={l("Open radar settings")}
          size="icon"
          variant="outline"
        >
          <Settings />
        </Button>
      </SheetTrigger>
      <RadarAnimatedSheetContent
        className="w-[min(94vw,27rem)] scrollbar-thin overflow-y-auto p-0"
        constrainToRadarViewport
        onInteractOutside={(event) => event.preventDefault()}
        open={open}
      >
        <SheetHeader className="border-border border-b p-5">
          <SheetTitle>{l("Radar settings")}</SheetTitle>
          <SheetDescription>
            {l("Display, movement, and performance preferences.")}
          </SheetDescription>
        </SheetHeader>
        <motion.div
          animate="visible"
          className="space-y-5 p-5"
          initial="hidden"
          variants={radarContentContainerMotion(reduceMotion)}
        >
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="map-appearance">{l("Map appearance")}</Label>
            <select
              className={selectClass}
              id="map-appearance"
              onChange={(event) =>
                update(
                  "appearance",
                  event.target.value as SettingsType["appearance"],
                )
              }
              value={settings.appearance}
            >
              <option value="standard">AVL dark</option>
              <option value="dimmed">{l("Dimmed")}</option>
              <option value="high-contrast">{l("High contrast")}</option>
            </select>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="label-mode">{l("Aircraft labels")}</Label>
            <select
              className={selectClass}
              id="label-mode"
              onChange={(event) =>
                update(
                  "labelMode",
                  event.target.value as SettingsType["labelMode"],
                )
              }
              value={settings.labelMode}
            >
              <option value="callsign">{l("Callsign only")}</option>
              <option value="compact">{l("Compact")}</option>
              <option value="detailed">{l("Detailed")}</option>
              <option value="hidden">{l("Hidden")}</option>
            </select>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="icon-size">{l("Aircraft icon size")}</Label>
            <select
              className={selectClass}
              id="icon-size"
              onChange={(event) =>
                update(
                  "iconSize",
                  event.target.value as SettingsType["iconSize"],
                )
              }
              value={settings.iconSize}
            >
              <option value="small">{l("Small")}</option>
              <option value="medium">{l("Medium")}</option>
              <option value="large">{l("Large")}</option>
            </select>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="declutter">{l("Declutter intensity")}</Label>
            <select
              className={selectClass}
              id="declutter"
              onChange={(event) =>
                update(
                  "declutterIntensity",
                  event.target.value as SettingsType["declutterIntensity"],
                )
              }
              value={settings.declutterIntensity}
            >
              <option value="low">{l("Low")}</option>
              <option value="medium">{l("Medium")}</option>
              <option value="high">{l("High")}</option>
            </select>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="performance">{l("Performance preset")}</Label>
            <select
              className={selectClass}
              id="performance"
              onChange={(event) =>
                update(
                  "performancePreset",
                  event.target.value as SettingsType["performancePreset"],
                )
              }
              value={settings.performancePreset}
            >
              <option value="quality">{l("Quality")}</option>
              <option value="balanced">{l("Balanced")}</option>
              <option value="performance">{l("Performance")}</option>
            </select>
          </motion.div>
          <motion.div variants={radarContentItemMotion(reduceMotion)}>
            <Label htmlFor="panel-opacity">
              {l("Panel opacity")} ·{" "}
              {reduceMotion ? (
                `${Math.round(settings.panelOpacity * 100)}%`
              ) : (
                <motion.span>{opacityLabel}</motion.span>
              )}
            </Label>
            <input
              className="mt-2 w-full"
              id="panel-opacity"
              max="1"
              min="0.7"
              onChange={(event) =>
                update("panelOpacity", Number(event.target.value))
              }
              step="0.02"
              type="range"
              value={settings.panelOpacity}
            />
          </motion.div>
          <motion.div
            className="space-y-3"
            variants={radarContentItemMotion(reduceMotion)}
          >
            {(
              [
                ["showRoutes", "Show selected route"],
                ["showRouteWaypoints", "Show route waypoints"],
                ["showOnGround", "Show on-ground aircraft"],
                ["smoothMovement", "Smooth aircraft movement"],
                ["reduceMotion", "Reduce radar motion"],
                ["showUpdateIndicators", "Show update indicators"],
              ] as const
            ).map(([key, label]) => (
              <Label
                className="flex items-center justify-between gap-4"
                key={key}
              >
                {l(label)}
                <motion.span
                  animate={{ scale: settings[key] ? 1 : 0.92 }}
                  className="inline-flex"
                  transition={{ damping: 28, stiffness: 420, type: "spring" }}
                >
                  <Checkbox
                    checked={settings[key]}
                    onCheckedChange={(checked) => update(key, checked === true)}
                  />
                </motion.span>
              </Label>
            ))}
          </motion.div>
        </motion.div>
      </RadarAnimatedSheetContent>
    </Sheet>
  );
}
