import { authenticateRequest } from "@/server/auth";
import { filedFlightPlanRequestSchema, filePlan } from "@/server/flight-plans";
import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(
      await filePlan(
        auth,
        await parseJson(request, filedFlightPlanRequestSchema),
        requestIp(request),
      ),
      { status: 201 },
    );
  });
}
