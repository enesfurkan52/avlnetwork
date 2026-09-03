"use client";

import {
  Clipboard,
  Focus,
  LocateFixed,
  Route,
  RouteOff,
  UserRound,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import {
  radarEase,
  radarFadeSlideMotion,
  useRadarMotion,
} from "../motion/radar-motion";
import type { RadarAircraft } from "../types/radar";

function copy(value: string, label: string) {
  void navigator.clipboard
    .writeText(value)
    .then(() => toast.success(`${label} copied`));
}
function duration(since: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(since)) / 60_000),
  );
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function AircraftDetailPanel({
  aircraft,
  following,
  onCenter,
  onClose,
  onFitRoute,
  onFollow,
  onToggleRoute,
  routeVisible,
}: {
  aircraft: RadarAircraft;
  following: boolean;
  onCenter: () => void;
  onClose: () => void;
  onFitRoute: () => void;
  onFollow: () => void;
  onToggleRoute: () => void;
  routeVisible: boolean;
}) {
  const profileCopy = useTranslations("PublicPilotProfile");
  const { reduceMotion } = useRadarMotion();
  const [expandedAircraftId, setExpandedAircraftId] = useState<string | null>(
    null,
  );
  const expanded = expandedAircraftId === aircraft.connectionId;
  const p = aircraft.position;
  const rows = [
    ["Pilot", `${aircraft.pilotDisplayName} · ${aircraft.pilotId}`],
    ["Aircraft", `${aircraft.aircraftIcao} · ${aircraft.registration}`],
    [
      "Airline / livery",
      `${aircraft.airlineIcao} · ${aircraft.liveryIdentifier}`,
    ],
    ["Simulator", aircraft.simulator],
    ["Flight plan", aircraft.flightPlanId],
    [
      "Altitude",
      `${Math.round(p.pressureAltitude).toLocaleString()} ft · FL${p.flightLevel}`,
    ],
    [
      "Speed",
      `${Math.round(p.groundSpeed)} kt GS · ${Math.round(p.trueAirspeed)} kt TAS`,
    ],
    [
      "Heading / track",
      `${Math.round(p.heading).toString().padStart(3, "0")}° / ${Math.round(p.track).toString().padStart(3, "0")}°`,
    ],
    [
      "Vertical speed",
      `${Math.round(p.verticalSpeed).toLocaleString()} ft/min`,
    ],
    ["Squawk", aircraft.squawk],
    [
      "Connection",
      `${aircraft.connectionQuality} · ${duration(aircraft.onlineSince)}`,
    ],
    ["Network status", aircraft.connectionStatus],
    [
      "Last update",
      new Date(aircraft.lastUpdateTimestamp).toLocaleTimeString(),
    ],
    [
      "Model match",
      `${aircraft.modelMatching.model} · ${aircraft.modelMatching.matched ? "Matched" : "Fallback"}`,
    ],
  ];
  return (
    <section
      aria-label={`${aircraft.callsign} aircraft details`}
      className="performance-surface flex h-full flex-col border-l"
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          animate="visible"
          className="flex h-full flex-col"
          exit="exit"
          initial="hidden"
          key={aircraft.connectionId}
          variants={radarFadeSlideMotion(reduceMotion)}
        >
          <div className="border-border flex items-start justify-between border-b p-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="mono-value text-xl font-semibold">
                  {aircraft.callsign}
                </h2>
                <Badge variant="outline">{aircraft.status}</Badge>
              </div>
              <p className="text-muted-foreground mt-1 text-sm">
                {aircraft.departureIcao} → {aircraft.destinationIcao}
                {aircraft.estimatedArrivalTime
                  ? ` · ETA ${new Date(aircraft.estimatedArrivalTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </p>
            </div>
            <Button
              aria-label="Close aircraft details"
              onClick={onClose}
              size="icon"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="flex-1 scrollbar-thin overflow-y-auto p-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={onFollow}
                variant={following ? "default" : "outline"}
              >
                {following ? (
                  <>
                    <Focus />
                    Stop following
                  </>
                ) : (
                  <>
                    <LocateFixed />
                    Follow aircraft
                  </>
                )}
              </Button>
              <Button onClick={onCenter} variant="outline">
                <LocateFixed />
                Center
              </Button>
              <Button onClick={onFitRoute} variant="outline">
                <Route />
                Fit route
              </Button>
              <Button onClick={onToggleRoute} variant="outline">
                {routeVisible ? <RouteOff /> : <Route />}
                {routeVisible ? "Hide route" : "Show route"}
              </Button>
              <Button
                onClick={() => copy(aircraft.callsign, "Callsign")}
                variant="outline"
              >
                <Clipboard />
                Callsign
              </Button>
            </div>
            <motion.dl
              className="mt-5 divide-y divide-white/8"
              layout={!reduceMotion}
            >
              {rows.slice(0, 8).map(([label, value]) => (
                <motion.div
                  className="grid grid-cols-[7rem_1fr] gap-3 py-2.5 text-sm"
                  key={label}
                  layout={reduceMotion ? false : "position"}
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </motion.div>
              ))}
              <AnimatePresence initial={false}>
                {expanded
                  ? rows.slice(8).map(([label, value]) => (
                      <motion.div
                        animate={{ height: "auto", opacity: 1, y: 0 }}
                        className="grid grid-cols-[7rem_1fr] gap-3 overflow-hidden py-2.5 text-sm"
                        exit={{
                          height: 0,
                          opacity: 0,
                          y: reduceMotion ? 0 : -6,
                        }}
                        initial={
                          reduceMotion
                            ? { height: "auto", opacity: 1, y: 0 }
                            : { height: 0, opacity: 0, y: -6 }
                        }
                        key={label}
                        transition={{
                          duration: reduceMotion ? 0 : 0.22,
                          ease: radarEase,
                        }}
                      >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="text-right font-medium">{value}</dd>
                      </motion.div>
                    ))
                  : null}
              </AnimatePresence>
            </motion.dl>
            <motion.div layout={reduceMotion ? false : "position"}>
              <Button
                className="mt-2 w-full"
                onClick={() =>
                  setExpandedAircraftId((current) =>
                    current === aircraft.connectionId
                      ? null
                      : aircraft.connectionId,
                  )
                }
                variant="ghost"
              >
                {expanded ? "Compact details" : "Expand details"}
              </Button>
            </motion.div>
            <motion.div
              className="bg-muted mt-4 rounded-lg p-3"
              layout={reduceMotion ? false : "position"}
            >
              <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Planned route
              </p>
              <p className="mono-value mt-2 text-xs leading-relaxed">
                {aircraft.flightPlanRoute}
              </p>
            </motion.div>
            <motion.div
              className="mt-4 grid gap-2"
              layout={reduceMotion ? false : "position"}
            >
              <Button
                onClick={() =>
                  copy(
                    `${aircraft.callsign} ${aircraft.aircraftIcao} ${aircraft.departureIcao}-${aircraft.destinationIcao} FL${p.flightLevel}`,
                    "Flight summary",
                  )
                }
                variant="outline"
              >
                <Clipboard />
                Copy flight summary
              </Button>
              <Button
                onClick={() =>
                  copy(
                    `${window.location.origin}/radar?aircraft=${aircraft.callsign}`,
                    "Share link",
                  )
                }
                variant="outline"
              >
                <Clipboard />
                Copy share link
              </Button>
              <Button asChild variant="ghost">
                <Link href={`/pilots/${encodeURIComponent(aircraft.pilotId)}`}>
                  <UserRound />
                  {profileCopy("openProfile")}
                </Link>
              </Button>
            </motion.div>
          </div>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
