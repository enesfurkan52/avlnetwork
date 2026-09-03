import {
  defaultRadarSettings,
  defaultRadarWeatherSettings,
} from "../config/radar-config";
import type {
  RadarFilterState,
  RadarSettings,
  RadarWeatherLayer,
  RadarWeatherSettings,
} from "../types/radar";

const keys = {
  settings: "avl:radar:settings:v3",
  legacySettingsV2: "avl:radar:settings:v2",
  legacySettingsV1: "avl:radar:settings:v1",
  searches: "avl:radar:searches:v1",
  presets: "avl:radar:filter-presets:v1",
  weather: "avl:radar:weather:v2",
  legacyWeather: "avl:radar:weather:v1",
} as const;

const weatherLayers = new Set<RadarWeatherLayer>([
  "none",
  "clouds",
  "precipitation",
  "pressure",
  "temperature",
  "wind",
]);

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

export const radarRepository = {
  getSettings(): RadarSettings {
    const current = readJson<Partial<RadarSettings>>(keys.settings, {});
    const value = Object.keys(current).length
      ? current
      : (() => {
          const versionTwo = readJson<Partial<RadarSettings>>(
            keys.legacySettingsV2,
            {},
          );
          return Object.keys(versionTwo).length
            ? versionTwo
            : readJson<Partial<RadarSettings>>(keys.legacySettingsV1, {});
        })();
    const settings: RadarSettings = {
      ...defaultRadarSettings,
      reduceMotion:
        value.reduceMotion ??
        (typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches),
      ...value,
      version: 3,
    };
    return {
      ...settings,
      trailMode: "all",
      trailLength: "long",
      showAtcSectors: false,
    };
  },
  saveSettings(settings: RadarSettings) {
    window.localStorage.setItem(
      keys.settings,
      JSON.stringify({
        ...settings,
        trailMode: "all",
        trailLength: "long",
        showAtcSectors: false,
      }),
    );
  },
  getWeatherSettings(): RadarWeatherSettings {
    const current = readJson<Partial<RadarWeatherSettings>>(keys.weather, {});
    const value = Object.keys(current).length
      ? current
      : readJson<Partial<RadarWeatherSettings>>(keys.legacyWeather, {});
    const layer = weatherLayers.has(value.layer as RadarWeatherLayer)
      ? (value.layer as RadarWeatherLayer)
      : defaultRadarWeatherSettings.layer;
    const opacity =
      typeof value.opacity === "number" && Number.isFinite(value.opacity)
        ? Math.min(0.9, Math.max(0.2, value.opacity))
        : defaultRadarWeatherSettings.opacity;
    return { version: 2, layer, opacity };
  },
  saveWeatherSettings(settings: RadarWeatherSettings) {
    window.localStorage.setItem(keys.weather, JSON.stringify(settings));
  },
  getRecentSearches(): readonly string[] {
    return readJson<readonly string[]>(keys.searches, [])
      .filter((value): value is string => typeof value === "string")
      .slice(0, 8);
  },
  addRecentSearch(value: string) {
    const normalized = value.trim().toLocaleUpperCase("en-US");
    if (!normalized) return;
    window.localStorage.setItem(
      keys.searches,
      JSON.stringify(
        [
          normalized,
          ...this.getRecentSearches().filter((item) => item !== normalized),
        ].slice(0, 8),
      ),
    );
  },
  getFilterPresets(): Readonly<Record<string, RadarFilterState>> {
    return readJson(keys.presets, {});
  },
  saveFilterPreset(name: string, filters: RadarFilterState) {
    window.localStorage.setItem(
      keys.presets,
      JSON.stringify({ ...this.getFilterPresets(), [name.trim()]: filters }),
    );
  },
  deleteFilterPreset(name: string) {
    const presets = { ...this.getFilterPresets() };
    delete presets[name];
    window.localStorage.setItem(keys.presets, JSON.stringify(presets));
  },
};
