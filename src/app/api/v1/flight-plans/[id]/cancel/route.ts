import { authenticateRequest } from "@/server/auth";
import { changePlanStatus } from "@/server/flight-plans";
import {
  noStoreJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    return noStoreJson(
      await changePlanStatus(
        await authenticateRequest(request, ["web"]),
        (await params).id,
        "CANCELLED",
        requestIp(request),
      ),
    );
  });
}
