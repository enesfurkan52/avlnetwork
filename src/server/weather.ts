import "server-only";

import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";

const allowedLayers = {
  clouds: "clouds_new",
  precipitation: "precipitation_new",
  pressure: "pressure_new",
  temperature: "temp_new",
  wind: "wind_new",
} as const;

export type WeatherLayer = keyof typeof allowedLayers;

const weatherTileCache = new Map<
  string,
  { body: ArrayBuffer; contentType: string; expiresAt: number }
>();
const weatherTileCacheTtlMs = 5 * 60_000;
const maximumWeatherTileCacheEntries = 256;

function cachedWeatherTile(key: string) {
  const cached = weatherTileCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    weatherTileCache.delete(key);
    return null;
  }
  // Refresh insertion order so frequently used tiles survive the bounded LRU.
  weatherTileCache.delete(key);
  weatherTileCache.set(key, cached);
  return {
    body: cached.body.slice(0),
    contentType: cached.contentType,
  };
}

function rememberWeatherTile(
  key: string,
  tile: { body: ArrayBuffer; contentType: string },
) {
  weatherTileCache.set(key, {
    body: tile.body.slice(0),
    contentType: tile.contentType,
    expiresAt: Date.now() + weatherTileCacheTtlMs,
  });
  while (weatherTileCache.size > maximumWeatherTileCacheEntries) {
    const oldest = weatherTileCache.keys().next().value;
    if (typeof oldest !== "string") break;
    weatherTileCache.delete(oldest);
  }
}

function integer(value: string, minimum: number, maximum: number) {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : null;
}

export function buildWeatherUpstreamUrl(
  layerValue: string,
  zValue: string,
  xValue: string,
  yValue: string,
) {
  if (!(layerValue in allowedLayers))
    throw new HttpProblem(
      404,
      "Weather layer not found",
      "The requested weather layer is unavailable.",
    );
  const z = integer(zValue, 0, 7);
  if (z === null)
    throw new HttpProblem(400, "Invalid tile", "Invalid weather zoom level.");
  const maximumCoordinate = 2 ** z - 1;
  const x = integer(xValue, 0, maximumCoordinate);
  const y = integer(yValue, 0, maximumCoordinate);
  if (x === null || y === null)
    throw new HttpProblem(400, "Invalid tile", "Invalid weather tile.");

  const layer = allowedLayers[layerValue as WeatherLayer];
  const environment = getServerEnvironment();
  if (!environment.openWeatherApiKey)
    throw new HttpProblem(
      503,
      "Weather unavailable",
      "Weather overlays are temporarily unavailable.",
    );

  const url = new URL(
    `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png`,
  );
  url.searchParams.set("appid", environment.openWeatherApiKey);
  return url;
}

export async function fetchWeatherTile(url: URL) {
  const cacheKey = url.pathname;
  const cached = cachedWeatherTile(cacheKey);
  if (cached) return cached;

  const response = await fetch(url, {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
    headers: { Accept: "image/png,image/*;q=0.8" },
  });
  if (response.status >= 300 && response.status < 400)
    throw new HttpProblem(
      502,
      "Weather redirect rejected",
      "The weather provider returned an unsafe redirect.",
    );
  if (!response.ok)
    throw new HttpProblem(
      response.status === 401 || response.status === 403 ? 503 : 502,
      "Weather unavailable",
      "The weather provider could not supply this tile.",
    );
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("image/"))
    throw new HttpProblem(
      502,
      "Invalid weather response",
      "The weather provider returned an invalid tile.",
    );
  const body = await response.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > 2 * 1024 * 1024)
    throw new HttpProblem(
      502,
      "Invalid weather response",
      "The weather tile size is invalid.",
    );
  const tile = { body, contentType };
  rememberWeatherTile(cacheKey, tile);
  return { body: body.slice(0), contentType };
}
