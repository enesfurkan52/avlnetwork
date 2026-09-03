import type {
  RadarFilterState,
  RadarMapState,
  RadarSettings,
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";

export const radarConfig = {
  defaultMapState: {
    latitude: 47.2,
    longitude: 20.5,
    zoom: 4.15,
    bearing: 0,
    pitch: 0,
  } satisfies RadarMapState,
  networkUpdateIntervalMs: 2_000,
  staleAfterMs: 12_000,
  disconnectRemovalDelayMs: 30_000,
  maximumExtrapolationMs: 3_000,
  interpolationDelayMs: 600,
} as const;

export const radarFeatures = {
  // Intentionally hard-disabled so stale browser settings or environment
  // variables cannot start the ATC repository or fetch sector data.
  atcSectorsEnabled: false,
} as const;

export const defaultRadarFilters: RadarFilterState = {
  enabled: true,
  groundMode: "all",
  aircraftTypes: [],
  categories: [],
  airlineIcao: "",
  departureIcao: "",
  destinationIcao: "",
  simulators: [],
  minimumAltitude: null,
  maximumAltitude: null,
  minimumSpeed: null,
  maximumSpeed: null,
  verticalProfile: "all",
  minimumOnlineMinutes: null,
  connectionQualities: [],
  emergencyOnly: false,
  staleOnly: false,
};

export const defaultRadarSettings: RadarSettings = {
  version: 3,
  appearance: "standard",
  labelMode: "compact",
  iconSize: "medium",
  showRoutes: true,
  trailMode: "all",
  trailLength: "long",
  showOnGround: true,
  declutterIntensity: "medium",
  smoothMovement: true,
  reduceMotion: false,
  followCamera: "gentle",
  panelOpacity: 0.92,
  showUpdateIndicators: true,
  performancePreset: "balanced",
  showRouteWaypoints: true,
  showAtcSectors: false,
  showFirBoundaries: false,
  showAirportMarkers: false,
};

export const defaultRadarWeatherSettings: RadarWeatherSettings = {
  version: 2,
  layer: "none",
  opacity: 0.6,
};

export const defaultRadarWeatherLoadState: RadarWeatherLoadState = {
  status: "idle",
  message: null,
  updatedAt: null,
};

export const trailPointLimits = {
  selected: 2_000,
  unselected: 120,
  unselectedWindowMs: 10 * 60 * 1_000,
} as const;
