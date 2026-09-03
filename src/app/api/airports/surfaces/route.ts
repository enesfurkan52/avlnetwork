import {
  parseAirportMapBounds,
  parseAirportMapZoom,
} from "@/server/airport-data/bounds";
import { getAirportSurfacesInBounds } from "@/server/airport-data/repository";
import { publicJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const search = new URL(request.url).searchParams;
    const bounds = parseAirportMapBounds(search.get("bbox"));
    const zoom = parseAirportMapZoom(search.get("zoom"));
    return publicJson(await getAirportSurfacesInBounds(bounds, zoom));
  });
}
