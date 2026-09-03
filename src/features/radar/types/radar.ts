export type AircraftCategory =
  | "light"
  | "turboprop"
  | "regional-jet"
  | "narrow-body"
  | "wide-body"
  | "very-large"
  | "business-jet"
  | "cargo"
  | "military-fighter"
  | "military-transport"
  | "helicopter"
  | "glider"
  | "unknown";

export type RadarWakeCategory = "L" | "M" | "H" | "J";
export type AircraftEngineType =
  | "piston"
  | "turboprop"
  | "turboshaft"
  | "jet"
  | "electric"
  | "none"
  | "unknown";
export type AircraftSilhouette =
  | "ga"
  | "turboprop"
  | "regional-jet"
  | "airliner"
  | "business-jet"
  | "cargo-heavy"
  | "fighter"
  | "military-transport"
  | "helicopter"
  | "glider"
  | "generic";

export interface AircraftVisualProfile {
  category: AircraftCategory;
  silhouette: AircraftSilhouette;
  engineType: AircraftEngineType;
  engineCount: number | null;
  relativeScale: number;
  iconKey: string;
  source: "exact" | "family" | "wake" | "fallback";
}

export type RadarConnectionState =
  "connected" | "reconnecting" | "disconnected";
export type RadarLabelMode = "hidden" | "callsign" | "compact" | "detailed";
export type RadarTrailMode = "off" | "selected" | "all";
export type RadarTrailLength = "short" | "medium" | "long";
export type RadarPerformancePreset = "quality" | "balanced" | "performance";
export type RadarMapAppearance = "standard" | "dimmed" | "high-contrast";
export type RadarWeatherLayer =
  "none" | "clouds" | "precipitation" | "pressure" | "temperature" | "wind";
export type RadarWeatherStatus = "idle" | "loading" | "ready" | "error";
export type RadarControllerSource = "vatsim";
export type RadarAtcFacility =
  "FIR" | "ACC" | "APP" | "DEP" | "CTR" | "TWR" | "GND" | "ATIS";
export type RadarSectorMatchQuality = "exact" | "ownership" | "prefix";
export type RadarAtcStatus =
  "idle" | "loading" | "connected" | "stale" | "error";

export interface RadarController {
  callsign: string;
  frequency: string;
  facility: RadarAtcFacility;
  visualRange: number;
  lastUpdated: string;
  logonTime: string;
}

export interface RadarControllerSnapshot {
  controllers: readonly RadarController[];
  status: Exclude<RadarAtcStatus, "idle" | "loading">;
  generatedAt: string;
  stale: boolean;
  message: string | null;
}

export interface RadarSectorIndexEntry {
  id: string;
  boundaryId: string;
  name: string;
  facility: RadarAtcFacility;
  aliases: readonly string[];
  prefixes: readonly string[];
  suffixes: readonly string[];
  frequencies: readonly string[];
  parentId: string;
  chunkId: string;
  labelLatitude: number;
  labelLongitude: number;
  sourceId: string;
  sourcePriority: number;
  verticalLimits: {
    minimumFlightLevel: number;
    maximumFlightLevel: number;
  } | null;
  geometryRefs: readonly {
    boundaryId: string;
    verticalLimits: {
      minimumFlightLevel: number;
      maximumFlightLevel: number;
    };
  }[];
  ownershipRules: readonly {
    positionId: string;
    profiles: readonly string[];
  }[];
  provenance: {
    sourceId: string;
    sourceName: string;
    repository: string;
    modified: boolean;
  };
}

export interface RadarSectorIndex {
  schemaVersion: 2;
  datasetVersion: string;
  entries: readonly RadarSectorIndexEntry[];
  airportParents: Readonly<Record<string, string>>;
}

export interface RadarSectorChunk {
  id: string;
  sourceId: string;
  region: string;
  featureCount: number;
  details: Readonly<Record<"low" | "medium" | "high", string>>;
}

export interface RadarSectorAttribution {
  sourceId: string;
  label: string;
  url: string;
  license: string;
  licenseUrl: string;
  permission: "license" | "commercial-permission";
}

export interface RadarSectorManifest {
  schemaVersion: 2;
  datasetVersion: string;
  generatedAt: string;
  sourceRevisions: Readonly<Record<string, string>>;
  indexUrl: string;
  navigationUrl: string;
  chunks: readonly RadarSectorChunk[];
  attributions: readonly RadarSectorAttribution[];
  sources: readonly {
    id: string;
    name: string;
    repository: string;
    revision: string;
    priority: number;
    license: string;
    licenseUrl: string;
    commercialRedistribution: true;
    permission: "license" | "commercial-permission";
    modified: true;
  }[];
}

export interface RadarSectorGeometryProperties {
  boundaryId: string;
  region: string;
  division: string;
  labelLatitude: number;
  labelLongitude: number;
  oceanic: boolean;
  sourceId: string;
  sourcePriority: number;
  verticalMinimum: number | null;
  verticalMaximum: number | null;
}

export type RadarSectorGeometryFeature = Feature<
  Polygon | MultiPolygon,
  RadarSectorGeometryProperties
>;

export interface RadarSectorFeatureProperties {
  id: string;
  boundaryId: string;
  name: string;
  callsign: string;
  frequency: string;
  facility: RadarAtcFacility;
  matchQuality: RadarSectorMatchQuality;
  stale: boolean;
  label: string;
  centroidLatitude: number;
  centroidLongitude: number;
  datasetVersion: string;
  sourceId: string;
  sourceName: string;
  sourceRepository: string;
  verticalMinimum: number | null;
  verticalMaximum: number | null;
}

