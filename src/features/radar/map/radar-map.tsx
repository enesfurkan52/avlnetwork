"use client";

import type { Feature, LineString, Point } from "geojson";
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type MapSourceDataEvent,
} from "maplibre-gl";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

import { radarConfig, trailPointLimits } from "../config/radar-config";
import { publicEnvironment } from "@/lib/env";
import type {
  RadarAircraft,
  RadarMapState,
  RadarPerformanceMetrics,
  RadarSettings,
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";
import { PositionInterpolator } from "../utils/interpolation";
import { installRadarLayers } from "./radar-layers";
import { aircraftImage } from "./aircraft-icons";
import {
  installAirportSurfaceLayers,
  syncAirportSurfaceSources,
} from "./airport-surface-layers";
import {
  emptyAirportSurfaceCollections,
  fetchAirportSurfaceViewport,
} from "../services/airport-surface-service";
import { createOpenFreeMapDarkStyle } from "./openfreemap-style";
import {
  openWeatherRefreshIntervalMs,
  openWeatherSourceId,
  refreshOpenWeatherLayer,
  removeOpenWeatherLayer,
  shouldAutoRefreshOpenWeatherLayer,
  syncOpenWeatherLayer,
} from "./openweather-layer";

const airportSurfaceMinimumZoom = 9.5;

export interface RadarMapHandle {
  resetView(): void;
  resetBearing(): void;
  fitAircraft(): void;
  centerAircraft(aircraft: RadarAircraft): void;
  fitRoute(aircraft: RadarAircraft): void;
  getMapState(): RadarMapState;
  retryStyle(): void;
  retryWeather(): void;
}

interface RadarMapProps {
  aircraft: readonly RadarAircraft[];
  selected: RadarAircraft | null;
  following: boolean;
  settings: RadarSettings;
  initialMapState: RadarMapState;
  onMapStateChange: (state: RadarMapState) => void;
  onMetrics: (metrics: RadarPerformanceMetrics) => void;
  onReadyChange: (ready: boolean) => void;
  onSelect: (connectionId: string) => void;
  onStopFollowing: () => void;
  onError: (message: string | null) => void;
  onWeatherLoadStateChange: (state: RadarWeatherLoadState) => void;
  weatherSettings: RadarWeatherSettings;
}

function getMapState(map: MapLibreMap): RadarMapState {
  const center = map.getCenter();
  return {
    latitude: center.lat,
    longitude: center.lng,
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  };
}

function hasVisibleBasemap(map: MapLibreMap) {
  const canvas = map.getCanvas();
  if (canvas.width === 0 || canvas.height === 0) {
    return false;
  }

  const basemapLayers = map
    .getStyle()
    .layers.filter(
      (layer) => layer.type !== "background" && !layer.id.startsWith("radar-"),
    )
    .map((layer) => layer.id);

  if (!basemapLayers.length) return false;

  try {
    return map.queryRenderedFeatures({ layers: basemapLayers }).length > 0;
  } catch {
    return false;
  }
}

function syncRouteAndTrailSources(
  map: MapLibreMap,
  aircraft: readonly RadarAircraft[],
  selected: RadarAircraft | null,
  settings: RadarSettings,
) {
  const trails = map.getSource("radar-trails") as GeoJSONSource | undefined;
  const routeSource = map.getSource("radar-route") as GeoJSONSource | undefined;
  const routePoints = map.getSource("radar-route-points") as
    GeoJSONSource | undefined;
  if (!trails || !routeSource || !routePoints) return;

  const trailFeatures: Feature<LineString>[] = [];
  const now = Date.now();
  for (const item of aircraft) {
    const selectedAircraft = item.connectionId === selected?.connectionId;
    const points = selectedAircraft
      ? item.recentPositionHistory.slice(-trailPointLimits.selected)
      : item.recentPositionHistory
          .filter(
            (point) =>
              now - Date.parse(point.timestamp) <=
              trailPointLimits.unselectedWindowMs,
          )
          .slice(-trailPointLimits.unselected);
    if (points.length > 1) {
      trailFeatures.push({
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: points.map((point) => [point.longitude, point.latitude]),
        },
      });
    }
  }
  trails.setData({ type: "FeatureCollection", features: trailFeatures });

  const waypoints = selected?.routeWaypoints ?? [];
  const splitIndex =
    selected && waypoints.length > 1
      ? waypoints.slice(0, -1).reduce(
          (best, point, index) => {
            const next = waypoints[index + 1]!;
            const latitudeScale = Math.cos(
              (selected.position.latitude * Math.PI) / 180,
            );
            const ax = point.longitude * latitudeScale;
            const ay = point.latitude;
            const bx = next.longitude * latitudeScale;
            const by = next.latitude;
            const px = selected.position.longitude * latitudeScale;
            const py = selected.position.latitude;
            const dx = bx - ax;
            const dy = by - ay;
            const denominator = dx * dx + dy * dy;
            const fraction = denominator
              ? Math.max(
                  0,
                  Math.min(1, ((px - ax) * dx + (py - ay) * dy) / denominator),
                )
              : 0;
            const distance =
              (px - (ax + fraction * dx)) ** 2 +
              (py - (ay + fraction * dy)) ** 2;
            return distance < best.distance
              ? { index: index + 1, distance }
              : best;
          },
          { index: 1, distance: Number.POSITIVE_INFINITY },
        ).index
      : 0;
  const routeFeatures: Feature<LineString>[] =
    settings.showRoutes && waypoints.length
      ? [
          {
            type: "Feature",
            properties: { section: "completed" },
            geometry: {
              type: "LineString",
              coordinates: waypoints
                .slice(0, splitIndex + 1)
                .map((point) => [point.longitude, point.latitude]),
            },
          },
          {
            type: "Feature",
            properties: { section: "remaining" },
            geometry: {
              type: "LineString",
              coordinates: waypoints
                .slice(splitIndex)
                .map((point) => [point.longitude, point.latitude]),
            },
          },
        ]
      : [];
  routeSource.setData({ type: "FeatureCollection", features: routeFeatures });

  const pointFeatures: Feature<Point>[] =
    settings.showRoutes && settings.showRouteWaypoints
      ? waypoints.map((point, index) => ({
          type: "Feature",
          properties: {
            name: point.name,
            endpoint: index === 0 || index === waypoints.length - 1,
          },
          geometry: {
            type: "Point",
            coordinates: [point.longitude, point.latitude],
          },
        }))
      : [];
  routePoints.setData({ type: "FeatureCollection", features: pointFeatures });
}

