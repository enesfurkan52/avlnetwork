import { getAirportRunways } from "@/server/airport-data/repository";
import { publicJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ icao: string }> },
) {
  return route(request, async () =>
    publicJson(await getAirportRunways((await params).icao)),
  );
}
