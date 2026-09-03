import { authenticateRequest } from "@/server/auth";
import { getPilotStatistics } from "@/server/flight-plans";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () =>
    noStoreJson(
      await getPilotStatistics(await authenticateRequest(request, ["web"])),
    ),
  );
}