export const RadarMap = forwardRef<RadarMapHandle, RadarMapProps>(
  function RadarMap(
    {
      aircraft,
      selected,
      following,
      settings,
      initialMapState,
      onMapStateChange,
      onMetrics,
      onReadyChange,
      onSelect,
      onStopFollowing,
      onError,
      onWeatherLoadStateChange,
      weatherSettings,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const retryStyleRef = useRef<() => void>(() => undefined);
    const aircraftRef = useRef(aircraft);
    const selectedRef = useRef(selected);
    const followingRef = useRef(following);
    const settingsRef = useRef(settings);
    const weatherSettingsRef = useRef(weatherSettings);
    const syncWeatherRef = useRef<(refresh: boolean) => void>(() => undefined);
    const lastWeatherStateRef = useRef<RadarWeatherLoadState>({
      status: "idle",
      message: null,
      updatedAt: null,
    });
    const interpolatorRef = useRef(new PositionInterpolator());
    const animationRef = useRef<number | null>(null);
    const lastSourceUpdateRef = useRef(0);
    const frameTimesRef = useRef<number[]>([]);
    const airportSurfacesRef = useRef(emptyAirportSurfaceCollections());

    aircraftRef.current = aircraft;
    selectedRef.current = selected;
    followingRef.current = following;
    settingsRef.current = settings;
    weatherSettingsRef.current = weatherSettings;
    for (const item of aircraft) {
      interpolatorRef.current.push(item.connectionId, item.position);
    }

    useImperativeHandle(
      ref,
      () => ({
        resetView: () =>
          mapRef.current?.easeTo({
            center: [
              radarConfig.defaultMapState.longitude,
              radarConfig.defaultMapState.latitude,
            ],
            zoom: radarConfig.defaultMapState.zoom,
            bearing: 0,
            pitch: 0,
          }),
        resetBearing: () => mapRef.current?.easeTo({ bearing: 0, pitch: 0 }),
        fitAircraft: () => {
          const map = mapRef.current;
          if (!map || !aircraftRef.current.length) return;
          const bounds = new maplibregl.LngLatBounds();
          for (const item of aircraftRef.current) {
            bounds.extend([item.position.longitude, item.position.latitude]);
          }
          map.fitBounds(bounds, { padding: 90, maxZoom: 9 });
        },
        centerAircraft: (item) =>
          mapRef.current?.easeTo({
            center: [item.position.longitude, item.position.latitude],
            zoom: Math.max(mapRef.current.getZoom(), 7),
          }),
        fitRoute: (item) => {
          const map = mapRef.current;
          if (!map || !item.routeWaypoints.length) return;
          const bounds = new maplibregl.LngLatBounds();
          for (const point of item.routeWaypoints) {
            bounds.extend([point.longitude, point.latitude]);
          }
          map.fitBounds(bounds, { padding: 100, maxZoom: 9 });
        },
        getMapState: () =>
          mapRef.current ? getMapState(mapRef.current) : initialMapState,
        retryStyle: () => retryStyleRef.current(),
        retryWeather: () => syncWeatherRef.current(true),
      }),
      [initialMapState],
    );

    useEffect(() => {
      if (!containerRef.current || mapRef.current) return;
      const interpolator = interpolatorRef.current;
      onReadyChange(false);
      const container = containerRef.current;
      container.dataset.basemapReady = "false";

      let map: MapLibreMap;
      try {
        map = new maplibregl.Map({
          container,
          style: createOpenFreeMapDarkStyle(),
          center: [initialMapState.longitude, initialMapState.latitude],
          zoom: initialMapState.zoom,
          bearing: initialMapState.bearing,
          pitch: initialMapState.pitch,
          maxPitch: 70,
          attributionControl: {
            compact: false,
            customAttribution:
              '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">&copy; OpenStreetMap contributors</a>',
          },
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        onError(`The interactive map could not start: ${detail}`);
        return;
      }
      mapRef.current = map;
      map.addControl(
        new maplibregl.NavigationControl({ visualizePitch: true }),
        "bottom-left",
      );
      map.addControl(new maplibregl.FullscreenControl(), "bottom-left");
      const canvas = map.getCanvas();
      Object.assign(canvas.style, {
        display: "block",
        inset: "0",
        opacity: "1",
        position: "absolute",
        visibility: "visible",
      });

      const resize = () => {
        map.resize();
        map.triggerRepaint();
      };
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);
      window.addEventListener("resize", resize);
      const initialResizeFrame = requestAnimationFrame(resize);

      let moveTimer: ReturnType<typeof setTimeout> | null = null;
      let hoverTimer: ReturnType<typeof setTimeout> | null = null;
      let hoverPopup: maplibregl.Popup | null = null;
      let readinessTimer: ReturnType<typeof setTimeout> | null = null;
      let lastMapError: string | null = null;
      let basemapReady = false;
      let airportSurfaceAbortController: AbortController | null = null;
      let airportSurfaceRequestSequence = 0;
      let lastAirportSurfaceViewport = "";

      const clearAirportSurfaces = () => {
        airportSurfacesRef.current = emptyAirportSurfaceCollections();
        if (map.isStyleLoaded()) {
          syncAirportSurfaceSources(map, airportSurfacesRef.current);
        }
      };
      const refreshAirportSurfaces = async () => {
        const zoom = map.getZoom();
        if (zoom < airportSurfaceMinimumZoom) {
          airportSurfaceAbortController?.abort();
          airportSurfaceAbortController = null;
          lastAirportSurfaceViewport = "";
          clearAirportSurfaces();
          return;
        }
        const bounds = map.getBounds();
        const viewport = {
          west: bounds.getWest(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          north: bounds.getNorth(),
        };
        const viewportKey = [
          viewport.west,
          viewport.south,
          viewport.east,
          viewport.north,
          Math.floor(zoom * 4) / 4,
        ]
          .map((value) => value.toFixed(4))
          .join(":");
        if (viewportKey === lastAirportSurfaceViewport) return;
        lastAirportSurfaceViewport = viewportKey;
        airportSurfaceAbortController?.abort();
        const controller = new AbortController();
        airportSurfaceAbortController = controller;
        const sequence = ++airportSurfaceRequestSequence;
        try {
          const surfaces = await fetchAirportSurfaceViewport(
            viewport,
            zoom,
            controller.signal,
          );
          if (
            controller.signal.aborted ||
            sequence !== airportSurfaceRequestSequence
          ) {
            return;
          }
          airportSurfacesRef.current = surfaces;
          if (map.isStyleLoaded()) syncAirportSurfaceSources(map, surfaces);
        } catch (error) {
          if (controller.signal.aborted) return;
          console.warn("Radar airport surfaces could not be loaded", {
            error: error instanceof Error ? error.message : String(error),
          });
          clearAirportSurfaces();
        }
      };

      const updateWeatherState = (
        status: RadarWeatherLoadState["status"],
        message: string | null = null,
      ) => {
        const previous = lastWeatherStateRef.current;
        if (previous.status === status && previous.message === message) return;
        const nextState: RadarWeatherLoadState = {
          status,
          message,
          updatedAt: status === "ready" ? new Date().toISOString() : null,
        };
        lastWeatherStateRef.current = nextState;
        onWeatherLoadStateChange(nextState);
      };
      const syncWeather = (refresh: boolean) => {
        if (!map.getLayer("radar-trails")) return;
        const current = weatherSettingsRef.current;
        if (current.layer === "none") {
          removeOpenWeatherLayer(map);
          updateWeatherState("idle");
          return;
        }
        if (!publicEnvironment.radarWeatherEnabled) {
          removeOpenWeatherLayer(map);
          updateWeatherState("error", "Weather layers are not configured.");
          return;
        }
        try {
          if (refresh) {
            updateWeatherState("loading");
            refreshOpenWeatherLayer(map, current);
          } else {
            const result = syncOpenWeatherLayer(map, current);
            if (result?.tilesChanged) updateWeatherState("loading");
          }
        } catch {
          updateWeatherState(
            "error",
            "OpenWeather tiles could not be loaded. Check Maps 1.0 access and try again.",
          );
        }
      };
      syncWeatherRef.current = syncWeather;

      const setReady = (ready: boolean) => {
        basemapReady = ready;
        container.dataset.basemapReady = String(ready);
        onReadyChange(ready);
      };
      const clearReadinessTimer = () => {
        if (!readinessTimer) return;
        clearTimeout(readinessTimer);
        readinessTimer = null;
      };
      const handleStyleLoad = () => {
        clearReadinessTimer();
        setReady(false);
        lastMapError = null;
        onError(null);
        try {
          installAirportSurfaceLayers(map);
          syncAirportSurfaceSources(map, airportSurfacesRef.current);
          installRadarLayers(map, aircraftImage);
          syncWeather(false);
          syncRouteAndTrailSources(
            map,
            aircraftRef.current,
            selectedRef.current,
            settingsRef.current,
          );
          map.resize();
          map.triggerRepaint();
          void refreshAirportSurfaces();
          readinessTimer = setTimeout(() => {
            if (basemapReady) return;
            onError(
              lastMapError ??
                "OpenFreeMap vector tiles could not be rendered. Check browser WebGL support and the OpenFreeMap connection.",
            );
          }, 12_000);
        } catch (error) {
          onError(
            error instanceof Error
              ? error.message
              : "OpenFreeMap radar layers could not be installed.",
          );
        }
      };
      const handleMapError = (event: maplibregl.ErrorEvent) => {
        const message = event.error?.message ?? "";
        if (
          message.toLowerCase().includes("openweathermap") ||
          message.includes(openWeatherSourceId)
        ) {
          updateWeatherState(
            "error",
            "OpenWeather tiles could not be loaded. Check Maps 1.0 access and try again.",
          );
          return;
        }
        if (basemapReady) return;
        lastMapError = message || "OpenFreeMap failed to load.";
      };
      const handleSourceData = (event: MapSourceDataEvent) => {
        if (
          event.sourceId === openWeatherSourceId &&
          (event.isSourceLoaded || event.tile?.state === "loaded") &&
          weatherSettingsRef.current.layer !== "none"
        ) {
          // A raster source can keep prefetching tiles outside the visible
          // viewport. The first successfully decoded tile proves the selected
          // overlay is live; waiting for every outstanding request can leave
          // the UI in a permanent loading state on wide displays.
          updateWeatherState("ready");
        }
      };
      const handleMapIdle = () => {
        if (
          weatherSettingsRef.current.layer !== "none" &&
          map.getSource(openWeatherSourceId) &&
          map.isSourceLoaded(openWeatherSourceId)
        ) {
          // MapLibre may emit the final all-tiles-loaded transition only as a
          // map idle event. Resolve the overlay before the basemap early return
          // so a ready basemap cannot leave weather stuck in "loading".
          updateWeatherState("ready");
        }
        if (basemapReady || !hasVisibleBasemap(map)) return;
        clearReadinessTimer();
        onError(null);
        setReady(true);
      };
      const handleMapRender = () => {
        if (!basemapReady && hasVisibleBasemap(map)) handleMapIdle();
      };
      const retryStyle = () => {
        clearReadinessTimer();
        setReady(false);
        lastMapError = null;
        onError(null);
        map.setStyle(createOpenFreeMapDarkStyle());
      };
      retryStyleRef.current = retryStyle;
      const handleMoveEnd = () => {
        if (moveTimer) clearTimeout(moveTimer);
        moveTimer = setTimeout(() => onMapStateChange(getMapState(map)), 400);
        void refreshAirportSurfaces();
      };
      const handleManualMove = (
        event: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent,
      ) => {
        if (event.originalEvent && followingRef.current) onStopFollowing();
      };
      const handleAircraftClick = (event: maplibregl.MapLayerMouseEvent) => {
        const id = event.features?.[0]?.properties?.id as string | undefined;
        if (id) onSelect(id);
      };
      const handleAircraftEnter = (event: maplibregl.MapLayerMouseEvent) => {
        map.getCanvas().style.cursor = "pointer";
        if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
          return;
        const id = event.features?.[0]?.properties?.id as string | undefined;
        const item = aircraftRef.current.find(
          (candidate) => candidate.connectionId === id,
        );
        if (!item) return;
        if (hoverTimer) clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          const content = document.createElement("div");
          content.className = "radar-hover-card";
          const title = document.createElement("strong");
          title.textContent = `${item.callsign} · ${item.aircraftIcao}`;
          const details = document.createElement("span");
          details.textContent = `${item.departureIcao} → ${item.destinationIcao} · FL${item.position.flightLevel} · ${Math.round(item.position.groundSpeed)} kt · ${Math.round(item.position.verticalSpeed)} ft/min`;
          const online = document.createElement("span");
          online.textContent = `Online ${Math.floor((Date.now() - Date.parse(item.onlineSince)) / 60_000)} min`;
          content.append(title, details, online);
          hoverPopup = new maplibregl.Popup({
            className: "radar-aircraft-popup",
            closeButton: false,
            closeOnClick: false,
            offset: 18,
          })
            .setLngLat([item.position.longitude, item.position.latitude])
            .setDOMContent(content)
            .addTo(map);
        }, 180);
      };
      const handleAircraftLeave = () => {
        map.getCanvas().style.cursor = "";
        if (hoverTimer) clearTimeout(hoverTimer);
        hoverTimer = null;
        hoverPopup?.remove();
        hoverPopup = null;
      };

      map.on("style.load", handleStyleLoad);
      map.on("error", handleMapError);
      map.on("idle", handleMapIdle);
      map.on("render", handleMapRender);
      map.on("sourcedata", handleSourceData);
      map.on("moveend", handleMoveEnd);
      map.on("dragstart", handleManualMove);
      map.on("rotatestart", handleManualMove);
      map.on("pitchstart", handleManualMove);
      map.on("click", "radar-aircraft-symbols", handleAircraftClick);
      map.on("mouseenter", "radar-aircraft-symbols", handleAircraftEnter);
      map.on("mouseleave", "radar-aircraft-symbols", handleAircraftLeave);

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        setReady(false);
        onError("The browser lost the WebGL map context.");
      };
      const handleContextRestored = () => {
        onError(null);
        map.resize();
        map.triggerRepaint();
      };
      canvas.addEventListener("webglcontextlost", handleContextLost);
      canvas.addEventListener("webglcontextrestored", handleContextRestored);

      const animate = (time: number) => {
        frameTimesRef.current = [
          ...frameTimesRef.current.filter((item) => time - item < 1_000),
          time,
        ];
        const preset = settingsRef.current.performancePreset;
        const interval =
          preset === "quality" ? 50 : preset === "balanced" ? 100 : 200;
        const source = map.getSource("radar-aircraft") as
          GeoJSONSource | undefined;
        if (
          source &&
          time - lastSourceUpdateRef.current >= interval &&
          !document.hidden
        ) {
          const started = performance.now();
          const currentSelected = selectedRef.current;
          const features: Feature<Point>[] = aircraftRef.current.map((item) => {
            const position = settingsRef.current.smoothMovement
              ? (interpolator.sample(item.connectionId) ?? item.position)
              : item.position;
            const selectedState =
              currentSelected?.connectionId === item.connectionId;
            const emergency = ["7500", "7600", "7700"].includes(item.squawk);
            const stale =
              Date.now() - Date.parse(item.lastUpdateTimestamp) >
              radarConfig.staleAfterMs;
            const state = selectedState
              ? followingRef.current
                ? "followed"
                : "selected"
              : emergency
                ? "emergency"
                : stale
                  ? "stale"
                  : position.onGround
                    ? "ground"
                    : "normal";
            const labelMode = settingsRef.current.labelMode;
            const label =
              labelMode === "hidden"
                ? ""
                : labelMode === "callsign"
                  ? item.callsign
                  : labelMode === "compact"
                    ? `${item.callsign} · FL${position.flightLevel}`
                    : `${item.callsign} ${item.aircraftIcao}\nFL${position.flightLevel} · ${Math.round(position.groundSpeed)} kt`;
            return {
              type: "Feature",
              id: item.connectionId,
              properties: {
                id: item.connectionId,
                icon: `${item.visualProfile.iconKey}-${state}`,
                heading: position.heading,
                selected: selectedState,
                size: settingsRef.current.iconSize,
                visualScale: item.visualProfile.relativeScale,
                label,
              },
              geometry: {
                type: "Point",
                coordinates: [position.longitude, position.latitude],
              },
            };
          });
          source.setData({ type: "FeatureCollection", features });
          if (followingRef.current && currentSelected) {
            const position =
              interpolator.sample(currentSelected.connectionId) ??
              currentSelected.position;
            map.easeTo({
              center: [position.longitude, position.latitude],
              duration: settingsRef.current.reduceMotion ? 0 : 150,
            });
          }
          lastSourceUpdateRef.current = time;
          onMetrics({
            sourceUpdateDurationMs: performance.now() - started,
            approximateFps: frameTimesRef.current.length,
            animationActive: true,
            trailPointCount: aircraftRef.current.reduce(
              (sum, item) => sum + item.recentPositionHistory.length,
              0,
            ),
            bufferedPositionCount: interpolator.bufferedPositionCount,
          });
        }
        animationRef.current = requestAnimationFrame(animate);
      };
      animationRef.current = requestAnimationFrame(animate);

      return () => {
        clearReadinessTimer();
        airportSurfaceAbortController?.abort();
        retryStyleRef.current = () => undefined;
        syncWeatherRef.current = () => undefined;
        resizeObserver.disconnect();
        window.removeEventListener("resize", resize);
        cancelAnimationFrame(initialResizeFrame);
        if (moveTimer) clearTimeout(moveTimer);
        if (hoverTimer) clearTimeout(hoverTimer);
        hoverPopup?.remove();
        if (animationRef.current) cancelAnimationFrame(animationRef.current);
        canvas.removeEventListener("webglcontextlost", handleContextLost);
        canvas.removeEventListener(
          "webglcontextrestored",
          handleContextRestored,
        );
        interpolator.clear();
        map.remove();
        mapRef.current = null;
      };
    }, [
      initialMapState,
      onError,
      onMapStateChange,
      onMetrics,
      onReadyChange,
      onSelect,
      onStopFollowing,
      onWeatherLoadStateChange,
    ]);

    useEffect(() => {
      syncWeatherRef.current(false);
      if (!shouldAutoRefreshOpenWeatherLayer(weatherSettings.layer)) {
        return;
      }

      const refreshWeather = () => {
        if (!document.hidden) syncWeatherRef.current(true);
      };
      const timer = window.setInterval(
        refreshWeather,
        openWeatherRefreshIntervalMs,
      );
      const handleVisibilityChange = () => {
        if (!document.hidden) refreshWeather();
      };
      document.addEventListener("visibilitychange", handleVisibilityChange);
      return () => {
        window.clearInterval(timer);
        document.removeEventListener(
          "visibilitychange",
          handleVisibilityChange,
        );
      };
    }, [weatherSettings]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map?.isStyleLoaded()) return;
      syncRouteAndTrailSources(map, aircraft, selected, settings);
    }, [aircraft, selected, settings]);

    return (
      <div
        aria-label="Interactive live flight radar map"
        className={`radar-map relative h-full min-h-full w-full min-w-full overflow-hidden ${settings.appearance === "dimmed" ? "brightness-75" : settings.appearance === "high-contrast" ? "brightness-90 contrast-125" : ""}`}
        data-testid="radar-map"
        data-weather-layer={weatherSettings.layer}
        data-weather-opacity={weatherSettings.opacity}
        ref={containerRef}
        role="application"
        style={{ background: "#101b29", isolation: "isolate" }}
      />
    );
  },
);