export type RadarSectorFeature = Feature<
  Polygon | MultiPolygon,
  RadarSectorFeatureProperties
>;

export interface RadarSectorMatch {
  controller: RadarController;
  entry: RadarSectorIndexEntry;
  quality: RadarSectorMatchQuality;
}

export interface RadarAtcState {
  status: RadarAtcStatus;
  controllers: readonly RadarController[];
  sectors: readonly RadarSectorFeature[];
  datasetVersion: string | null;
  updatedAt: string | null;
  message: string | null;
  source: RadarControllerSource;
  navigation: RadarNavigationData | null;
  attributionHtml: string;
}

export interface RadarNavigationData {
  schemaVersion: 2;
  datasetVersion: string;
  firBoundaries: FeatureCollection<
    Polygon | MultiPolygon,
    { id: string; name: string; sourceId: string }
  >;
  airports: FeatureCollection<
    Point,
    { icao: string; name: string; sourceIds: string }
  >;
}

export interface RadarRoutePoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface RadarAircraftPosition {
  latitude: number;
  longitude: number;
  pressureAltitude: number;
  flightLevel: number;
  groundSpeed: number;
  trueAirspeed: number;
  heading: number;
  track: number;
  verticalSpeed: number;
  pitch: number;
  bank: number;
  onGround: boolean;
  timestamp: string;
}

export interface RadarAircraft {
  connectionId: string;
  networkSessionId: string;
  flightPlanId: string;
  connectionStatus: "connected";
  callsign: string;
  pilotDisplayName: string;
  pilotId: string;
  aircraftIcao: string;
  aircraftCategory: AircraftCategory;
  wakeCategory: RadarWakeCategory | null;
  visualProfile: AircraftVisualProfile;
  airlineIcao: string;
  registration: string;
  liveryIdentifier: string;
  departureIcao: string;
  destinationIcao: string;
  alternateIcao: string;
  squawk: string;
  simulator:
    "MSFS 2024" | "MSFS 2020" | "X-Plane 11" | "X-Plane 12" | "Prepar3D";
  onlineSince: string;
  connectionQuality: "excellent" | "good" | "fair" | "poor";
  lastUpdateTimestamp: string;
  flightPlanRoute: string;
  estimatedArrivalTime: string;
  status:
    "departing" | "arriving" | "enroute" | "climbing" | "descending" | "ground";
  modelMatching: {
    model: string;
    source: string;
    matched: boolean;
  };
  routeWaypoints: readonly RadarRoutePoint[];
  recentPositionHistory: readonly RadarAircraftPosition[];
  position: RadarAircraftPosition;
  stale: boolean;
}

export interface RadarSnapshot {
  aircraft: readonly RadarAircraft[];
  connectionState: RadarConnectionState;
  generatedAt: string;
  latencyMs: number;
}

export interface RadarUpdate {
  aircraft: readonly RadarAircraft[];
  removedConnectionIds: readonly string[];
  connectionState: RadarConnectionState;
  generatedAt: string;
  latencyMs: number;
}

export interface RadarFilterState {
  enabled: boolean;
  groundMode: "all" | "airborne" | "ground";
  aircraftTypes: readonly string[];
  categories: readonly AircraftCategory[];
  airlineIcao: string;
  departureIcao: string;
  destinationIcao: string;
  simulators: readonly RadarAircraft["simulator"][];
  minimumAltitude: number | null;
  maximumAltitude: number | null;
  minimumSpeed: number | null;
  maximumSpeed: number | null;
  verticalProfile: "all" | "climbing" | "descending" | "level";
  minimumOnlineMinutes: number | null;
  connectionQualities: readonly RadarAircraft["connectionQuality"][];
  emergencyOnly: boolean;
  staleOnly: boolean;
}

export interface RadarSettings {
  version: 3;
  appearance: RadarMapAppearance;
  labelMode: RadarLabelMode;
  iconSize: "small" | "medium" | "large";
  showRoutes: boolean;
  trailMode: RadarTrailMode;
  trailLength: RadarTrailLength;
  showOnGround: boolean;
  declutterIntensity: "low" | "medium" | "high";
  smoothMovement: boolean;
  reduceMotion: boolean;
  followCamera: "gentle" | "centered";
  panelOpacity: number;
  showUpdateIndicators: boolean;
  performancePreset: RadarPerformancePreset;
  showRouteWaypoints: boolean;
  showAtcSectors: boolean;
  showFirBoundaries: boolean;
  showAirportMarkers: boolean;
}

export interface RadarWeatherSettings {
  version: 2;
  layer: RadarWeatherLayer;
  opacity: number;
}

export interface RadarWeatherLoadState {
  status: RadarWeatherStatus;
  message: string | null;
  updatedAt: string | null;
}

export interface RadarMapState {
  latitude: number;
  longitude: number;
  zoom: number;
  bearing: number;
  pitch: number;
}

export interface RadarPerformanceMetrics {
  sourceUpdateDurationMs: number;
  approximateFps: number;
  animationActive: boolean;
  trailPointCount: number;
  bufferedPositionCount: number;
}
import type {
  Feature,
  FeatureCollection,
  MultiPolygon,
  Point,
  Polygon,
} from "geojson";
