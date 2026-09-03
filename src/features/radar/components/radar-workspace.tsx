"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Focus,
  Gauge,
  LayoutDashboard,
  List,
  Radar as RadarIcon,
  RefreshCcw,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useHydratedReducedMotion } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { publicEnvironment } from "@/lib/env";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import {
  defaultRadarFilters,
  defaultRadarWeatherLoadState,
} from "../config/radar-config";
import { RadarMap, type RadarMapHandle } from "../map/radar-map";
import { RadarAnimatedSheetContent } from "../motion/radar-animated-sheet-content";
import {
  RadarMotionProvider,
  radarFadeSlideMotion,
  radarPanelVariants,
} from "../motion/radar-motion";
import { AircraftDetailPanel } from "../panels/aircraft-detail-panel";
import { AircraftList } from "../panels/aircraft-list";
import { createRadarDataSource } from "../services/create-radar-data-source";
import { RadarService } from "../services/radar-service";
import { radarRepository } from "../stores/radar-repository";
import type {
  RadarAircraft,
  RadarFilterState,
  RadarMapState,
  RadarPerformanceMetrics,
  RadarSettings,
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";
import { filterAircraft } from "../utils/filter-aircraft";
import { buildRadarUrl, parseRadarUrl } from "../utils/radar-url";
import { RadarSearch } from "./radar-search";
import { RadarStatusBar } from "./radar-status-bar";
import { RadarToolbar, type RadarLeftPanel } from "./radar-toolbar";

const emptyMetrics: RadarPerformanceMetrics = {
  sourceUpdateDurationMs: 0,
  approximateFps: 0,
  animationActive: false,
  trailPointCount: 0,
  bufferedPositionCount: 0,
};

export function RadarWorkspace() {
  const initialUrl = useMemo(() => parseRadarUrl(window.location.search), []);
  const debug =
    process.env.NODE_ENV !== "production" &&
    new URLSearchParams(window.location.search).get("debug") === "1";
  const [aircraft, setAircraft] = useState<readonly RadarAircraft[]>([]);
  const [connection, setConnection] = useState<
    "connected" | "reconnecting" | "disconnected"
  >("reconnecting");
  const [latency, setLatency] = useState(0);
  const [updatedAt, setUpdatedAt] = useState("");
  const [filters, setFilters] = useState<RadarFilterState>(defaultRadarFilters);
  const [settings, setSettings] = useState<RadarSettings>(() =>
    radarRepository.getSettings(),
  );
  const [weatherSettings, setWeatherSettings] = useState<RadarWeatherSettings>(
    () => radarRepository.getWeatherSettings(),
  );
  const [weatherLoadState, setWeatherLoadState] =
    useState<RadarWeatherLoadState>(defaultRadarWeatherLoadState);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [followInterrupted, setFollowInterrupted] = useState(false);
  const [activeLeftPanel, setActiveLeftPanel] = useState<RadarLeftPanel | null>(
    null,
  );
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [mapState, setMapState] = useState<RadarMapState>(initialUrl.map);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [metrics, setMetrics] = useState(emptyMetrics);
  const [ready, setReady] = useState(false);
  const systemReducedMotion = useHydratedReducedMotion();
  const reduceRadarMotion = settings.reduceMotion || systemReducedMotion;
  const mapRef = useRef<RadarMapHandle>(null);
  const restoredRef = useRef(false);
  const selectedIdRef = useRef<string | null>(null);
  const aircraftStateRef = useRef<readonly RadarAircraft[]>([]);
  const listOpen = activeLeftPanel === "list";
  const setListOpen = useCallback((open: boolean) => {
    setActiveLeftPanel((current) =>
      open ? "list" : current === "list" ? null : current,
    );
  }, []);

  useEffect(() => {
    if (!activeLeftPanel) return;

    const closeActiveLeftPanel = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveLeftPanel(null);
    };

    window.addEventListener("keydown", closeActiveLeftPanel);
    return () => window.removeEventListener("keydown", closeActiveLeftPanel);
  }, [activeLeftPanel]);

  useEffect(() => {
    radarRepository.saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    radarRepository.saveWeatherSettings(weatherSettings);
  }, [weatherSettings]);
  useEffect(() => {
    const service = new RadarService(createRadarDataSource());
    let mounted = true;
    const unsubscribe = service.subscribe((snapshot) => {
      if (!mounted) return;
      aircraftStateRef.current = snapshot.aircraft;
      setAircraft(snapshot.aircraft);
      setConnection(snapshot.connectionState);
      setLatency(snapshot.latencyMs);
      setUpdatedAt(snapshot.generatedAt);
      if (!restoredRef.current && snapshot.aircraft.length) {
        restoredRef.current = true;
        if (initialUrl.aircraft) {
          const match = snapshot.aircraft.find(
            (item) =>
              item.callsign.toUpperCase() ===
              initialUrl.aircraft?.toUpperCase(),
          );
          if (match) {
            selectedIdRef.current = match.connectionId;
            setSelectedId(match.connectionId);
            setFollowing(initialUrl.follow);
            setMobileDetailsOpen(true);
          } else toast.warning("The shared aircraft is no longer online.");
        }
      }
      const currentSelectedId = selectedIdRef.current;
      if (
        currentSelectedId &&
        !snapshot.aircraft.some(
          (item) => item.connectionId === currentSelectedId,
        )
      ) {
        toast.warning("The selected aircraft disconnected from the network.");
        selectedIdRef.current = null;
        setSelectedId(null);
        setFollowing(false);
      }
    });
    void service
      .connect()
      .then(() => {
        if (mounted) setReady(true);
      })
      .catch(() => {
        if (mounted) {
          setConnection("disconnected");
          setReady(true);
        }
      });
    return () => {
      mounted = false;
      unsubscribe();
      service.disconnect();
    };
  }, [initialUrl.aircraft, initialUrl.follow]);

  const visibleAircraft = useMemo(
    () =>
      filterAircraft(
        aircraft.filter(
          (item) => settings.showOnGround || !item.position.onGround,
        ),
        filters,
      ),
    [aircraft, filters, settings.showOnGround],
  );
  const selected = useMemo(
    () => aircraft.find((item) => item.connectionId === selectedId) ?? null,
    [aircraft, selectedId],
  );
  useEffect(() => {
    if (ready)
      window.history.replaceState(
        null,
        "",
        buildRadarUrl(mapState, selected?.callsign, following),
      );
  }, [following, mapState, ready, selected?.callsign]);

  const choose = useCallback((item: RadarAircraft) => {
    selectedIdRef.current = item.connectionId;
    setSelectedId(item.connectionId);
    setMobileDetailsOpen(true);
    mapRef.current?.centerAircraft(item);
  }, []);
  const stopFollowing = useCallback(() => {
    setFollowing(false);
    setFollowInterrupted(true);
  }, []);
  const updateMetrics = useCallback(
    (value: RadarPerformanceMetrics) => {
      if (debug) setMetrics(value);
    },
    [debug],
  );
  const updateMapState = useCallback(
    (value: RadarMapState) => setMapState(value),
    [],
  );
  const updateError = useCallback(
    (value: string | null) => setMapError(value),
    [],
  );
  const updateMapReady = useCallback(
    (value: boolean) => setMapReady(value),
    [],
  );
  const updateWeatherLoadState = useCallback(
    (value: RadarWeatherLoadState) => setWeatherLoadState(value),
    [],
  );
  const selectById = useCallback(
    (id: string) => {
      const item = aircraftStateRef.current.find(
        (candidate) => candidate.connectionId === id,
      );
      if (item) choose(item);
    },
    [choose],
  );

  const toggleFollow = () => {
    if (!selected) return;
    const next = !following;
    setFollowing(next);
    setFollowInterrupted(false);
    if (next) mapRef.current?.centerAircraft(selected);
  };
  const share = () => {
    const url = `${window.location.origin}${buildRadarUrl(mapRef.current?.getMapState() ?? mapState, selected?.callsign, following)}`;
    void navigator.clipboard.writeText(url);
    toast.success("Radar share link copied");
  };

  return (
    <RadarMotionProvider reduceMotion={reduceRadarMotion}>
      <div className="bg-background text-foreground relative h-dvh min-h-[32rem] overflow-hidden">
        <header
          className="performance-surface absolute top-0 right-0 left-0 z-40 flex h-14 items-center gap-2 border-b px-3"
          data-testid="radar-header"
        >
          <Button
            asChild
            aria-label="Return to AVL Network home"
            size="icon"
            variant="ghost"
          >
            <Link href="/">
              <ArrowLeft />
            </Link>
          </Button>
          <Link
            aria-label="AVL Network home"
            className="hidden shrink-0 rounded-md sm:block"
            href="/"
          >
            <Image
              alt=""
              aria-hidden="true"
              className="h-10 w-auto object-contain drop-shadow-[0_0_8px_rgba(14,116,166,0.32)]"
              data-testid="radar-header-logo"
              height={643}
              loading="eager"
              src="/images/radar-header-logo.png"
              width={1383}
            />
          </Link>
          <div className="text-primary ml-2 hidden items-center text-xs font-semibold tracking-widest md:flex">
            AVIATION LOUNGE RADAR
          </div>
          <div className="mx-auto min-w-0 flex-1 sm:max-w-xl lg:absolute lg:left-[calc(50%+0.75rem)] lg:w-[min(36rem,calc(100%-36rem))] lg:max-w-none lg:-translate-x-1/2">
            <RadarSearch aircraft={aircraft} onSelect={choose} />
          </div>
          <Button
            asChild
            aria-label="Open dashboard"
            className="ml-auto"
            size="icon"
            variant="outline"
          >
            <Link href="/dashboard">
              <LayoutDashboard />
            </Link>
          </Button>
        </header>
        <main
          className="absolute top-14 right-0 bottom-7 left-0"
          id="main-content"
          tabIndex={-1}
        >
          <RadarMap
            aircraft={visibleAircraft}
            following={following}
            initialMapState={initialUrl.map}
            onError={updateError}
            onMapStateChange={updateMapState}
            onMetrics={updateMetrics}
            onReadyChange={updateMapReady}
            onSelect={selectById}
            onStopFollowing={stopFollowing}
            onWeatherLoadStateChange={updateWeatherLoadState}
            ref={mapRef}
            selected={selected}
            settings={settings}
            weatherSettings={weatherSettings}
          />
          <RadarToolbar
            activeLeftPanel={activeLeftPanel}
            filters={filters}
            onCopyPosition={() => {
              const state = mapRef.current?.getMapState() ?? mapState;
              void navigator.clipboard.writeText(
                `${state.latitude.toFixed(5)}, ${state.longitude.toFixed(5)} · z${state.zoom.toFixed(2)}`,
              );
            }}
            onFilters={setFilters}
            onFit={() => mapRef.current?.fitAircraft()}
            onLeftPanelChange={setActiveLeftPanel}
            onResetBearing={() => mapRef.current?.resetBearing()}
            onResetView={() => mapRef.current?.resetView()}
            onSettings={setSettings}
            onShare={share}
            onWeather={setWeatherSettings}
            onWeatherRetry={() => mapRef.current?.retryWeather()}
            settings={settings}
            weatherConfigured={publicEnvironment.radarWeatherEnabled}
            weatherLoadState={weatherLoadState}
            weatherSettings={weatherSettings}
          />
          <AnimatePresence initial={false}>
            {listOpen ? (
              <motion.div
                animate="visible"
                className="absolute top-0 bottom-0 left-[4.25rem] z-20 hidden w-[min(22rem,35vw)] pt-0 md:block"
                data-motion-panel="desktop-list"
                exit="exit"
                initial="hidden"
                key="desktop-aircraft-list"
                variants={radarPanelVariants("left", reduceRadarMotion)}
              >
                <AircraftList
                  aircraft={visibleAircraft}
                  onClose={() => setListOpen(false)}
                  onFollow={(item) => {
                    choose(item);
                    setFollowing(true);
                  }}
                  onSelect={choose}
                  selectedId={selectedId ?? undefined}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {selected ? (
              <motion.div
                animate="visible"
                className="absolute top-0 right-0 bottom-0 z-20 hidden w-[min(25rem,36vw)] md:block"
                data-motion-panel="desktop-details"
                exit="exit"
                initial="hidden"
                key="desktop-aircraft-details"
                variants={radarPanelVariants("right", reduceRadarMotion)}
              >
                <div
                  className="h-full"
                  style={{ opacity: settings.panelOpacity }}
                >
                  <AircraftDetailPanel
                    aircraft={selected}
                    following={following}
                    onCenter={() => mapRef.current?.centerAircraft(selected)}
                    onClose={() => {
                      selectedIdRef.current = null;
                      setSelectedId(null);
                      setFollowing(false);
                    }}
                    onFitRoute={() => mapRef.current?.fitRoute(selected)}
                    onFollow={toggleFollow}
                    onToggleRoute={() =>
                      setSettings((value) => ({
                        ...value,
                        showRoutes: !value.showRoutes,
                      }))
                    }
                    routeVisible={settings.showRoutes}
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {followInterrupted && selected ? (
              <motion.div
                animate="visible"
                className="absolute right-4 bottom-4 z-30"
                exit="exit"
                initial="hidden"
                key="restore-follow"
                variants={radarFadeSlideMotion(reduceRadarMotion)}
              >
                <Button
                  className="shadow-xl"
                  onClick={() => {
                    setFollowing(true);
                    setFollowInterrupted(false);
                  }}
                >
                  <Focus />
                  Restore follow
                </Button>
              </motion.div>
            ) : null}
          </AnimatePresence>
          {!mapError && (!ready || !mapReady) ? (
            <div className="bg-background/90 absolute inset-0 z-10 flex items-center justify-center">
              <p className="text-muted-foreground flex items-center gap-2">
                <RadarIcon className="text-primary animate-pulse" />
                {ready
                  ? "Loading dark vector map…"
                  : "Connecting to AVL Network…"}
              </p>
            </div>
          ) : null}
          {mapError ? (
            <div className="bg-card border-destructive/50 absolute top-4 left-1/2 z-50 flex max-w-lg -translate-x-1/2 items-center gap-3 rounded-xl border p-3 shadow-2xl">
              <AlertTriangle className="text-destructive" />
              <p className="text-sm">{mapError}</p>
              <Button
                onClick={() => mapRef.current?.retryStyle()}
                size="sm"
                variant="outline"
              >
                <RefreshCcw />
                Retry map
              </Button>
              <Button
                aria-label="Dismiss map error"
                onClick={() => setMapError(null)}
                size="icon"
                variant="ghost"
              >
                <X />
              </Button>
            </div>
          ) : null}
          {!mapError && ready && connection !== "connected" ? (
            <div
              aria-live="polite"
              className="surface-raised absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border px-3 py-2 text-sm"
              data-testid="radar-realtime-status"
              role="status"
            >
              <RadarIcon className="text-primary size-4 animate-pulse" />
              <span>
                {connection === "disconnected"
                  ? "AVL realtime service unavailable — retrying…"
                  : "Reconnecting to AVL Network…"}
              </span>
            </div>
          ) : null}
          {ready && !aircraft.length ? (
            <div className="bg-card absolute top-1/2 left-1/2 z-20 -translate-1/2 rounded-xl border p-6 text-center">
              <h2 className="font-semibold">No aircraft online</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                No AVL pilots are currently connected to the network.
              </p>
            </div>
          ) : null}
          {ready && aircraft.length > 0 && !visibleAircraft.length ? (
            <div className="bg-card absolute top-1/2 left-1/2 z-20 -translate-1/2 rounded-xl border p-6 text-center">
              <h2 className="font-semibold">No aircraft match these filters</h2>
              <Button
                className="mt-3"
                onClick={() => setFilters(defaultRadarFilters)}
                variant="outline"
              >
                Clear filters
              </Button>
            </div>
          ) : null}
          <Button
            aria-label="Open aircraft list"
            className="absolute bottom-3 left-3 z-30 md:hidden"
            onClick={() => setListOpen(true)}
            size="icon"
          >
            <List />
          </Button>
          <Sheet modal={false} onOpenChange={setListOpen} open={listOpen}>
            <RadarAnimatedSheetContent
              className="w-[min(25rem,calc(100vw-4.25rem))] p-0 md:hidden"
              onInteractOutside={(event) => event.preventDefault()}
              open={listOpen}
              showCloseButton={false}
              side="left"
              style={{ left: "4.25rem" }}
            >
              <SheetHeader className="sr-only">
                <SheetTitle>Online aircraft</SheetTitle>
                <SheetDescription>Select an online aircraft.</SheetDescription>
              </SheetHeader>
              <AircraftList
                aircraft={visibleAircraft}
                onClose={() => setListOpen(false)}
                onFollow={(item) => {
                  choose(item);
                  setFollowing(true);
                  setListOpen(false);
                }}
                onSelect={(item) => {
                  choose(item);
                  setListOpen(false);
                }}
                selectedId={selectedId ?? undefined}
              />
            </RadarAnimatedSheetContent>
          </Sheet>
          <Sheet
            modal={false}
            onOpenChange={setMobileDetailsOpen}
            open={mobileDetailsOpen && Boolean(selected)}
          >
            <RadarAnimatedSheetContent
              className="max-h-[86dvh] w-[calc(100vw-4.25rem)] rounded-t-2xl p-0 md:hidden"
              onInteractOutside={(event) => event.preventDefault()}
              open={mobileDetailsOpen && Boolean(selected)}
              showCloseButton={false}
              side="bottom"
              style={{ left: "4.25rem" }}
            >
              <SheetHeader className="sr-only">
                <SheetTitle>Aircraft details</SheetTitle>
                <SheetDescription>
                  Live aircraft information and actions.
                </SheetDescription>
              </SheetHeader>
              {selected ? (
                <AircraftDetailPanel
                  aircraft={selected}
                  following={following}
                  onCenter={() => mapRef.current?.centerAircraft(selected)}
                  onClose={() => setMobileDetailsOpen(false)}
                  onFitRoute={() => mapRef.current?.fitRoute(selected)}
                  onFollow={toggleFollow}
                  onToggleRoute={() =>
                    setSettings((value) => ({
                      ...value,
                      showRoutes: !value.showRoutes,
                    }))
                  }
                  routeVisible={settings.showRoutes}
                />
              ) : null}
            </RadarAnimatedSheetContent>
          </Sheet>
          {debug ? (
            <aside className="bg-card/95 border-border absolute right-3 bottom-3 z-40 w-60 rounded-xl border p-3 text-xs shadow-xl">
              <div className="mb-2 flex items-center gap-2 font-semibold">
                <Gauge className="text-primary size-4" />
                Performance
              </div>
              <div className="text-muted-foreground grid grid-cols-2 gap-1">
                <span>Rendered</span>
                <span className="text-foreground text-right">
                  {visibleAircraft.length}/{aircraft.length}
                </span>
                <span>Source</span>
                <span className="text-foreground text-right">
                  {metrics.sourceUpdateDurationMs.toFixed(2)} ms
                </span>
                <span>FPS</span>
                <span className="text-foreground text-right">
                  {metrics.approximateFps}
                </span>
                <span>Buffers</span>
                <span className="text-foreground text-right">
                  {metrics.bufferedPositionCount}
                </span>
                <span>Trail points</span>
                <span className="text-foreground text-right">
                  {metrics.trailPointCount}
                </span>
              </div>
            </aside>
          ) : null}
        </main>
        <RadarStatusBar
          connection={connection}
          latency={latency}
          online={aircraft.length}
          selected={selected?.callsign}
          updatedAt={updatedAt}
          visible={visibleAircraft.length}
          zoom={mapState.zoom}
        />
        <div aria-live="polite" className="sr-only">
          {selected ? `${selected.callsign} selected` : "No aircraft selected"}
        </div>
      </div>
    </RadarMotionProvider>
  );
}
