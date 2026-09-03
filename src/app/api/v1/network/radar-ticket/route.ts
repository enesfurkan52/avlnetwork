import { authenticateRequest } from "@/server/auth";
import { noStoreJson, requireSameOrigin, route } from "@/server/http";
import { createRadarTicket } from "@/server/network";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    return noStoreJson(
      await createRadarTicket(await authenticateRequest(request, ["web"])),
    );
  });
}
