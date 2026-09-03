import { authenticateRequest } from "@/server/auth";
import { getFlightSummary } from "@/server/flight-plans";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () =>
    noStoreJson(
      await getFlightSummary(await authenticateRequest(request, ["web"])),
    ),
  );
}
