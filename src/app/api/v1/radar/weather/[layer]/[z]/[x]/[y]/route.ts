import { problemResponse, requestIp } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { buildWeatherUpstreamUrl, fetchWeatherTile } from "@/server/weather";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: {
    params: Promise<{ layer: string; z: string; x: string; y: string }>;
  },
) {
  try {
    await enforceRateLimit("radar-weather", requestIp(request), 600, 60_000, {
      event: "RADAR_WEATHER_RATE_LIMITED",
      title: "Weather request limit reached",
      detail: "Wait briefly before loading more weather tiles.",
    });
    const { layer, z, x, y } = await context.params;
    const tile = await fetchWeatherTile(
      buildWeatherUpstreamUrl(layer, z, x, y),
    );
    return new Response(tile.body, {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=600",
        "Content-Type": tile.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return problemResponse(error, request);
  }
}
