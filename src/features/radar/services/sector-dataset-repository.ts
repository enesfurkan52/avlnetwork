import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

import type {
  RadarSectorGeometryFeature,
  RadarSectorIndex,
  RadarSectorManifest,
  RadarNavigationData,
} from "../types/radar";

const cachePrefix = "avl-radar-sector-data-v2";
const legacyCachePrefix = "avl-radar-sector-data-v1";

function assertObject(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} is invalid.`);
  }
}

export function validateSectorManifest(value: unknown): RadarSectorManifest {
  assertObject(value, "Sector manifest");
  if (
    value.schemaVersion !== 2 ||
    typeof value.datasetVersion !== "string" ||
    typeof value.indexUrl !== "string" ||
    typeof value.navigationUrl !== "string" ||
    !Array.isArray(value.attributions) ||
    !Array.isArray(value.chunks)
  ) {
    throw new Error("Sector manifest schema is unsupported.");
  }
  return value as unknown as RadarSectorManifest;
}

export function validateSectorIndex(value: unknown): RadarSectorIndex {
  assertObject(value, "Sector index");
  if (
    value.schemaVersion !== 2 ||
    typeof value.datasetVersion !== "string" ||
    !Array.isArray(value.entries) ||
    !value.airportParents ||
    typeof value.airportParents !== "object"
  ) {
    throw new Error("Sector index schema is unsupported.");
  }
  return value as unknown as RadarSectorIndex;
}

export function validateNavigationData(value: unknown): RadarNavigationData {
  assertObject(value, "Radar navigation data");
  assertObject(value.firBoundaries, "FIR boundary data");
  assertObject(value.airports, "Airport data");
  if (
    value.schemaVersion !== 2 ||
    typeof value.datasetVersion !== "string" ||
    value.firBoundaries.type !== "FeatureCollection" ||
    !Array.isArray(value.firBoundaries.features) ||
    value.airports.type !== "FeatureCollection" ||
    !Array.isArray(value.airports.features)
  ) {
    throw new Error("Radar navigation schema is unsupported.");
  }
  return value as unknown as RadarNavigationData;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function buildSectorAttributionHtml(manifest: RadarSectorManifest) {
  return manifest.attributions
    .map((attribution) => {
      const permission =
        attribution.permission === "commercial-permission"
          ? " · commercial permission"
          : "";
      return `<a href="${escapeHtml(attribution.url)}" target="_blank" rel="noreferrer">${escapeHtml(attribution.label)}</a> · <a href="${escapeHtml(attribution.licenseUrl)}" target="_blank" rel="noreferrer">${escapeHtml(attribution.license)}</a>${permission}`;
    })
    .join(" · ");
}

function validateFeatureCollection(
  value: unknown,
): FeatureCollection<
  Polygon | MultiPolygon,
  RadarSectorGeometryFeature["properties"]
> {
  assertObject(value, "Sector geometry chunk");
  if (value.type !== "FeatureCollection" || !Array.isArray(value.features)) {
    throw new Error("Sector geometry chunk is invalid.");
  }
  for (const feature of value.features) {
    assertObject(feature, "Sector feature");
    assertObject(feature.geometry, "Sector geometry");
    if (!["Polygon", "MultiPolygon"].includes(String(feature.geometry.type))) {
      throw new Error("Sector geometry type is unsupported.");
    }
  }
  return value as unknown as FeatureCollection<
    Polygon | MultiPolygon,
    RadarSectorGeometryFeature["properties"]
  >;
}

export class SectorDatasetRepository {
  private manifest: RadarSectorManifest | null = null;
  private index: RadarSectorIndex | null = null;
  private readonly memory = new Map<string, Response>();

  constructor(
    private readonly baseUrl: string,
    private readonly fetcher: typeof fetch = (input, init) =>
      fetch(input, init),
  ) {}

  async load() {
    const manifestUrl = this.resolve("manifest.json");
    const response = await this.networkFirst(
      manifestUrl,
      `${cachePrefix}:manifest`,
    );
    const manifest = validateSectorManifest(await response.json());
    if (this.manifest?.datasetVersion !== manifest.datasetVersion) {
      this.index = null;
      await this.removeOldVersionCaches(manifest.datasetVersion);
    }
    this.manifest = manifest;
    const indexResponse = await this.cacheFirst(
      this.resolve(manifest.indexUrl),
      `${cachePrefix}:${manifest.datasetVersion}`,
    );
    const index = validateSectorIndex(await indexResponse.json());
    if (index.datasetVersion !== manifest.datasetVersion) {
      throw new Error("Sector index and manifest versions do not match.");
    }
    this.index = index;
    return { manifest, index };
  }

  async loadGeometry(
    chunkIds: ReadonlySet<string>,
    detail: "low" | "medium" | "high" = "medium",
  ) {
    const manifest = this.manifest ?? (await this.load()).manifest;
    const features = new Map<string, RadarSectorGeometryFeature>();
    const chunks = manifest.chunks.filter((chunk) => chunkIds.has(chunk.id));
    await Promise.all(
      chunks.map(async (chunk) => {
        const response = await this.cacheFirst(
          this.resolve(chunk.details[detail]),
          `${cachePrefix}:${manifest.datasetVersion}`,
        );
        const collection = validateFeatureCollection(await response.json());
        for (const feature of collection.features) {
          features.set(feature.properties.boundaryId, feature);
        }
      }),
    );
    return features;
  }

  async loadNavigation() {
    const manifest = this.manifest ?? (await this.load()).manifest;
    const response = await this.cacheFirst(
      this.resolve(manifest.navigationUrl),
      `${cachePrefix}:${manifest.datasetVersion}`,
    );
    const navigation = validateNavigationData(await response.json());
    if (navigation.datasetVersion !== manifest.datasetVersion) {
      throw new Error("Navigation data and manifest versions do not match.");
    }
    return navigation;
  }

  clearRuntimeState() {
    this.manifest = null;
    this.index = null;
  }

  private resolve(relative: string) {
    const origin =
      typeof window === "undefined"
        ? "http://localhost"
        : window.location.origin;
    const base = new URL(`${this.baseUrl.replace(/\/$/, "")}/`, origin);
    return new URL(relative, base).toString();
  }

  private async networkFirst(url: string, cacheName: string) {
    try {
      const response = await this.fetcher(url, { cache: "no-store" });
      if (!response.ok)
        throw new Error(`Sector data returned ${response.status}.`);
      await this.put(cacheName, url, response.clone());
      return response;
    } catch (error) {
      const cached = await this.match(cacheName, url);
      if (cached) return cached;
      throw error;
    }
  }

  private async cacheFirst(url: string, cacheName: string) {
    const cached = await this.match(cacheName, url);
    if (cached) return cached;
    const response = await this.fetcher(url);
    if (!response.ok)
      throw new Error(`Sector data returned ${response.status}.`);
    await this.put(cacheName, url, response.clone());
    return response;
  }

  private async match(cacheName: string, url: string) {
    if (typeof caches !== "undefined") {
      return (await (await caches.open(cacheName)).match(url)) ?? null;
    }
    return this.memory.get(`${cacheName}:${url}`)?.clone() ?? null;
  }

  private async put(cacheName: string, url: string, response: Response) {
    if (typeof caches !== "undefined") {
      await (await caches.open(cacheName)).put(url, response);
      return;
    }
    this.memory.set(`${cacheName}:${url}`, response);
  }

  private async removeOldVersionCaches(currentVersion: string) {
    if (typeof caches === "undefined") return;
    const currentName = `${cachePrefix}:${currentVersion}`;
    await Promise.all(
      (await caches.keys())
        .filter(
          (name) =>
            (name.startsWith(`${cachePrefix}:`) &&
              name !== `${cachePrefix}:manifest` &&
              name !== currentName) ||
            name.startsWith(`${legacyCachePrefix}:`),
        )
        .map((name) => caches.delete(name)),
    );
  }
}
